import {
  createEndpoint,
  createRouter,
  defineRoom,
  defineServer,
  matchMaker,
  WebSocketTransport,
} from "colyseus";
import { GuestIdentityRegistry } from "./matchmaking/GuestIdentityRegistry.js";
import { OnlineTracker } from "./matchmaking/OnlineTracker.js";
import { TeamCodeRegistry } from "./matchmaking/TeamCodeRegistry.js";
import { HealthCheckRoom } from "./rooms/HealthCheckRoom.js";
import { PresenceRoom } from "./rooms/PresenceRoom.js";
import { RandomQueueRoom } from "./rooms/RandomQueueRoom.js";
import { TeamRoom } from "./rooms/TeamRoom.js";

const PORT = Number(process.env.PORT ?? 2567);
const HOST = process.env.HOST ?? "0.0.0.0";
const RAW_ALLOWED_ORIGINS =
  process.env.ALLOWED_ORIGINS ?? process.env.CORS_ORIGINS ?? "";

const configuredOrigins = RAW_ALLOWED_ORIGINS.split(",")
  .map((entry) => entry.trim().replace(/\/+$/, ""))
  .filter(Boolean);

function isLocalOrigin(origin: string): boolean {
  try {
    const parsed = new URL(origin);
    return (
      parsed.hostname === "localhost" ||
      parsed.hostname === "127.0.0.1" ||
      parsed.hostname === "::1"
    );
  } catch {
    return false;
  }
}

function matchesOriginPattern(origin: string, pattern: string): boolean {
  const normalizedOrigin = origin.replace(/\/+$/, "");
  if (pattern === "*" || normalizedOrigin === pattern) {
    return true;
  }
  if (!pattern.includes("*")) {
    return false;
  }
  const escaped = pattern
    .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, ".*");
  return new RegExp(`^${escaped}$`, "i").test(normalizedOrigin);
}

function isOriginAllowed(origin: string | undefined): boolean {
  if (configuredOrigins.length === 0) {
    return true;
  }
  if (!origin) {
    return true;
  }
  if (process.env.ALLOW_LOCALHOST_CORS !== "false" && isLocalOrigin(origin)) {
    return true;
  }
  return configuredOrigins.some((pattern) =>
    matchesOriginPattern(origin, pattern)
  );
}

if (configuredOrigins.length > 0) {
  matchMaker.controller.getCorsHeaders = (headers: Headers) => {
    const origin = headers.get("origin") ?? undefined;
    if (origin && isOriginAllowed(origin)) {
      return {
        "Access-Control-Allow-Origin": origin,
        Vary: "Origin",
      };
    }
    return {
      "Access-Control-Allow-Origin": configuredOrigins[0],
      Vary: "Origin",
    };
  };
}

const routes = createRouter({
  health: createEndpoint("/health", { method: "GET" }, async () => ({
    ok: true,
    service: "echoes-below-server",
    timestamp: Date.now(),
  })),
  status: createEndpoint("/status", { method: "GET" }, async () => ({
    ok: true,
    onlinePlayers: OnlineTracker.count(),
    timestamp: Date.now(),
  })),
  guest: createEndpoint("/guest", { method: "GET" }, async (ctx) => {
    const existing =
      typeof ctx.query?.guestId === "string" ? ctx.query.guestId : undefined;
    return GuestIdentityRegistry.resolveOrIssue(existing);
  }),
  resolveCode: createEndpoint(
    "/lobby/resolve-code",
    { method: "GET" },
    async (ctx) => {
      const rawCode = typeof ctx.query?.code === "string" ? ctx.query.code : "";
      const lookup = TeamCodeRegistry.lookup(rawCode);

      if (lookup.status === "invalid") {
        return {
          ok: false,
          reason: "invalid",
        };
      }

      if (lookup.status === "expired") {
        return {
          ok: false,
          reason: "expired",
          formattedCode: lookup.formatted,
        };
      }

      if (lookup.started) {
        return {
          ok: false,
          reason: "started",
          formattedCode: lookup.formatted,
        };
      }

      const rooms = await matchMaker.findRoomsByIds([lookup.roomId]);
      const room = rooms.get(lookup.roomId);
      if (!room) {
        TeamCodeRegistry.releaseByRoomId(lookup.roomId);
        return {
          ok: false,
          reason: "expired",
          formattedCode: lookup.formatted,
        };
      }

      if (room.clients >= room.maxClients || room.locked) {
        return {
          ok: false,
          reason: "full",
          formattedCode: lookup.formatted,
        };
      }

      return {
        ok: true,
        roomId: room.roomId,
        formattedCode: lookup.formatted,
      };
    }
  ),
});

const server = defineServer({
  transport: new WebSocketTransport({
    pingInterval: 5000,
    pingMaxRetries: 4,
    beforeUpgrade: (req) => {
      const origin = req.headers.get("origin") ?? undefined;
      if (!isOriginAllowed(origin)) {
        return new Response("Forbidden origin", { status: 403 });
      }
    },
  }),
  rooms: {
    health_check: defineRoom(HealthCheckRoom),
    presence: defineRoom(PresenceRoom),
    team_room: defineRoom(TeamRoom),
    random_queue: defineRoom(RandomQueueRoom),
  },
  routes,
});

await server.listen(PORT, HOST);
console.log(
  `ECHOES BELOW server listening on http://${HOST === "0.0.0.0" ? "localhost" : HOST}:${PORT} (bound ${HOST})`
);
