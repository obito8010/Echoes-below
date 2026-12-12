import { randomBytes } from "node:crypto";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 8;

type ActiveCodeEntry = {
  roomId: string;
  createdAt: number;
  started: boolean;
};

/**
 * Tracks private team codes mapped to active Colyseus TeamRoom IDs,
 * plus started and expired states for server-side validation.
 */
class TeamCodeRegistryImpl {
  private readonly activeByCode = new Map<string, ActiveCodeEntry>();
  private readonly codeByRoomId = new Map<string, string>();
  private readonly expiredCodes = new Set<string>();

  allocate(roomId: string): { normalized: string; formatted: string } {
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const normalized = this.generateRawCode();
      if (!this.activeByCode.has(normalized)) {
        this.expiredCodes.delete(normalized);
        this.activeByCode.set(normalized, {
          roomId,
          createdAt: Date.now(),
          started: false,
        });
        this.codeByRoomId.set(roomId, normalized);
        return {
          normalized,
          formatted: this.formatCode(normalized),
        };
      }
    }
    throw new Error("Unable to allocate unique team code");
  }

  markStarted(roomId: string): void {
    const code = this.codeByRoomId.get(roomId);
    if (!code) {
      return;
    }
    const entry = this.activeByCode.get(code);
    if (entry) {
      entry.started = true;
    }
  }

  releaseByRoomId(roomId: string): void {
    const code = this.codeByRoomId.get(roomId);
    if (!code) {
      return;
    }
    this.codeByRoomId.delete(roomId);
    this.activeByCode.delete(code);
    this.expiredCodes.add(code);
  }

  lookup(rawCode: string):
    | { status: "found"; roomId: string; formatted: string; started: boolean }
    | { status: "expired"; formatted: string }
    | { status: "invalid" } {
    const normalized = rawCode.trim().toUpperCase().replace(/[\s-]+/g, "");
    if (normalized.length !== CODE_LENGTH) {
      return { status: "invalid" };
    }

    const active = this.activeByCode.get(normalized);
    if (active) {
      return {
        status: "found",
        roomId: active.roomId,
        formatted: this.formatCode(normalized),
        started: active.started,
      };
    }

    if (this.expiredCodes.has(normalized)) {
      return {
        status: "expired",
        formatted: this.formatCode(normalized),
      };
    }

    return { status: "invalid" };
  }

  private generateRawCode(): string {
    const bytes = randomBytes(CODE_LENGTH);
    let code = "";
    for (let i = 0; i < CODE_LENGTH; i += 1) {
      code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
    }
    return code;
  }

  private formatCode(normalized: string): string {
    return `${normalized.slice(0, 4)}-${normalized.slice(4, 8)}`;
  }
}

export const TeamCodeRegistry = new TeamCodeRegistryImpl();
