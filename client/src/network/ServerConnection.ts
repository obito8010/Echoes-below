import { Client, type Room } from "@colyseus/sdk";

export type ConnectionStatus = {
  connected: boolean;
  details: string;
};

export type PresenceState = "connecting" | "connected" | "offline";

export type PresenceSnapshot = {
  state: PresenceState;
  label: string;
  onlinePlayers: number | null;
};

function isLocalHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return lower === "localhost" || lower === "127.0.0.1" || lower === "::1";
}

/**
 * Handles communication between the browser client and the Colyseus server.
 * Supports configurable `VITE_GAME_SERVER_URL` for production (HTTPS + WSS)
 * while preserving automatic localhost connections during development.
 */
export class ServerConnection {
  private readonly endpoint: string;
  private readonly wsEndpoint: string;
  private readonly client: Client;
  private activeRoom: Room | null = null;
  private presenceRoom: Room | null = null;
  private presenceAttemptId = 0;

  constructor(endpoint = ServerConnection.getDefaultEndpoint()) {
    this.endpoint = ServerConnection.normalizeHttpEndpoint(endpoint);
    this.wsEndpoint = ServerConnection.toWebSocketEndpoint(this.endpoint);
    this.client = new Client(this.endpoint);
  }

  static normalizeHttpEndpoint(raw: string): string {
    let trimmed = raw.trim().replace(/\/+$/, "");
    if (!trimmed) {
      return ServerConnection.getLocalFallbackEndpoint();
    }
    if (trimmed.startsWith("wss://")) {
      trimmed = `https://${trimmed.slice(6)}`;
    } else if (trimmed.startsWith("ws://")) {
      trimmed = `http://${trimmed.slice(5)}`;
    } else if (!/^https?:\/\//i.test(trimmed)) {
      const protocol =
        typeof window !== "undefined" && window.location.protocol === "https:"
          ? "https"
          : "http";
      trimmed = `${protocol}://${trimmed}`;
    }
    return trimmed;
  }

  static toWebSocketEndpoint(httpEndpoint: string): string {
    if (httpEndpoint.startsWith("https://")) {
      return `wss://${httpEndpoint.slice(8)}`;
    }
    if (httpEndpoint.startsWith("http://")) {
      return `ws://${httpEndpoint.slice(7)}`;
    }
    return httpEndpoint;
  }

  static getLocalFallbackEndpoint(): string {
    if (typeof window === "undefined") {
      return "http://localhost:2567";
    }
    const protocol = window.location.protocol === "https:" ? "https" : "http";
    const hostname = window.location.hostname || "localhost";
    return `${protocol}://${hostname}:2567`;
  }

  static getDefaultEndpoint(): string {
    const configured =
      typeof import.meta !== "undefined"
        ? (import.meta.env?.VITE_GAME_SERVER_URL as string | undefined)
        : undefined;
    if (configured && configured.trim().length > 0) {
      return ServerConnection.normalizeHttpEndpoint(configured);
    }

    if (
      typeof window !== "undefined" &&
      window.location.protocol === "https:" &&
      !isLocalHostname(window.location.hostname)
    ) {
      console.warn(
        "[ECHOES BELOW] VITE_GAME_SERVER_URL is not configured for production; defaulting to same-host port 2567."
      );
    }

    return ServerConnection.getLocalFallbackEndpoint();
  }

  getClient(): Client {
    return this.client;
  }

  getEndpoint(): string {
    return this.endpoint;
  }

  getWebSocketEndpoint(): string {
    return this.wsEndpoint;
  }

  isRemoteEndpoint(): boolean {
    try {
      const url = new URL(this.endpoint);
      return !isLocalHostname(url.hostname);
    } catch {
      return false;
    }
  }

