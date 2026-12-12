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

/**
 * Handles communication between the browser client and the Colyseus server.
 */
export class ServerConnection {
  private readonly endpoint: string;
  private readonly client: Client;
  private activeRoom: Room | null = null;
  private presenceRoom: Room | null = null;

  constructor(endpoint = ServerConnection.getDefaultEndpoint()) {
    this.endpoint = endpoint;
    this.client = new Client(endpoint);
  }

  static getDefaultEndpoint(): string {
    const protocol = window.location.protocol === "https:" ? "https" : "http";
    const hostname = window.location.hostname || "localhost";
    return `${protocol}://${hostname}:2567`;
  }

  getClient(): Client {
    return this.client;
  }

  getEndpoint(): string {
    return this.endpoint;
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
        }, 2000);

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
   * and the current number of players online.
   */
  async connectPresence(
    onUpdate: (snapshot: PresenceSnapshot) => void
  ): Promise<void> {
    await this.disconnectPresence();

    onUpdate({
      state: "connecting",
      label: "Connecting...",
      onlinePlayers: null,
    });

    try {
      const room = await this.client.joinOrCreate("presence");
      this.presenceRoom = room;

      onUpdate({
        state: "connected",
        label: "Connected",
        onlinePlayers: null,
      });

      room.onMessage("online_count", (payload: { onlinePlayers?: number }) => {
        if (typeof payload?.onlinePlayers !== "number") {
          return;
        }
        onUpdate({
          state: "connected",
          label: "Connected",
          onlinePlayers: payload.onlinePlayers,
        });
      });

      room.onLeave(() => {
        if (this.presenceRoom === room) {
          this.presenceRoom = null;
          onUpdate({
            state: "offline",
            label: "Disconnected",
            onlinePlayers: null,
          });
        }
      });
    } catch {
      this.presenceRoom = null;
      onUpdate({
        state: "offline",
        label: "Offline",
        onlinePlayers: null,
      });
    }
  }

  async disconnectPresence(): Promise<void> {
    if (this.presenceRoom) {
      const room = this.presenceRoom;
      this.presenceRoom = null;
      await room.leave();
    }
  }

  async disconnect(): Promise<void> {
    await this.disconnectPresence();
    if (this.activeRoom) {
      await this.activeRoom.leave();
      this.activeRoom = null;
    }
  }
}
