import { GuestIdentityStore } from "../network/GuestIdentity";
import { ServerConnection } from "../network/ServerConnection";
import { validateTeamCode } from "./TeamCode";
import { TeamSession } from "./TeamSession";

export type JoinRoomErrorReason =
  | "invalid"
  | "full"
  | "expired"
  | "started"
  | "unavailable";

export type CreateTeamResult =
  | {
      ok: true;
      session: TeamSession;
    }
  | {
      ok: false;
      message: string;
    };

export type JoinTeamResult =
  | {
      ok: true;
      session: TeamSession;
    }
  | {
      ok: false;
      reason: JoinRoomErrorReason;
      message: string;
    };

type ResolveCodeResponse = {
  ok: boolean;
  roomId?: string;
  formattedCode?: string;
  reason?: JoinRoomErrorReason;
};

/**
 * Handles private 2-player team room creation and joining by team code
 * via the Colyseus multiplayer server.
 */
export class LobbyService {
  constructor(
    private readonly connection: ServerConnection = new ServerConnection()
  ) {}

  async createPrivateTeam(): Promise<CreateTeamResult> {
    try {
      if (this.connection.isRemoteEndpoint()) {
        await this.connection.ensureServerAwake();
      }
      const guest = await GuestIdentityStore.ensure(
        this.connection.getEndpoint()
      );
      const room = await this.connection.getClient().create("team_room", {
        mode: "private",
        guestId: guest?.guestId,
      });
      return {
        ok: true,
        session: new TeamSession(room),
      };
    } catch {
      return {
        ok: false,
        message:
          "Unable to create team room. Make sure the multiplayer server is running.",
      };
    }
  }

  async joinByTeamCode(rawCode: string): Promise<JoinTeamResult> {
    const validation = validateTeamCode(rawCode);
    if (!validation.valid) {
      return {
        ok: false,
        reason: "invalid",
        message: validation.message,
      };
    }

    try {
      if (this.connection.isRemoteEndpoint()) {
        await this.connection.ensureServerAwake();
      }
      const endpoint = this.connection.getEndpoint();
      const guest = await GuestIdentityStore.ensure(endpoint);
      const url = `${endpoint}/lobby/resolve-code?code=${encodeURIComponent(
        validation.normalized
      )}`;
      const response = await fetch(url);
      if (!response.ok) {
        return {
          ok: false,
          reason: "unavailable",
          message: LobbyService.describeJoinError(
            "unavailable",
            validation.formatted
          ),
        };
      }

      const data = (await response.json()) as ResolveCodeResponse;
      if (!data.ok || !data.roomId) {
        const reason = data.reason ?? "invalid";
        return {
          ok: false,
          reason,
          message: LobbyService.describeJoinError(
            reason,
            data.formattedCode ?? validation.formatted
          ),
        };
      }

      const room = await this.connection.getClient().joinById(data.roomId, {
        guestId: guest?.guestId,
      });
      return {
        ok: true,
        session: new TeamSession(room),
      };
    } catch (error) {
      const text = error instanceof Error ? error.message.toLowerCase() : "";
      if (text.includes("started")) {
        return {
          ok: false,
          reason: "started",
          message: LobbyService.describeJoinError(
            "started",
            validation.formatted
          ),
        };
      }
      if (text.includes("full") || text.includes("locked") || text.includes("409")) {
        return {
          ok: false,
          reason: "full",
          message: LobbyService.describeJoinError("full", validation.formatted),
        };
      }
      return {
        ok: false,
        reason: "unavailable",
        message: LobbyService.describeJoinError(
          "unavailable",
          validation.formatted
        ),
      };
    }
  }

  static describeJoinError(
    reason: JoinRoomErrorReason,
    codeLabel?: string
  ): string {
    const target = codeLabel ? ` (${codeLabel})` : "";
    switch (reason) {
      case "invalid":
        return `Team code${target} was not found. Check the code and try again.`;
      case "full":
        return `Team${target} is already full (2/2 players).`;
      case "expired":
        return `Team${target} has expired or closed.`;
      case "started":
        return `Team${target} has already started their expedition.`;
      case "unavailable":
        return `Unable to reach team${target}. Check that the multiplayer server is running.`;
    }
  }
}
