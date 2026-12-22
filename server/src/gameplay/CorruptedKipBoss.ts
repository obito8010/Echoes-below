export type BossStateName =
  | "dormant"
  | "entrance"
  | "idle"
  | "stalking"
  | "attack_windup"
  | "cleave"
  | "leap"
  | "slam"
  | "projectile_charge"
  | "projectile_release"
  | "melee_attack"
  | "charge_attack"
  | "thunder_attack"
  | "spin_attack"
  | "leap_attack"
  | "overload_attack"
  | "summon_windup"
  | "summoning"
  | "recovery"
  | "phase_transition"
  | "staggered"
  | "defeated";

export type BossAttackKind =
  | "none"
  | "void_stalk"
  | "crimson_cleave"
  | "falling_ruin"
  | "ember_rend"
  | "predators_fury"
  | "royal_sceptre_strike"
  | "frenzied_charge"
  | "thunder_summon"
  | "sunfire_spin"
  | "royal_cataclysm"
  | "echo_overload_burst"
  | "summon_corrupted_sprouts"
  | "sovereigns_wrath";

export interface SyncedBossProjectile {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  kind?: "ember" | "echo_spit";
}

export interface SyncedThunderStrike {
  id: string;
  x: number;
  y: number;
  phase: "telegraph" | "strike";
  timerMs: number;
}

export interface SyncedBossPortal {
  id: string;
  x: number;
  y: number;
  kind: "echo_glider" | "ember_stalker";
  phase: "forming" | "open";
  timerMs: number;
}

export interface SyncedBossMinion {
  id: string;
  kind: "echo_glider" | "ember_stalker";
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: -1 | 1;
  hp: number;
  maxHp: number;
  state:
    | "idle"
    | "move"
    | "dive_windup"
    | "dive_attack"
    | "spit_windup"
    | "spit_attack"
    | "melee_windup"
    | "melee_attack"
    | "defeated";
  hitSeq: number;
}

export interface SyncedBossState {
  id: string;
  name: string;
  title: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: -1 | 1;
  hp: number;
  maxHp: number;
  phase: 1 | 2 | 3;
  state: BossStateName;
  attackKind: BossAttackKind;
  stateTimerMs: number;
  targetLandingX?: number;
  targetLandingY?: number;
  shockwaveX?: number;
  shockwaveRadius?: number;
  overloadRadius?: number;
  thunderStrikes?: SyncedThunderStrike[];
  summonPortals?: SyncedBossPortal[];
  minions?: SyncedBossMinion[];
  hitSeq: number;
  attackSeq: number;
  vulnerable: boolean;
  projectiles: SyncedBossProjectile[];
}

export interface BossPlayerTarget {
  sessionId: string;
  x: number;
  y: number;
  connected: boolean;
}

export interface BossHitEvent {
  sessionId: string;
  halfHeartsCost: number;
  source: string;
  knockbackDir: -1 | 1;
}

