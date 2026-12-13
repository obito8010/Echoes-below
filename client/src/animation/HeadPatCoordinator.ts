export const HEAD_PAT_MAX_DX = 88; // Works side-by-side or close (~2.7x 32px character body width)
export const HEAD_PAT_MAX_DY = 30;
export const HEAD_PAT_DWELL_MS = 1800;
export const HEAD_PAT_COOLDOWN_MS = 12000;

export type HeadPatActorSnapshot = {
  characterId: "character_a" | "character_b";
  x: number;
  y: number;
  vx: number;
  vy: number;
  grounded: boolean;
  busy: boolean;
};

export type HeadPatEvaluation = {
  triggered: boolean;
  eligible: boolean;
  reason: string;
  dwellProgress: number; // 0..1
  cooldownRemainingMs: number;
  ashFacing: -1 | 1;
  frostFacing: -1 | 1;
};

/**
 * Coordinates Ash-Kip's gentle head pat on Frost-Kip when both characters stand
 * close together and safely idle on flat ground. Shared identically across Local 2P
 * and test harnesses without relying on exact coordinates or one-side assumptions.
 */
export class HeadPatCoordinator {
  private dwellMs = 0;
  private cooldownMs = 0;

  reset(): void {
    this.dwellMs = 0;
    this.cooldownMs = 0;
  }

  getDwellMs(): number {
    return this.dwellMs;
  }

  getCooldownMs(): number {
    return this.cooldownMs;
  }

  update(
    deltaMs: number,
    a: HeadPatActorSnapshot | null,
    b: HeadPatActorSnapshot | null,
    worldSafe: boolean
  ): HeadPatEvaluation {
    const dt = Math.min(deltaMs, 100);
    if (this.cooldownMs > 0) {
      this.cooldownMs = Math.max(0, this.cooldownMs - dt);
    }

    if (!a || !b) {
      this.dwellMs = 0;
      return {
        triggered: false,
        eligible: false,
        reason: "partner_missing",
        dwellProgress: 0,
        cooldownRemainingMs: this.cooldownMs,
        ashFacing: 1,
        frostFacing: -1,
      };
    }

    const ash = a.characterId === "character_a" ? a : b;
    const frost = a.characterId === "character_b" ? a : b;
    if (ash.characterId !== "character_a" || frost.characterId !== "character_b") {
      this.dwellMs = 0;
      return {
        triggered: false,
        eligible: false,
        reason: "pair_mismatch",
        dwellProgress: 0,
        cooldownRemainingMs: this.cooldownMs,
        ashFacing: 1,
        frostFacing: -1,
      };
    }

    const dxAbs = Math.abs(ash.x - frost.x);
    const dyAbs = Math.abs(ash.y - frost.y);
    const ashIdle = Math.abs(ash.vx) < 12 && Math.abs(ash.vy) < 20;
    const frostIdle = Math.abs(frost.vx) < 12 && Math.abs(frost.vy) < 20;

    let reason = "ready";
    if (!worldSafe) reason = "unsafe_world";
    else if (!ash.grounded || !frost.grounded) reason = "not_grounded";
    else if (ash.busy || frost.busy) reason = "busy_action";
    else if (!ashIdle || !frostIdle) reason = "moving";
    else if (dxAbs > HEAD_PAT_MAX_DX || dyAbs > HEAD_PAT_MAX_DY) reason = "too_far";

    const ashFacing: -1 | 1 = frost.x >= ash.x ? 1 : -1;
    const frostFacing: -1 | 1 = ash.x >= frost.x ? 1 : -1;

    if (reason !== "ready") {
      this.dwellMs = 0;
      return {
        triggered: false,
        eligible: false,
        reason,
        dwellProgress: 0,
        cooldownRemainingMs: this.cooldownMs,
        ashFacing,
        frostFacing,
      };
    }

    if (this.cooldownMs > 0) {
      return {
        triggered: false,
        eligible: true,
        reason: "cooldown",
        dwellProgress: 0,
        cooldownRemainingMs: this.cooldownMs,
        ashFacing,
        frostFacing,
      };
    }

    this.dwellMs += dt;
    if (this.dwellMs >= HEAD_PAT_DWELL_MS) {
      this.dwellMs = 0;
      this.cooldownMs = HEAD_PAT_COOLDOWN_MS;
      return {
        triggered: true,
        eligible: true,
        reason: "triggered",
        dwellProgress: 1,
        cooldownRemainingMs: this.cooldownMs,
        ashFacing,
        frostFacing,
      };
    }

    return {
      triggered: false,
      eligible: true,
      reason: "dwelling",
      dwellProgress: Math.min(1, this.dwellMs / HEAD_PAT_DWELL_MS),
      cooldownRemainingMs: 0,
      ashFacing,
      frostFacing,
    };
  }
}
