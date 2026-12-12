import { Room, type Client } from "colyseus";
import { OnlineTracker } from "../matchmaking/OnlineTracker.js";

/**
 * Lightweight presence room used by the Main Menu and Lobby to display
 * live connection status and the total number of players currently online.
 */
export class PresenceRoom extends Room {
  private unsubscribeTracker: (() => void) | null = null;

  override onCreate(): void {
    this.maxClients = 1000;
    this.unsubscribeTracker = OnlineTracker.subscribe((onlinePlayers) => {
      this.broadcast("online_count", { onlinePlayers });
    });
  }

  override onJoin(client: Client): void {
    const onlinePlayers = OnlineTracker.add(client.sessionId);
    client.send("online_count", { onlinePlayers });
  }

  override onLeave(client: Client): void {
    OnlineTracker.remove(client.sessionId);
  }

  override onDispose(): void {
    this.unsubscribeTracker?.();
    this.unsubscribeTracker = null;
  }
}