export interface ArenaSurface {
  id: string;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export const CORRUPTED_KIP_BOSS_ID = "boss_r4_corrupted_kip";
export const CORRUPTED_KIP_DEFEATED_FLAG = "boss_r4_corrupted_kip_defeated";
export const CORRUPTED_KIP_REWARDED_FLAG = "boss_r4_corrupted_kip_rewarded";
export const CORRUPTED_KIP_REWARD_SHARDS = 25;

export const ARENA_MIN_X = 4230;
export const ARENA_MAX_X = 6100;
export const ARENA_FLOOR_Y = 920;
export const ARENA_CENTER_X = 5175;
export const ARENA_TRIGGER_MIN_X = 4260;

export const ARENA_SURFACES: ArenaSurface[] = [
  { id: "floor", left: 4180, right: 6152, top: 920, bottom: 1360 },
  { id: "west_low", left: 4230, right: 4430, top: 740, bottom: 768 },
  { id: "west_high", left: 4280, right: 4450, top: 565, bottom: 591 },
  { id: "east_low", left: 5780, right: 5980, top: 740, bottom: 768 },
  { id: "east_high", left: 5750, right: 5920, top: 565, bottom: 591 },
];

const BOSS_MAX_HP = 60;
const PHASE2_HP_THRESHOLD = 39; // 65% of 60
const PHASE3_HP_THRESHOLD = 18; // 30% of 60

export class CorruptedKipBossAI {
  public x = ARENA_CENTER_X;
  public y = ARENA_FLOOR_Y;
  public vx = 0;
  public vy = 0;
  public facing: -1 | 1 = -1;
  public hp = BOSS_MAX_HP;
  public readonly maxHp = BOSS_MAX_HP;
  public phase: 1 | 2 | 3 = 1;
  public state: BossStateName = "dormant";
  public attackKind: BossAttackKind = "none";
  public stateTimerMs = 0;
  public targetLandingX: number | undefined;
  public targetLandingY: number | undefined;
  public shockwaveX: number | undefined;
  public shockwaveRadius: number | undefined;
  public hitSeq = 0;
  public attackSeq = 0;
  public projectiles: SyncedBossProjectile[] = [];

  private targetSessionId: string | null = null;
  private hitInvulnMs = 0;
  private staggerHits = 0;
  private staggerImmunityMs = 0;
  private lastAttackKind: BossAttackKind = "none";
  private attackCooldownMs = 0;
  private emberCooldownMs = 0;
  private comboStep = 0;
  private leapStartX = ARENA_CENTER_X;
  private leapStartY = ARENA_FLOOR_Y;
  private leapDurationMs = 680;
  private projSeq = 0;
  private readonly projectileLifeMs = new Map<string, number>();
  private pendingDefeatEvent = false;
  private currentSurface: ArenaSurface = ARENA_SURFACES[0];
  private landingSurface: ArenaSurface = ARENA_SURFACES[0];

  constructor(alreadyDefeated: boolean) {
    if (alreadyDefeated) {
      this.hp = 0;
      this.state = "defeated";
      this.phase = 3;
    }
  }

  public isDefeated(): boolean {
    return this.state === "defeated";
  }

  public isEncounterLocked(): boolean {
    return this.state !== "dormant" && this.state !== "defeated";
  }

  public isVulnerable(): boolean {
    return (
      this.state === "idle" ||
      this.state === "recovery" ||
      this.state === "staggered"
    );
  }

  public canTakeDamage(): boolean {
    return (
      this.state !== "dormant" &&
      this.state !== "entrance" &&
      this.state !== "phase_transition" &&
      this.state !== "defeated" &&
      this.hitInvulnMs <= 0
    );
  }

  public getHitbox(): { left: number; top: number; width: number; height: number } {
    const isLow = this.state === "stalking" || this.state === "leap";
    const w = isLow ? 174 : 148;
    const h = isLow ? 108 : 148;
    return {
      left: this.x - w * 0.5,
      top: this.y - h,
      width: w,
      height: h,
    };
  }

  public resetForRetry(): void {
    if (this.state === "defeated") {
      return;
    }
    this.x = ARENA_CENTER_X;
    this.y = ARENA_FLOOR_Y;
    this.vx = 0;
    this.vy = 0;
    this.facing = -1;
    this.hp = BOSS_MAX_HP;
    this.phase = 1;
    this.state = "dormant";
    this.attackKind = "none";
    this.stateTimerMs = 0;
    this.targetLandingX = undefined;
    this.targetLandingY = undefined;
    this.shockwaveX = undefined;
    this.shockwaveRadius = undefined;
    this.projectiles = [];
    this.targetSessionId = null;
    this.hitInvulnMs = 0;
    this.staggerHits = 0;
    this.staggerImmunityMs = 0;
    this.attackCooldownMs = 0;
    this.emberCooldownMs = 0;
    this.comboStep = 0;
    this.projectileLifeMs.clear();
    this.currentSurface = ARENA_SURFACES[0];
    this.landingSurface = ARENA_SURFACES[0];
  }

