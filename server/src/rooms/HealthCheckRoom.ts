import { Room, type Client } from "colyseus";

/**
 * Minimal Stage 1 room used only to verify that the Phaser client
 * can establish a live WebSocket connection to the Colyseus server.
 */
export class HealthCheckRoom extends Room {
  override onCreate(): void {
    this.maxClients = 2;
    this.onMessage("ping", (client) => {
      client.send("pong", { serverTime: Date.now() });
    });
  }

  override onJoin(client: Client): void {
    console.log(`[HealthCheckRoom] Client connected: ${client.sessionId}`);
    client.send("welcome", { message: "Connected to ECHOES BELOW server" });
  }

  override onLeave(client: Client): void {
    console.log(`[HealthCheckRoom] Client disconnected: ${client.sessionId}`);
  }
}
