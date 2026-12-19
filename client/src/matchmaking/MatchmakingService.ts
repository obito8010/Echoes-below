import type { Room, SeatReservation } from "@colyseus/sdk";
import { TeamSession } from "../lobby/TeamSession";
import { GuestIdentityStore } from "../network/GuestIdentity";
import { ServerConnection } from "../network/ServerConnection";

export type MatchmakingStatus = "idle" | "searching" | "matched" | "cancelled" | "error";

export type MatchmakingCallbacks = {
  onStatusChange: (status: MatchmakingStatus, detail: string) => void;
  onMatched: (session: TeamSession) => void;
};

/**
 * Connects players to the Colyseus random 2-player matchmaking queue
 * and transfers matched pairs into a shared TeamRoom waiting room.
 */
export class MatchmakingService {
  private status: MatchmakingStatus = "idle";
  private queueRoom: Room | null = null;
  private isCancelling = false;

  constructor(
    private readonly connection: ServerConnection = new ServerConnection()
  ) {}

  getStatus(): MatchmakingStatus {
    return this.status;
  }

  async startRandomMatch(callbacks: MatchmakingCallbacks): Promise<void> {
    await this.cancelRandomMatch();
    this.isCancelling = false;
    this.status = "searching";
    callbacks.onStatusChange(
      "searching",
      "Connected to matchmaking queue. Waiting for another explorer..."
    );

    try {
      if (this.connection.isRemoteEndpoint()) {
        callbacks.onStatusChange(
          "searching",
          "Waking multiplayer server and connecting to queue..."
        );
        await this.connection.ensureServerAwake();
      }
      const guest = await GuestIdentityStore.ensure(
        this.connection.getEndpoint()
      );
      const queueRoom = await this.connection
        .getClient()
        .joinOrCreate("random_queue", { guestId: guest?.guestId });
      this.queueRoom = queueRoom;

      if (this.isCancelling) {
        await this.leaveQueueRoom();
        return;
      }

      queueRoom.onMessage(
        "queue_status",
        (payload: { position?: number }) => {
          if (this.status === "searching" && typeof payload?.position === "number") {
            callbacks.onStatusChange(
              "searching",
              `Connected to matchmaking queue (Position ${payload.position}). Waiting for another explorer...`
            );
          }
        }
      );

      queueRoom.onMessage(
        "matched",
        async (payload: { reservation?: SeatReservation }) => {
          if (!payload?.reservation || this.isCancelling) {
            return;
          }

          this.status = "matched";
          try {
            const teamRoom = await this.connection
              .getClient()
              .consumeSeatReservation(payload.reservation);
            await this.leaveQueueRoom();
            callbacks.onMatched(new TeamSession(teamRoom));
          } catch {
            this.status = "error";
            await this.leaveQueueRoom();
            callbacks.onStatusChange(
              "error",
              "Matched room expired before joining. Please try searching again."
            );
          }
        }
      );

      queueRoom.onLeave(() => {
        if (this.queueRoom === queueRoom && this.status === "searching") {
          this.queueRoom = null;
          this.status = "error";
          callbacks.onStatusChange(
            "error",
            "Disconnected from matchmaking queue."
          );
        }
      });
    } catch (error) {
      this.queueRoom = null;
      this.status = "error";
      const message =
        error instanceof Error && error.message
          ? error.message
          : "Unable to join matchmaking queue. Check that the multiplayer server is running.";
      callbacks.onStatusChange("error", message);
    }
  }

  async cancelRandomMatch(onCancelled?: () => void): Promise<void> {
    this.isCancelling = true;
    this.status = "cancelled";
    await this.leaveQueueRoom();
    onCancelled?.();
    this.status = "idle";
  }

  private async leaveQueueRoom(): Promise<void> {
    if (this.queueRoom) {
      const room = this.queueRoom;
      this.queueRoom = null;
      await room.leave();
    }
  }
}