  public consumeDefeatEvent(): boolean {
    if (!this.pendingDefeatEvent) {
      return false;
    }
    this.pendingDefeatEvent = false;
    return true;
  }

  public applyPlayerAttackHit(
    attackerX: number,
    damage: number
  ): { accepted: boolean; defeatedNow: boolean; staggeredNow: boolean } {
    if (!this.canTakeDamage()) {
      return { accepted: false, defeatedNow: false, staggeredNow: false };
    }
    this.hitSeq += 1;
    this.hitInvulnMs = 190;
    this.hp = Math.max(0, this.hp - damage);

    if (this.hp <= 0) {
      this.hp = 0;
      this.state = "defeated";
      this.attackKind = "none";
      this.vx = 0;
      this.vy = 0;
      this.projectiles = [];
      this.shockwaveRadius = undefined;
      this.targetLandingX = undefined;
      this.targetLandingY = undefined;
      this.pendingDefeatEvent = true;
      return { accepted: true, defeatedNow: true, staggeredNow: false };
    }

    if (this.phase === 1 && this.hp <= PHASE2_HP_THRESHOLD) {
      this.enterPhaseTransition(2, 1500);
      return { accepted: true, defeatedNow: false, staggeredNow: false };
    }
    if (this.phase === 2 && this.hp <= PHASE3_HP_THRESHOLD) {
      this.enterPhaseTransition(3, 1300);
      return { accepted: true, defeatedNow: false, staggeredNow: false };
    }

    let staggeredNow = false;
    if (
      (this.state === "recovery" || this.state === "idle") &&
      this.staggerImmunityMs <= 0
    ) {
      this.staggerHits += 1;
      if (this.staggerHits >= 3) {
        this.staggerHits = 0;
        this.staggerImmunityMs = 5200;
        this.state = "staggered";
        this.attackKind = "none";
        this.stateTimerMs = 1100;
        this.vx = attackerX <= this.x ? 45 : -45;
        staggeredNow = true;
      }
    }

    return { accepted: true, defeatedNow: false, staggeredNow };
  }

  private enterPhaseTransition(nextPhase: 2 | 3, durationMs: number): void {
    this.phase = nextPhase;
    this.state = "phase_transition";
    this.attackKind = "none";
    this.stateTimerMs = durationMs;
    this.vx = 0;
    this.vy = 0;
    if (this.y < this.currentSurface.top - 5) {
      this.currentSurface = ARENA_SURFACES[0];
    }
    this.y = this.currentSurface.top;
    const bounds = this.getSurfaceWalkBounds(this.currentSurface);
    this.x = clamp(this.x, bounds.minX, bounds.maxX);
    this.projectiles = [];
    this.targetLandingX = undefined;
    this.targetLandingY = undefined;
    this.shockwaveRadius = undefined;
    this.staggerHits = 0;
    this.attackSeq += 1;
  }

