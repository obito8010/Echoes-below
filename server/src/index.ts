import {
  createEndpoint,
  createRouter,
  defineRoom,
  defineServer,
  matchMaker,
} from "colyseus";
import { GuestIdentityRegistry } from "./matchmaking/GuestIdentityRegistry.js";
import { OnlineTracker } from "./matchmaking/OnlineTracker.js";
import { TeamCodeRegistry } from "./matchmaking/TeamCodeRegistry.js";
import { HealthCheckRoom } from "./rooms/HealthCheckRoom.js";
import { PresenceRoom } from "./rooms/PresenceRoom.js";
import { RandomQueueRoom } from "./rooms/RandomQueueRoom.js";
import { TeamRoom } from "./rooms/TeamRoom.js";

const PORT = Number(process.env.PORT ?? 2567);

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
  rooms: {
    health_check: defineRoom(HealthCheckRoom),
    presence: defineRoom(PresenceRoom),
    team_room: defineRoom(TeamRoom),
    random_queue: defineRoom(RandomQueueRoom),
  },
  routes,
});

await server.listen(PORT);
console.log(`ECHOES BELOW server listening on http://localhost:${PORT}`);