  private async pingHealthOnce(timeoutMs = 7000): Promise<boolean> {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(`${this.endpoint}/health`, {
        method: "GET",
        signal: controller.signal,
      });
      return res.ok;
    } catch {
      return false;
    } finally {
      window.clearTimeout(timer);
    }
  }

  /**
   * Pings `/health` and, for remote hosts (such as Render Free services waking from sleep),
   * polls gently until the server responds or `timeoutMs` expires.
   */
  async ensureServerAwake(
    onWaiting?: () => void,
    timeoutMs = 55000,
    isCancelled?: () => boolean
  ): Promise<boolean> {
    if (await this.pingHealthOnce(this.isRemoteEndpoint() ? 7000 : 2500)) {
      return true;
    }
    if (!this.isRemoteEndpoint()) {
      return false;
    }

    onWaiting?.();
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (isCancelled?.()) {
        return false;
      }
      await new Promise((resolve) => window.setTimeout(resolve, 3000));
      if (isCancelled?.()) {
        return false;
      }
      if (await this.pingHealthOnce(8000)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Connects to the Stage 1 health-check room and verifies
   * round-trip messaging works before disconnecting cleanly.
   */
  async verifyServerConnection(): Promise<ConnectionStatus> {
    try {
      const room = await this.client.joinOrCreate("health_check");
      this.activeRoom = room;

      const reply = await new Promise<string>((resolve) => {
        const timeout = window.setTimeout(() => {
          resolve("Connected to room (welcome timeout)");
        }, 4000);

        room.onMessage("welcome", (payload: { message?: string }) => {
          window.clearTimeout(timeout);
          resolve(payload?.message ?? "Connected to ECHOES BELOW server");
        });
      });

      await room.leave();
      this.activeRoom = null;

      return {
        connected: true,
        details: reply,
      };
    } catch (error) {
      this.activeRoom = null;
      const reason = error instanceof Error ? error.message : String(error);
      return {
        connected: false,
        details: `Server offline (${reason})`,
      };
    }
  }

  /**
   * Connects to the server's presence room to receive live connection state
   * and the current number of players online. Handles Render Free wake-up delays cleanly.
   */
  async connectPresence(
    onUpdate: (snapshot: PresenceSnapshot) => void
  ): Promise<void> {
    await this.disconnectPresence();
    const attemptId = ++this.presenceAttemptId;
    const isStale = () => attemptId !== this.presenceAttemptId;

    onUpdate({
      state: "connecting",
      label: "Connecting...",
      onlinePlayers: null,
    });

    const attachPresence = async (): Promise<boolean> => {
      const room = await this.client.joinOrCreate("presence");
      if (isStale()) {
        await room.leave().catch(() => {});
        return true;
      }

      this.presenceRoom = room;
      onUpdate({
        state: "connected",
        label: "Connected",
        onlinePlayers: null,
      });

      room.onMessage("online_count", (payload: { onlinePlayers?: number }) => {
        if (isStale() || typeof payload?.onlinePlayers !== "number") {
          return;
        }
        onUpdate({
          state: "connected",
          label: "Connected",
          onlinePlayers: payload.onlinePlayers,
        });
      });

      room.onLeave(() => {
        if (!isStale() && this.presenceRoom === room) {
          this.presenceRoom = null;
          onUpdate({
            state: "offline",
            label: "Disconnected",
            onlinePlayers: null,
          });
        }
      });

      return true;
    };

    try {
      await attachPresence();
    } catch {
      if (isStale()) {
        return;
      }

      if (this.isRemoteEndpoint()) {
        const awake = await this.ensureServerAwake(
          () => {
            if (!isStale()) {
              onUpdate({
                state: "connecting",
                label: "Waking server...",
                onlinePlayers: null,
              });
            }
          },
          55000,
          isStale
        );
        if (awake && !isStale()) {
          try {
            await attachPresence();
            return;
          } catch {
            // Fall through to offline state below
          }
        }
      }

      if (isStale()) {
        return;
      }
      this.presenceRoom = null;
      onUpdate({
        state: "offline",
        label: "Offline",
        onlinePlayers: null,
      });
    }
  }

  async disconnectPresence(): Promise<void> {
    this.presenceAttemptId += 1;
    if (this.presenceRoom) {
      const room = this.presenceRoom;
      this.presenceRoom = null;
      await room.leave().catch(() => {});
    }
  }

  async disconnect(): Promise<void> {
    await this.disconnectPresence();
    if (this.activeRoom) {
      await this.activeRoom.leave().catch(() => {});
      this.activeRoom = null;
    }
  }
}