  public step(
    deltaMs: number,
    players: BossPlayerTarget[]
  ): BossHitEvent[] {
    const dt = Math.min(0.05, Math.max(0.001, deltaMs / 1000));
    const hits: BossHitEvent[] = [];

    if (this.hitInvulnMs > 0) {
      this.hitInvulnMs = Math.max(0, this.hitInvulnMs - deltaMs);
    }
    if (this.staggerImmunityMs > 0) {
      this.staggerImmunityMs = Math.max(0, this.staggerImmunityMs - deltaMs);
    }
    if (this.attackCooldownMs > 0) {
      this.attackCooldownMs = Math.max(0, this.attackCooldownMs - deltaMs);
    }
    if (this.emberCooldownMs > 0) {
      this.emberCooldownMs = Math.max(0, this.emberCooldownMs - deltaMs);
    }

    const activePlayers = players.filter((p) => p.connected);

    if (this.state === "defeated") {
      this.vx = 0;
      this.vy = 0;
      this.projectiles = [];
      this.projectileLifeMs.clear();
      return hits;
    }

    if (this.state === "dormant") {
      this.projectiles = [];
      this.projectileLifeMs.clear();
      if (
        activePlayers.length > 0 &&
        activePlayers.every((p) => p.x >= ARENA_TRIGGER_MIN_X)
      ) {
        this.state = "entrance";
        this.stateTimerMs = 2100;
        this.attackSeq += 1;
        this.facing = -1;
      }
      return hits;
    }

    this.stepProjectiles(dt, activePlayers, hits);

    this.stateTimerMs = Math.max(0, this.stateTimerMs - deltaMs);

    switch (this.state) {
      case "entrance":
      case "phase_transition": {
        if (this.stateTimerMs <= 0) {
          this.state = "idle";
          this.stateTimerMs = 450;
          this.pickTarget(activePlayers);
        }
        break;
      }
      case "staggered": {
        const bounds = this.getSurfaceWalkBounds(this.currentSurface);
        this.vx *= 0.88;
        this.x = clamp(this.x + this.vx * dt, bounds.minX, bounds.maxX);
        if (this.stateTimerMs <= 0) {
          this.vx = 0;
          this.state = "idle";
          this.stateTimerMs = this.getDecisionIntervalMs();
        }
        break;
      }
      case "idle": {
        const target = this.pickTarget(activePlayers);
        if (target) {
          this.facing = target.x >= this.x ? 1 : -1;
        }
        if (this.stateTimerMs <= 0 && this.attackCooldownMs <= 0 && target) {
          this.chooseNextAttack(target);
        }
        break;
      }
      case "attack_windup": {
        this.vx = 0;
        if (this.stateTimerMs <= 0) {
          this.beginCommittedAttack(activePlayers);
        }
        break;
      }
      case "stalking": {
        const bounds = this.getSurfaceWalkBounds(this.currentSurface);
        this.x += this.vx * dt;
        const hitEdge = this.x <= bounds.minX || this.x >= bounds.maxX;
        this.x = clamp(this.x, bounds.minX, bounds.maxX);
        this.checkMeleeBoxHit(
          activePlayers,
          {
            left: this.x - 70,
            top: this.y - 106,
            width: 140,
            height: 102,
          },
          1,
          "Corrupted Kip Void Stalk",
          hits
        );
        if (hitEdge || this.stateTimerMs <= 0) {
          this.vx = 0;
          if (this.attackKind === "predators_fury" && this.comboStep === 0) {
            this.comboStep = 1;
            const target = this.getLockedOrClosestTarget(activePlayers);
            if (target) {
              this.facing = target.x >= this.x ? 1 : -1;
              const evalInfo = this.evaluateTarget(target);
              if (!evalInfo.sameSurface || Math.abs(target.x - this.x) > 165) {
                this.setupLeapDestination(target, evalInfo.targetSurface);
              }
            }
            this.state = "attack_windup";
            this.stateTimerMs = 340;
            this.attackSeq += 1;
          } else {
            this.enterRecovery(this.attackKind === "predators_fury" ? 950 : 650);
          }
        }
        break;
      }
      case "cleave": {
        this.vx = 0;
        const reach = 195;
        const boxLeft = this.facing > 0 ? this.x - 20 : this.x - reach;
        this.checkMeleeBoxHit(
          activePlayers,
          {
            left: boxLeft,
            top: this.y - 115,
            width: reach + 20,
            height: 105,
          },
          2,
          "Corrupted Kip Crimson Cleave",
          hits
        );
        if (this.stateTimerMs <= 0) {
          this.enterRecovery(this.attackKind === "predators_fury" ? 950 : 620);
        }
        break;
      }
      case "leap": {
        const elapsed = this.leapDurationMs - this.stateTimerMs;
        const t = clamp(elapsed / this.leapDurationMs, 0, 1);
        const destX = this.targetLandingX ?? this.x;
        const destY = this.targetLandingY ?? ARENA_FLOOR_Y;
        this.x = clamp(
          this.leapStartX + (destX - this.leapStartX) * t,
          ARENA_MIN_X,
          ARENA_MAX_X
        );
        const linearY = this.leapStartY + (destY - this.leapStartY) * t;
        const arcBoost = 210 + Math.abs(destY - this.leapStartY) * 0.25;
        this.y = linearY - Math.sin(t * Math.PI) * arcBoost;
        if (this.stateTimerMs <= 0) {
          this.currentSurface = this.landingSurface;
          this.y = destY;
          this.state = "slam";
          this.stateTimerMs = 400;
          this.shockwaveX = this.x;
          this.shockwaveRadius = 28;
          this.attackSeq += 1;
        }
        break;
      }
      case "slam": {
        const surfY = this.currentSurface.top;
        this.y = surfY;
        const maxWave = this.phase === 3 ? 235 : 210;
        const elapsed = 400 - this.stateTimerMs;
        this.shockwaveRadius = 28 + (maxWave - 28) * clamp(elapsed / 320, 0, 1);
        if (elapsed < 160) {
          this.checkMeleeBoxHit(
            activePlayers,
            {
              left: this.x - 92,
              top: surfY - 118,
              width: 184,
              height: 118,
            },
            2,
            "Corrupted Kip Falling Ruin",
            hits
          );
        }
        const waveR = this.shockwaveRadius ?? 0;
        const waveLeft = Math.max(this.currentSurface.left, (this.shockwaveX ?? this.x) - waveR);
        const waveRight = Math.min(this.currentSurface.right, (this.shockwaveX ?? this.x) + waveR);
        this.checkMeleeBoxHit(
          activePlayers,
          {
            left: waveLeft,
            top: surfY - 34,
            width: Math.max(0, waveRight - waveLeft),
            height: 40,
          },
          1,
          "Corrupted Kip Shockwave",
          hits
        );
        if (this.stateTimerMs <= 0) {
          this.shockwaveRadius = undefined;
          this.targetLandingX = undefined;
          this.targetLandingY = undefined;
          this.enterRecovery(750);
        }
        break;
      }
      case "projectile_charge": {
        this.vx = 0;
        const target = this.getLockedOrClosestTarget(activePlayers);
        if (target) {
          this.facing = target.x >= this.x ? 1 : -1;
        }
        if (this.stateTimerMs <= 0) {
          this.state = "projectile_release";
          this.stateTimerMs = 340;
          this.attackSeq += 1;
          this.spawnEmberProjectile(target);
        }
        break;
      }
      case "projectile_release": {
        if (this.stateTimerMs <= 0) {
          this.enterRecovery(640);
        }
        break;
      }
      case "recovery": {
        this.vx = 0;
        if (this.stateTimerMs <= 0) {
          this.attackKind = "none";
          this.state = "idle";
          this.stateTimerMs = this.getDecisionIntervalMs();
        }
        break;
      }
    }

    return hits;
  }

