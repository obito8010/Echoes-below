import type { Room } from "@colyseus/sdk";
import { GuestIdentityStore, type GuestIdentity } from "../network/GuestIdentity";
import type { ServerConnection } from "../network/ServerConnection";

export type CharacterSlotId = "character_a" | "character_b";

export type TeamSlotState = {
  slot: 1 | 2;
  sessionId: string | null;
  guestId: string | null;
  guestLabel: string | null;
  connected: boolean;
  reconnecting: boolean;
  isHost: boolean;
  ready: boolean;
  characterId: CharacterSlotId;
};

export type TeamWaitingState = {
  roomId: string;
  mode: "private" | "random";
  teamCode: string;
  phase: "waiting" | "started";
  waitingMessage: string;
  players: [TeamSlotState, TeamSlotState];
};

export type ExpeditionStartedPayload = {
  roomId: string;
  currentRoomId?: string;
  players: Array<{
    slot: 1 | 2;
    sessionId: string | null;
    guestLabel: string | null;
    characterId: CharacterSlotId;
  }>;
};

export type TeamSessionHandlers = {
  onState: (state: TeamWaitingState) => void;
  onNotice: (message: string) => void;
  onStarted: (payload: ExpeditionStartedPayload) => void;
  onDisconnected: () => void;
};

const RECONNECT_TOKEN_KEY = "echoes_below_reconnect_token_v1";

/**
 * Wraps the active Colyseus TeamRoom connection for the Waiting Room,
 * including reconnection token persistence for unexpected disconnects.
 */
export class TeamSession {
  private latestState: TeamWaitingState | null = null;
  private handlers: TeamSessionHandlers | null = null;
  private leavingIntentionally = false;
  private leavePromise: Promise<void> | null = null;
  private readonly unsubscribers: Array<() => void> = [];

  constructor(private readonly room: Room) {
    TeamSession.saveReconnectToken(this.room.reconnectionToken);

    this.unsubscribers.push(
      this.room.onMessage("guest_identity", (identity: GuestIdentity) => {
        if (identity?.guestId && identity?.guestLabel) {
          GuestIdentityStore.save(identity);
        }
      })
    );

    this.unsubscribers.push(
      this.room.onMessage("waiting_state", (state: TeamWaitingState) => {
        this.latestState = state;
        this.handlers?.onState(state);
      })
    );

    this.unsubscribers.push(
      this.room.onMessage("room_notice", (payload: { message?: string }) => {
        if (payload?.message) {
          this.handlers?.onNotice(payload.message);
        }
      })
    );

    this.unsubscribers.push(
      this.room.onMessage(
        "expedition_started",
        (payload: ExpeditionStartedPayload) => {
          this.handlers?.onStarted(payload);
        }
      )
    );

    const handleLeave = () => {
      if (!this.leavingIntentionally) {
        this.handlers?.onDisconnected();
      }
    };
    this.room.onLeave(handleLeave);
    this.unsubscribers.push(() => {
      this.room.onLeave.remove(handleLeave);
    });
  }

  get mySessionId(): string {
    return this.room.sessionId;
  }

  getRoom(): Room {
    return this.room;
  }

  get reconnectionToken(): string {
    return this.room.reconnectionToken;
  }

  static hasSavedReconnectToken(): boolean {
    try {
      return Boolean(window.sessionStorage.getItem(RECONNECT_TOKEN_KEY));
    } catch {
      return false;
    }
  }

  static clearReconnectToken(): void {
    try {
      window.sessionStorage.removeItem(RECONNECT_TOKEN_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  private static saveReconnectToken(token: string): void {
    try {
      if (token) {
        window.sessionStorage.setItem(RECONNECT_TOKEN_KEY, token);
      }
    } catch {
      // Ignore storage errors
    }
  }

  static async tryReconnect(
    connection: ServerConnection,
    explicitToken?: string
  ): Promise<TeamSession | null> {
    let token = explicitToken ?? "";
    if (!token) {
      try {
        token = window.sessionStorage.getItem(RECONNECT_TOKEN_KEY) ?? "";
      } catch {
        token = "";
      }
    }

    if (!token) {
      return null;
    }

    try {
      const room = await connection.getClient().reconnect(token);
      return new TeamSession(room);
    } catch {
      TeamSession.clearReconnectToken();
      return null;
    }
  }

  attach(handlers: TeamSessionHandlers): void {
    if (this.leavingIntentionally) {
      return;
    }
    this.handlers = handlers;
    if (this.latestState) {
      handlers.onState(this.latestState);
    }
    this.safeSend("request_state");
  }

  detach(): void {
    this.handlers = null;
  }

  selectCharacter(characterId: CharacterSlotId): void {
    this.safeSend("select_character", { characterId });
  }

  toggleReady(): void {
    this.safeSend("toggle_ready");
  }

  startExpedition(): void {
    this.safeSend("start_expedition");
  }

  leave(): Promise<void> {
    if (this.leavePromise) {
      return this.leavePromise;
    }
    this.leavingIntentionally = true;
    TeamSession.clearReconnectToken();
    for (const off of this.unsubscribers) {
      off();
    }
    this.unsubscribers.length = 0;
    this.handlers = null;

    this.leavePromise = (async () => {
      try {
        await Promise.race([
          Promise.resolve(this.room.leave()).catch(() => {}),
          new Promise<void>((resolve) => {
            globalThis.setTimeout(resolve, 900);
          }),
        ]);
      } catch {
        // Ignore already-closed or interrupted socket errors during leave
      }
    })();

    return this.leavePromise;
  }

  private safeSend(type: string, message?: unknown): void {
    if (this.leavingIntentionally) {
      return;
    }
    try {
      this.room.send(type, message);
    } catch {
      // Ignore send errors if the WebSocket dropped mid-transition
    }
  }
}
