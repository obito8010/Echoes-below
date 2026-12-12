import { matchMaker, Room, ServerError, type Client } from "colyseus";
import { GuestIdentityRegistry } from "../matchmaking/GuestIdentityRegistry.js";
import { OnlineTracker } from "../matchmaking/OnlineTracker.js";

type QueueEntry = {
  client: Client;
  guestId: string;
};

/**
 * FIFO random matchmaking queue that pairs 2 distinct waiting players
 * into a shared TeamRoom without duplicate assignments.
 */
export class RandomQueueRoom extends Room {
  private readonly queue: QueueEntry[] = [];
  private readonly guestBySession = new Map<string, string>();
  private readonly matchedSessions = new Set<string>();
  private isMatching = false;

  override onCreate(): void {
    this.maxClients = 500;
  }

  override onAuth(
    _client: Client,
    options: { guestId?: string } = {}
  ): boolean {
    if (
      typeof options.guestId === "string" &&
      this.queue.some((entry) => entry.guestId === options.guestId)
    ) {
      throw new ServerError(409, "You are already searching in the queue.");
    }
    return true;
  }

  override onJoin(client: Client, options: { guestId?: string } = {}): void {
    const guest = GuestIdentityRegistry.resolveOrIssue(options.guestId);
    OnlineTracker.add(client.sessionId);

    this.guestBySession.set(client.sessionId, guest.guestId);
    this.queue.push({ client, guestId: guest.guestId });

    client.send("queue_status", { position: this.queue.length });
    void this.tryMatchPair();
  }

  override onLeave(client: Client): void {
    OnlineTracker.remove(client.sessionId);
    this.guestBySession.delete(client.sessionId);

    const index = this.queue.findIndex(
      (entry) => entry.client.sessionId === client.sessionId
    );
    if (index !== -1) {
      this.queue.splice(index, 1);
    }
  }

  private async tryMatchPair(): Promise<void> {
    if (this.isMatching) {
      return;
    }

    this.isMatching = true;
    try {
      while (true) {
        this.pruneDisconnected();
        const pair = this.takeNextValidPair();
        if (!pair) {
          break;
        }

        const [entryA, entryB] = pair;
        this.matchedSessions.add(entryA.client.sessionId);
        this.matchedSessions.add(entryB.client.sessionId);

        try {
          const roomCache = await matchMaker.createRoom("team_room", {
            mode: "random",
          });
          const [seatOne, seatTwo] = await Promise.all([
            matchMaker.reserveSeatFor(roomCache, {
              matched: true,
              guestId: entryA.guestId,
            }),
            matchMaker.reserveSeatFor(roomCache, {
              matched: true,
              guestId: entryB.guestId,
            }),
          ]);

          if (this.isClientStillQueued(entryA.client)) {
            entryA.client.send("matched", { reservation: seatOne });
          }
          if (this.isClientStillQueued(entryB.client)) {
            entryB.client.send("matched", { reservation: seatTwo });
          }
        } catch {
          // If pairing failed before delivery, allow still-connected players to re-queue
          this.matchedSessions.delete(entryA.client.sessionId);
          this.matchedSessions.delete(entryB.client.sessionId);
          if (this.isClientStillQueued(entryB.client)) {
            this.queue.unshift(entryB);
          }
          if (this.isClientStillQueued(entryA.client)) {
            this.queue.unshift(entryA);
          }
          break;
        }
      }
    } finally {
      this.isMatching = false;
    }
  }

  private pruneDisconnected(): void {
    for (let i = this.queue.length - 1; i >= 0; i -= 1) {
      const entry = this.queue[i];
      if (
        !this.isClientStillQueued(entry.client) ||
        this.matchedSessions.has(entry.client.sessionId)
      ) {
        this.queue.splice(i, 1);
      }
    }
  }

  private takeNextValidPair(): [QueueEntry, QueueEntry] | null {
    if (this.queue.length < 2) {
      return null;
    }

    const first = this.queue[0];
    for (let i = 1; i < this.queue.length; i += 1) {
      const candidate = this.queue[i];
      if (candidate.guestId !== first.guestId) {
        this.queue.splice(i, 1);
        this.queue.shift();
        return [first, candidate];
      }
    }

    return null;
  }

  private isClientStillQueued(client: Client): boolean {
    return this.clients.some((c) => c.sessionId === client.sessionId);
  }
}