  private getSurfaceWalkBounds(surface: ArenaSurface): { minX: number; maxX: number } {
    if (surface.id === "floor") {
      return { minX: ARENA_MIN_X, maxX: ARENA_MAX_X };
    }
    return { minX: surface.left + 28, maxX: surface.right - 28 };
  }

  private findPlatformForPlayer(px: number, py: number): ArenaSurface {
    let best: ArenaSurface = ARENA_SURFACES[0];
    let bestScore = Infinity;
    for (const s of ARENA_SURFACES) {
      if (px >= s.left - 12 && px <= s.right + 12 && py <= s.top + 28) {
        const score = Math.abs(py - s.top);
        if (score < bestScore) {
          bestScore = score;
          best = s;
        }
      }
    }
    return best;
  }

  private evaluateTarget(target: BossPlayerTarget): {
    dx: number;
    dy: number;
    targetSurface: ArenaSurface;
    sameSurface: boolean;
    isElevated: boolean;
  } {
    const targetSurface = this.findPlatformForPlayer(target.x, target.y);
    const dx = target.x - this.x;
    const dy = this.y - target.y;
    const sameSurface =
      this.currentSurface.id === targetSurface.id && Math.abs(dy) <= 55;
    const isElevated = targetSurface.top < this.currentSurface.top - 30 || dy > 65;
    return { dx, dy, targetSurface, sameSurface, isElevated };
  }

  private setupLeapDestination(target: BossPlayerTarget, destSurface: ArenaSurface): void {
    this.landingSurface = destSurface;
    const bounds = this.getSurfaceWalkBounds(destSurface);
    this.targetLandingX = clamp(target.x, bounds.minX, bounds.maxX);
    this.targetLandingY = destSurface.top;
  }

  private getDecisionIntervalMs(): number {
    if (this.phase === 3) return 440;
    if (this.phase === 2) return 640;
    return 840;
  }

  private pickTarget(players: BossPlayerTarget[]): BossPlayerTarget | null {
    const inArena = players.filter((p) => p.x >= 4170);
    const pool = inArena.length > 0 ? inArena : players;
    if (pool.length === 0) {
      this.targetSessionId = null;
      return null;
    }
    let best = pool[0];
    let bestDist = Math.hypot(best.x - this.x, best.y - this.y);
    for (let i = 1; i < pool.length; i++) {
      const d = Math.hypot(pool[i].x - this.x, pool[i].y - this.y);
      if (d < bestDist) {
        best = pool[i];
        bestDist = d;
      }
    }
    this.targetSessionId = best.sessionId;
    return best;
  }

  private getLockedOrClosestTarget(
    players: BossPlayerTarget[]
  ): BossPlayerTarget | null {
    if (this.targetSessionId) {
      const locked = players.find((p) => p.sessionId === this.targetSessionId);
      if (locked) return locked;
    }
    return this.pickTarget(players);
  }

  private chooseNextAttack(target: BossPlayerTarget): void {
    const evalInfo = this.evaluateTarget(target);
    const dist = Math.hypot(evalInfo.dx, evalInfo.dy);
    this.facing = evalInfo.dx >= 0 ? 1 : -1;
    this.comboStep = 0;
    const canEmber = this.emberCooldownMs <= 0 && this.lastAttackKind !== "ember_rend";

    const candidates: BossAttackKind[] = [];
    if (dist <= 180) {
      // Close range: prefer Crimson Cleave on same surface, Falling Ruin on different elevation
      if (evalInfo.sameSurface) {
        candidates.push("crimson_cleave", "crimson_cleave", "falling_ruin");
        if (this.phase >= 2) candidates.push("predators_fury");
      } else {
        candidates.push("falling_ruin", "falling_ruin");
        if (canEmber) candidates.push("ember_rend");
      }
    } else if (dist <= 420) {
      // Medium range: mix Void Stalk & Ember Rend (and Falling Ruin if elevated)
      if (evalInfo.sameSurface) {
        candidates.push("void_stalk", "void_stalk", "falling_ruin");
        if (canEmber) candidates.push("ember_rend", "ember_rend");
        if (this.phase >= 2) candidates.push("predators_fury");
      } else {
        candidates.push("falling_ruin", "falling_ruin");
        if (canEmber) candidates.push("ember_rend", "ember_rend");
        if (this.phase >= 2) candidates.push("predators_fury");
      }
    } else {
      // Long range (>420px): prefer Ember Rend with cooldown, fallback to Void Stalk / Falling Ruin
      if (canEmber) {
        candidates.push("ember_rend", "ember_rend", "ember_rend", "void_stalk");
      } else {
        candidates.push(evalInfo.sameSurface ? "void_stalk" : "falling_ruin", "falling_ruin");
        if (this.phase >= 2) candidates.push("predators_fury");
      }
    }

    const filtered = candidates.filter((c) => c !== this.lastAttackKind);
    const pool = filtered.length > 0 ? filtered : candidates;
    const chosen = pool[Math.floor(Math.random() * pool.length)];

    this.attackKind = chosen;
    this.lastAttackKind = chosen;
    this.attackSeq += 1;

    if (chosen === "ember_rend") {
      this.emberCooldownMs = this.phase === 3 ? 1900 : 2400;
      this.state = "projectile_charge";
      this.stateTimerMs = this.phase === 3 ? 620 : 720;
    } else if (chosen === "falling_ruin") {
      this.state = "attack_windup";
      this.stateTimerMs = 480;
      this.setupLeapDestination(target, evalInfo.targetSurface);
    } else {
      this.state = "attack_windup";
      this.stateTimerMs = chosen === "crimson_cleave" ? 500 : 520;
    }
  }

  private beginCommittedAttack(players: BossPlayerTarget[]): void {
    const target = this.getLockedOrClosestTarget(players);
    if (this.attackKind === "void_stalk") {
      this.state = "stalking";
      const speed = this.phase === 3 ? 520 : 460;
      this.vx = this.facing * speed;
      this.stateTimerMs = 920;
      this.attackSeq += 1;
    } else if (this.attackKind === "crimson_cleave") {
      this.state = "cleave";
      this.stateTimerMs = 320;
      this.attackSeq += 1;
    } else if (this.attackKind === "falling_ruin") {
      this.leapStartX = this.x;
      this.leapStartY = this.y;
      this.leapDurationMs = this.phase === 3 ? 620 : 680;
      if (this.targetLandingX === undefined || this.targetLandingY === undefined) {
        const destSurf = target ? this.findPlatformForPlayer(target.x, target.y) : ARENA_SURFACES[0];
        this.setupLeapDestination(
          target ?? { sessionId: "", x: this.x + this.facing * 200, y: destSurf.top, connected: true },
          destSurf
        );
      }
      this.state = "leap";
      this.stateTimerMs = this.leapDurationMs;
      this.attackSeq += 1;
    } else if (this.attackKind === "predators_fury") {
      if (this.comboStep === 0) {
        this.state = "stalking";
        this.vx = this.facing * (this.phase === 3 ? 500 : 450);
        this.stateTimerMs = 680;
        this.attackSeq += 1;
      } else if (
        this.targetLandingX !== undefined &&
        this.targetLandingY !== undefined &&
        Math.abs(this.targetLandingY - this.y) > 35
      ) {
        this.leapStartX = this.x;
        this.leapStartY = this.y;
        this.leapDurationMs = this.phase === 3 ? 600 : 660;
        this.state = "leap";
        this.stateTimerMs = this.leapDurationMs;
        this.attackSeq += 1;
      } else {
        this.state = "cleave";
        this.stateTimerMs = 320;
        this.attackSeq += 1;
      }
    }
  }

  private enterRecovery(durationMs: number): void {
    this.state = "recovery";
    this.stateTimerMs = this.phase === 3 ? Math.round(durationMs * 0.85) : durationMs;
    this.attackCooldownMs = this.phase === 3 ? 380 : 520;
    this.vx = 0;
  }

  private spawnEmberProjectile(target: BossPlayerTarget | null): void {
    this.projSeq += 1;
    const id = `kip_ember_${this.projSeq}`;
    const speed = this.phase === 3 ? 580 : 520;
    const spawnX = this.x + this.facing * 82;
    const spawnY = this.y - 64;
    let vx = this.facing * speed;
    let vy = 0;
    if (target) {
      const dx = target.x - spawnX;
      const dy = (target.y - 38) - spawnY;
      const len = Math.hypot(dx, dy);
      if (len > 20) {
        vx = (dx / len) * speed;
        vy = (dy / len) * speed;
      }
    }
    this.projectileLifeMs.set(id, 2600);
    this.projectiles.push({
      id,
      x: spawnX,
      y: spawnY,
      vx,
      vy,
      radius: 22,
    });
  }

  private stepProjectiles(
    dt: number,
    players: BossPlayerTarget[],
    hits: BossHitEvent[]
  ): void {
    if (this.projectiles.length === 0) {
      return;
    }
    const dtMs = dt * 1000;
    const remaining: SyncedBossProjectile[] = [];
    for (const proj of this.projectiles) {
      const life = (this.projectileLifeMs.get(proj.id) ?? 0) - dtMs;
      if (life <= 0) {
        this.projectileLifeMs.delete(proj.id);
        continue;
      }
      this.projectileLifeMs.set(proj.id, life);
      proj.x += proj.vx * dt;
      proj.y += proj.vy * dt;
      if (
        proj.x <= ARENA_MIN_X - 20 ||
        proj.x >= ARENA_MAX_X + 20 ||
        proj.y <= 55 ||
        proj.y >= ARENA_FLOOR_Y + 12
      ) {
        this.projectileLifeMs.delete(proj.id);
        continue;
      }
      let hitPlatform = false;
      for (let i = 1; i < ARENA_SURFACES.length; i++) {
        const s = ARENA_SURFACES[i];
        if (
          proj.x >= s.left &&
          proj.x <= s.right &&
          proj.y + proj.radius * 0.5 >= s.top &&
          proj.y - proj.radius * 0.5 <= s.bottom
        ) {
          hitPlatform = true;
          break;
        }
      }
      if (hitPlatform) {
        this.projectileLifeMs.delete(proj.id);
        continue;
      }

      let hitPlayer = false;
      for (const p of players) {
        if (p.x < 4170) continue;
        const dx = p.x - proj.x;
        const dy = (p.y - 32) - proj.y;
        if (dx * dx + dy * dy <= (proj.radius + 22) * (proj.radius + 22)) {
          hits.push({
            sessionId: p.sessionId,
            halfHeartsCost: 1,
            source: "Corrupted Kip Ember Rend",
            knockbackDir: proj.vx >= 0 ? 1 : -1,
          });
          hitPlayer = true;
          break;
        }
      }
      if (hitPlayer) {
        this.projectileLifeMs.delete(proj.id);
      } else {
        remaining.push(proj);
      }
    }
    this.projectiles = remaining;
  }

  private checkMeleeBoxHit(
    players: BossPlayerTarget[],
    box: { left: number; top: number; width: number; height: number },
    halfHeartsCost: number,
    source: string,
    hits: BossHitEvent[]
  ): void {
    for (const p of players) {
      if (p.x < 4170) continue;
      const pLeft = p.x - 18;
      const pTop = p.y - 62;
      const pRight = p.x + 18;
      const pBottom = p.y;
      if (
        pLeft < box.left + box.width &&
        pRight > box.left &&
        pTop < box.top + box.height &&
        pBottom > box.top
      ) {
        hits.push({
          sessionId: p.sessionId,
          halfHeartsCost,
          source,
          knockbackDir: p.x >= this.x ? 1 : -1,
        });
      }
    }
  }

  public toSnapshot(): SyncedBossState {
    return {
      id: CORRUPTED_KIP_BOSS_ID,
      name: "THE CORRUPTED KIP",
      title: "THE VOID STALKER",
      x: Math.round(this.x * 10) / 10,
      y: Math.round(this.y * 10) / 10,
      vx: Math.round(this.vx * 10) / 10,
      vy: Math.round(this.vy * 10) / 10,
      facing: this.facing,
      hp: this.hp,
      maxHp: this.maxHp,
      phase: this.phase,
      state: this.state,
      attackKind: this.attackKind,
      stateTimerMs: Math.round(this.stateTimerMs),
      targetLandingX: this.targetLandingX,
      targetLandingY: this.targetLandingY,
      shockwaveX: this.shockwaveX,
      shockwaveRadius: this.shockwaveRadius,
      hitSeq: this.hitSeq,
      attackSeq: this.attackSeq,
      vulnerable: this.isVulnerable(),
      projectiles: this.projectiles.map((p) => ({ ...p })),
    };
  }
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}
