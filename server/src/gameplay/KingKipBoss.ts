import type {
  BossAttackKind,
  BossStateName,
  BossHitEvent,
  BossPlayerTarget,
  SyncedBossMinion,
  SyncedBossPortal,
  SyncedBossProjectile,
  SyncedBossState,
  SyncedThunderStrike,
} from "./CorruptedKipBoss.js";

export const KING_KIP_BOSS_ID = "boss_r6_king_kip";
export const KING_KIP_DEFEATED_FLAG = "boss_r6_king_kip_defeated";
export const KING_KIP_REWARDED_FLAG = "boss_r6_king_kip_rewarded";
export const KING_KIP_REWARD_SHARDS = 50;

// Stage 05 — THE SHATTERED CANOPY (room_06) central arena geometry
export const KING_KIP_ARENA_MIN_X = 1980;
export const KING_KIP_ARENA_MAX_X = 4620;
export const KING_KIP_LOCK_MIN_X = 1940;
export const KING_KIP_LOCK_MAX_X = 4660;
export const KING_KIP_ARENA_FLOOR_Y = 880;
export const KING_KIP_ARENA_CENTER_X = 3300;
export const KING_KIP_TRIGGER_MIN_X = 1960;
export const KING_KIP_TRIGGER_MAX_X = 4640;

const KING_KIP_MAX_HP = 240;
const PHASE_2_THRESHOLD = 156; // Phase 1: 240..157, Phase 2: 156..73
const PHASE_3_THRESHOLD = 72;  // Phase 3: 72..0

const ECHO_GLIDER_MAX_HP = 6;
const EMBER_STALKER_MAX_HP = 8;

interface InternalMinion extends SyncedBossMinion {
  aiTimerMs: number;
  attackCooldownMs: number;
  hitInvulnMs: number;
  homeY: number;
  diveTargetX: number;
  diveTargetY: number;
  diveStartX: number;
  diveStartY: number;
  attackDealtThisSwing: boolean;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export class KingKipBossAI {
  public x = KING_KIP_ARENA_CENTER_X;
  public y = KING_KIP_ARENA_FLOOR_Y;
  public vx = 0;
  public vy = 0;
  public facing: -1 | 1 = -1;
  public hp = KING_KIP_MAX_HP;
  public readonly maxHp = KING_KIP_MAX_HP;
  public phase: 1 | 2 | 3 = 1;
  public state: BossStateName = "dormant";
  public attackKind: BossAttackKind = "none";
  public stateTimerMs = 0;
  public targetLandingX: number | undefined;
  public targetLandingY: number | undefined;
  public shockwaveX: number | undefined;
  public shockwaveRadius: number | undefined;
  public overloadRadius: number | undefined;
  public thunderStrikes: SyncedThunderStrike[] = [];
  public summonPortals: SyncedBossPortal[] = [];
  public minions: InternalMinion[] = [];
  public projectiles: SyncedBossProjectile[] = [];
  public hitSeq = 0;
  public attackSeq = 0;

  private targetSessionId: string | null = null;
  private hitInvulnMs = 0;
  private staggerHits = 0;
  private staggerImmunityMs = 0;
  private attackCooldownMs = 0;
  private summonCooldownMs = 6000; // Initial grace once Phase 2 starts
  private lastAttackKind: BossAttackKind = "none";
  private comboStep = 0; // 0 = none, 1 = charge, 2 = melee, 3 = overload
  private leapStartX = KING_KIP_ARENA_CENTER_X;
  private leapStartY = KING_KIP_ARENA_FLOOR_Y;
  private leapDurationMs = 700;
  private attackDurationMs = 500;
  private projSeq = 0;
  private minionSeq = 0;
  private portalSeq = 0;
  private thunderSeq = 0;
  private readonly projectileLifeMs = new Map<string, number>();
  private readonly hitThisAttack = new Set<string>();
  private pendingDefeatEvent = false;
  private pendingMinionSpawns: Array<{ kind: "echo_glider" | "ember_stalker"; x: number; y: number }> = [];

  constructor(alreadyDefeated: boolean) {
    if (alreadyDefeated) {
      this.hp = 0;
      this.state = "defeated";
      this.phase = 3;
    }
  }

  public getBossId(): string {
    return KING_KIP_BOSS_ID;
  }

  public isDefeated(): boolean {
    return this.state === "defeated";
  }

  public isEncounterLocked(): boolean {
    return this.state !== "dormant" && this.state !== "defeated";
  }

  public getArenaLockBounds(): { minX: number; maxX: number } {
    return { minX: KING_KIP_LOCK_MIN_X, maxX: KING_KIP_LOCK_MAX_X };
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

  /**
   * Fair, smaller collision body (~96x146px) inside King Kip's grand visual silhouette (~205px tall).
   */
  public getHitbox(): { left: number; top: number; width: number; height: number } {
    const isLow = this.state === "charge_attack" || this.state === "spin_attack";
    const w = isLow ? 105 : 96;
    const h = isLow ? 128 : 146;
    return {
      left: this.x - w * 0.5,
      top: this.y - h,
      width: w,
      height: h,
    };
  }

  public getMinionHitbox(m: SyncedBossMinion): { left: number; top: number; width: number; height: number } {
    if (m.kind === "echo_glider") {
      return { left: m.x - 36, top: m.y - 34, width: 72, height: 64 };
    }
    return { left: m.x - 34, top: m.y - 62, width: 68, height: 62 };
  }

  public resetForRetry(): void {
    if (this.state === "defeated") return;
    this.x = KING_KIP_ARENA_CENTER_X;
    this.y = KING_KIP_ARENA_FLOOR_Y;
    this.vx = 0;
    this.vy = 0;
    this.facing = -1;
    this.hp = KING_KIP_MAX_HP;
    this.phase = 1;
    this.state = "dormant";
    this.attackKind = "none";
    this.stateTimerMs = 0;
    this.targetLandingX = undefined;
    this.targetLandingY = undefined;
    this.shockwaveX = undefined;
    this.shockwaveRadius = undefined;
    this.overloadRadius = undefined;
    this.thunderStrikes = [];
    this.summonPortals = [];
    this.minions = [];
    this.projectiles = [];
    this.projectileLifeMs.clear();
    this.hitThisAttack.clear();
    this.pendingMinionSpawns = [];
    this.targetSessionId = null;
    this.hitInvulnMs = 0;
    this.staggerHits = 0;
    this.staggerImmunityMs = 0;
    this.attackCooldownMs = 0;
    this.summonCooldownMs = 6000;
    this.comboStep = 0;
  }

  public consumeDefeatEvent(): boolean {
    if (!this.pendingDefeatEvent) return false;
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
    this.hitInvulnMs = 170;
    this.hp = Math.max(0, this.hp - damage);

    if (this.hp <= 0) {
      this.hp = 0;
      this.state = "defeated";
      this.attackKind = "none";
      this.vx = 0;
      this.vy = 0;
      this.y = KING_KIP_ARENA_FLOOR_Y;
      this.clearAllCombatHazards();
      this.minions = [];
      this.pendingDefeatEvent = true;
      return { accepted: true, defeatedNow: true, staggeredNow: false };
    }

    if (this.phase === 1 && this.hp <= PHASE_2_THRESHOLD) {
      this.enterPhaseTransition(2, 1600);
      return { accepted: true, defeatedNow: false, staggeredNow: false };
    }
    if (this.phase === 2 && this.hp <= PHASE_3_THRESHOLD) {
      this.enterPhaseTransition(3, 1500);
      return { accepted: true, defeatedNow: false, staggeredNow: false };
    }

    let staggeredNow = false;
    if (
      (this.state === "recovery" || this.state === "idle") &&
      this.staggerImmunityMs <= 0
    ) {
      this.staggerHits += 1;
      if (this.staggerHits >= 4) {
        this.staggerHits = 0;
        this.staggerImmunityMs = 6200;
        this.state = "staggered";
        this.attackKind = "none";
        this.comboStep = 0;
        this.stateTimerMs = 1050;
        this.vx = attackerX <= this.x ? 55 : -55;
        staggeredNow = true;
      }
    }

    return { accepted: true, defeatedNow: false, staggeredNow };
  }

  public applyMinionAttackHit(
    minionId: string,
    attackerX: number,
    damage: number
  ): { accepted: boolean; killed: boolean; x: number; y: number } {
    const m = this.minions.find((item) => item.id === minionId);
    if (!m || m.state === "defeated" || m.hitInvulnMs > 0) {
      return { accepted: false, killed: false, x: 0, y: 0 };
    }
    m.hitInvulnMs = 150;
    m.hitSeq += 1;
    m.hp = Math.max(0, m.hp - damage);
    m.vx = attackerX <= m.x ? 160 : -160;
    if (m.hp <= 0) {
      m.state = "defeated";
      m.aiTimerMs = 550;
      m.vx = 0;
      m.vy = 0;
      return { accepted: true, killed: true, x: m.x, y: m.y };
    }
    return { accepted: true, killed: false, x: m.x, y: m.y };
  }

  private clearAllCombatHazards(): void {
    this.projectiles = [];
    this.projectileLifeMs.clear();
    this.thunderStrikes = [];
    this.summonPortals = [];
    this.pendingMinionSpawns = [];
    this.targetLandingX = undefined;
    this.targetLandingY = undefined;
    this.shockwaveX = undefined;
    this.shockwaveRadius = undefined;
    this.overloadRadius = undefined;
    this.hitThisAttack.clear();
  }

  private enterPhaseTransition(nextPhase: 2 | 3, durationMs: number): void {
    this.phase = nextPhase;
    this.state = "phase_transition";
    this.attackKind = "none";
    this.comboStep = 0;
    this.stateTimerMs = durationMs;
    this.vx = 0;
    this.vy = 0;
    this.y = KING_KIP_ARENA_FLOOR_Y;
    this.x = clamp(this.x, KING_KIP_ARENA_MIN_X, KING_KIP_ARENA_MAX_X);
    this.clearAllCombatHazards();
    this.staggerHits = 0;
    this.summonCooldownMs = nextPhase === 2 ? 2400 : 1800; // Summon soon after entering P2/P3
    this.attackSeq += 1;
  }

  public step(deltaMs: number, players: BossPlayerTarget[]): BossHitEvent[] {
    const dt = Math.min(0.05, Math.max(0.001, deltaMs / 1000));
    const hits: BossHitEvent[] = [];

    if (this.hitInvulnMs > 0) this.hitInvulnMs = Math.max(0, this.hitInvulnMs - deltaMs);
    if (this.staggerImmunityMs > 0) this.staggerImmunityMs = Math.max(0, this.staggerImmunityMs - deltaMs);
    if (this.attackCooldownMs > 0) this.attackCooldownMs = Math.max(0, this.attackCooldownMs - deltaMs);
    if (this.phase >= 2 && this.summonCooldownMs > 0) {
      this.summonCooldownMs = Math.max(0, this.summonCooldownMs - deltaMs);
    }

    const activePlayers = players.filter((p) => p.connected);

    if (this.state === "defeated") {
      this.vx = 0;
      this.vy = 0;
      this.clearAllCombatHazards();
      this.minions = [];
      return hits;
    }

    if (this.state === "dormant") {
      this.clearAllCombatHazards();
      this.minions = [];
      // Encounter begins ONLY when ALL connected players enter the central arena
      if (
        activePlayers.length > 0 &&
        activePlayers.every(
          (p) =>
            p.x >= KING_KIP_TRIGGER_MIN_X &&
            p.x <= KING_KIP_TRIGGER_MAX_X &&
            p.y <= KING_KIP_ARENA_FLOOR_Y + 45
        )
      ) {
        this.state = "entrance";
        this.stateTimerMs = 2200;
        this.attackSeq += 1;
        this.facing = -1;
      }
      return hits;
    }

    this.stepProjectiles(dt, activePlayers, hits);
    this.stepMinions(deltaMs, dt, activePlayers, hits);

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
        this.vx *= 0.88;
        this.x = clamp(this.x + this.vx * dt, KING_KIP_ARENA_MIN_X, KING_KIP_ARENA_MAX_X);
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
          const dist = Math.abs(target.x - this.x);
          // Regal stalk toward target if far while waiting for decision
          if (dist > 340) {
            this.vx = this.facing * (this.phase === 3 ? 185 : 145);
            this.x = clamp(this.x + this.vx * dt, KING_KIP_ARENA_MIN_X, KING_KIP_ARENA_MAX_X);
          } else {
            this.vx = 0;
          }
        }
        if (this.stateTimerMs <= 0 && this.attackCooldownMs <= 0 && target) {
          this.vx = 0;
          this.chooseNextAttack(target, activePlayers);
        }
        break;
      }

      case "attack_windup": {
        this.vx = 0;
        // Update thunder telegraph timers smoothly
        for (const ts of this.thunderStrikes) {
          ts.timerMs = this.stateTimerMs;
        }
        if (this.stateTimerMs <= 0) {
          this.beginCommittedAttack(activePlayers);
        }
        break;
      }

      case "melee_attack": {
        // Royal Sceptre Strike — active forward arc during middle of animation
        const elapsed = this.attackDurationMs - this.stateTimerMs;
        if (elapsed >= 70 && elapsed <= 330) {
          const reachX = this.facing > 0 ? this.x - 10 : this.x - 175;
          this.checkBoxHit(
            activePlayers,
            { left: reachX, top: this.y - 170, width: 185, height: 170 },
            2,
            "king_kip_sceptre_strike",
            hits
          );
        }
        if (this.stateTimerMs <= 0) {
          this.finishAttackOrContinueCombo(activePlayers, 540);
        }
        break;
      }

      case "charge_attack": {
        // Frenzied Charge — high-speed dash across the arena
        this.x += this.vx * dt;
        const hitEdge = this.x <= KING_KIP_ARENA_MIN_X || this.x >= KING_KIP_ARENA_MAX_X;
        this.x = clamp(this.x, KING_KIP_ARENA_MIN_X, KING_KIP_ARENA_MAX_X);
        this.checkBoxHit(
          activePlayers,
          { left: this.x - 75, top: this.y - 135, width: 150, height: 135 },
          2,
          "king_kip_frenzied_charge",
          hits
        );
        if (this.stateTimerMs <= 0 || hitEdge) {
          this.vx = 0;
          this.finishAttackOrContinueCombo(activePlayers, 620);
        }
        break;
      }

      case "thunder_attack": {
        // Thunder Summon — 3 vertical lightning columns active
        for (const ts of this.thunderStrikes) {
          ts.phase = "strike";
          ts.timerMs = this.stateTimerMs;
          this.checkBoxHit(
            activePlayers,
            { left: ts.x - 52, top: ts.y - 460, width: 104, height: 468 },
            2,
            "king_kip_thunder_summon",
            hits,
            `thunder_${ts.id}`
          );
        }
        if (this.stateTimerMs <= 0) {
          this.thunderStrikes = [];
          this.enterRecovery(600);
        }
        break;
      }

      case "spin_attack": {
        // Sunfire Spin — sweeps toward nearest player
        const target = this.getTarget(activePlayers);
        if (target) {
          const desiredDir = target.x >= this.x ? 1 : -1;
          const speed = this.phase === 3 ? 430 : 365;
          this.vx += (desiredDir * speed - this.vx) * Math.min(1, dt * 4.5);
          this.facing = this.vx >= 0 ? 1 : -1;
        }
        this.x = clamp(this.x + this.vx * dt, KING_KIP_ARENA_MIN_X, KING_KIP_ARENA_MAX_X);
        this.checkBoxHit(
          activePlayers,
          { left: this.x - 108, top: this.y - 138, width: 216, height: 138 },
          2,
          "king_kip_sunfire_spin",
          hits
        );
        if (this.stateTimerMs <= 0) {
          this.vx = 0;
          this.enterRecovery(680);
        }
        break;
      }

      case "leap_attack": {
        // Royal Cataclysm — parabolic jump to targetLandingX, then shockwave slam
        const t = 1 - this.stateTimerMs / Math.max(1, this.leapDurationMs);
        const clampedT = clamp(t, 0, 1);
        const destX = this.targetLandingX ?? this.x;
        const destY = this.targetLandingY ?? KING_KIP_ARENA_FLOOR_Y;
        this.x = this.leapStartX + (destX - this.leapStartX) * clampedT;
        const linearY = this.leapStartY + (destY - this.leapStartY) * clampedT;
        const arcHeight = Math.sin(clampedT * Math.PI) * 320;
        this.y = linearY - arcHeight;

        if (this.stateTimerMs <= 0) {
          this.x = clamp(destX, KING_KIP_ARENA_MIN_X, KING_KIP_ARENA_MAX_X);
          this.y = KING_KIP_ARENA_FLOOR_Y;
          this.state = "slam";
          this.attackDurationMs = 620;
          this.stateTimerMs = 620;
          this.shockwaveX = this.x;
          this.shockwaveRadius = 35;
          this.hitThisAttack.clear();
          this.attackSeq += 1;
        }
        break;
      }

      case "slam": {
        // Expanding Royal Cataclysm shockwave along the floor (jumpable!)
        const progress = 1 - this.stateTimerMs / Math.max(1, this.attackDurationMs);
        const maxRadius = this.phase === 3 ? 390 : 340;
        this.shockwaveRadius = 35 + progress * (maxRadius - 35);
        this.shockwaveX = this.x;

        for (const p of activePlayers) {
          const hitKey = `slam_${p.sessionId}`;
          if (this.hitThisAttack.has(hitKey)) continue;
          const dx = Math.abs(p.x - this.x);
          const nearFloor = Math.abs(p.y - KING_KIP_ARENA_FLOOR_Y) <= 56;
          // Either direct slam body hit OR expanding wave front hit
          const directHit = progress < 0.28 && dx <= 110 && Math.abs(p.y - this.y) <= 130;
          const waveHit = nearFloor && Math.abs(dx - this.shockwaveRadius) <= 44;
          if (directHit || waveHit) {
            this.hitThisAttack.add(hitKey);
            hits.push({
              sessionId: p.sessionId,
              halfHeartsCost: 2,
              source: "king_kip_royal_cataclysm",
              knockbackDir: p.x >= this.x ? 1 : -1,
            });
          }
        }

        if (this.stateTimerMs <= 0) {
          this.shockwaveRadius = undefined;
          this.shockwaveX = undefined;
          this.targetLandingX = undefined;
          this.targetLandingY = undefined;
          this.enterRecovery(680);
        }
        break;
      }

      case "overload_attack": {
        // Echo Overload Burst — expanding circular energy ring
        const progress = 1 - this.stateTimerMs / Math.max(1, this.attackDurationMs);
        const maxR = this.phase === 3 ? 380 : 340;
        this.overloadRadius = 30 + progress * (maxR - 30);
        const centerY = this.y - 88;

        for (const p of activePlayers) {
          const hitKey = `overload_${p.sessionId}`;
          if (this.hitThisAttack.has(hitKey)) continue;
          const dist = Math.hypot(p.x - this.x, (p.y - 38) - centerY);
          if (Math.abs(dist - this.overloadRadius) <= 46 || (progress < 0.25 && dist <= 120)) {
            this.hitThisAttack.add(hitKey);
            hits.push({
              sessionId: p.sessionId,
              halfHeartsCost: 2,
              source: "king_kip_echo_overload",
              knockbackDir: p.x >= this.x ? 1 : -1,
            });
          }
        }

        if (this.stateTimerMs <= 0) {
          this.overloadRadius = undefined;
          this.finishAttackOrContinueCombo(activePlayers, 740);
        }
        break;
      }

      case "summon_windup": {
        this.vx = 0;
        for (const portal of this.summonPortals) {
          portal.timerMs = this.stateTimerMs;
        }
        if (this.stateTimerMs <= 0) {
          this.state = "summoning";
          this.stateTimerMs = 650;
          for (const portal of this.summonPortals) {
            portal.phase = "open";
            portal.timerMs = 650;
          }
          // Materialize minions from portals while respecting strict phase caps
          for (const sp of this.pendingMinionSpawns) {
            this.spawnMinionIfUnderCap(sp.kind, sp.x, sp.y);
          }
          this.pendingMinionSpawns = [];
          this.attackSeq += 1;
        }
        break;
      }

      case "summoning": {
        for (const portal of this.summonPortals) {
          portal.timerMs = this.stateTimerMs;
        }
        if (this.stateTimerMs <= 0) {
          this.summonPortals = [];
          this.summonCooldownMs = this.phase === 3 ? 18000 : 22000;
          this.enterRecovery(520);
        }
        break;
      }

      case "recovery": {
        this.vx = 0;
        if (this.stateTimerMs <= 0) {
          this.state = "idle";
          this.attackKind = "none";
          this.stateTimerMs = this.getDecisionIntervalMs();
        }
        break;
      }

      default:
        this.state = "idle";
        this.stateTimerMs = 400;
        break;
    }

    return hits;
  }

  private getMinionCaps(): { maxGliders: number; maxStalkers: number; maxTotal: number } {
    if (this.phase === 1) return { maxGliders: 0, maxStalkers: 0, maxTotal: 0 };
    if (this.phase === 2) return { maxGliders: 2, maxStalkers: 1, maxTotal: 3 };
    return { maxGliders: 2, maxStalkers: 2, maxTotal: 4 };
  }

  private getLivingMinionCounts(): { gliders: number; stalkers: number; total: number } {
    let gliders = 0;
    let stalkers = 0;
    for (const m of this.minions) {
      if (m.state === "defeated") continue;
      if (m.kind === "echo_glider") gliders += 1;
      else stalkers += 1;
    }
    return { gliders, stalkers, total: gliders + stalkers };
  }

  private canSummonMinions(): boolean {
    if (this.phase < 2 || this.summonCooldownMs > 0) return false;
    const caps = this.getMinionCaps();
    const counts = this.getLivingMinionCounts();
    return counts.total < caps.maxTotal;
  }

  private spawnMinionIfUnderCap(kind: "echo_glider" | "ember_stalker", x: number, y: number): void {
    const caps = this.getMinionCaps();
    const counts = this.getLivingMinionCounts();
    if (counts.total >= caps.maxTotal) return;
    if (kind === "echo_glider" && counts.gliders >= caps.maxGliders) return;
    if (kind === "ember_stalker" && counts.stalkers >= caps.maxStalkers) return;

    this.minionSeq += 1;
    const clampedX = clamp(x, KING_KIP_ARENA_MIN_X + 60, KING_KIP_ARENA_MAX_X - 60);
    const spawnY = kind === "echo_glider" ? clamp(y, 540, 680) : KING_KIP_ARENA_FLOOR_Y;
    this.minions.push({
      id: `kk_minion_${this.minionSeq}`,
      kind,
      x: clampedX,
      y: spawnY,
      vx: 0,
      vy: 0,
      facing: this.facing,
      hp: kind === "echo_glider" ? ECHO_GLIDER_MAX_HP : EMBER_STALKER_MAX_HP,
      maxHp: kind === "echo_glider" ? ECHO_GLIDER_MAX_HP : EMBER_STALKER_MAX_HP,
      state: "idle",
      hitSeq: 0,
      aiTimerMs: 650,
      attackCooldownMs: 1400,
      hitInvulnMs: 250,
      homeY: spawnY,
      diveTargetX: clampedX,
      diveTargetY: KING_KIP_ARENA_FLOOR_Y - 30,
      diveStartX: clampedX,
      diveStartY: spawnY,
      attackDealtThisSwing: false,
    });
  }

  private stepMinions(
    deltaMs: number,
    dt: number,
    players: BossPlayerTarget[],
    hits: BossHitEvent[]
  ): void {
    const alive: InternalMinion[] = [];
    for (const m of this.minions) {
      if (m.hitInvulnMs > 0) m.hitInvulnMs = Math.max(0, m.hitInvulnMs - deltaMs);
      if (m.attackCooldownMs > 0) m.attackCooldownMs = Math.max(0, m.attackCooldownMs - deltaMs);
      m.aiTimerMs = Math.max(0, m.aiTimerMs - deltaMs);

      if (m.state === "defeated") {
        if (m.aiTimerMs > 0) alive.push(m);
        continue;
      }

      const target = this.findNearestPlayer(m.x, m.y, players);
      if (m.kind === "echo_glider") {
        this.stepEchoGlider(m, dt, target, players, hits);
      } else {
        this.stepEmberStalker(m, dt, target, players, hits);
      }
      alive.push(m);
    }
    this.minions = alive;
  }

  private stepEchoGlider(
    m: InternalMinion,
    dt: number,
    target: BossPlayerTarget | null,
    players: BossPlayerTarget[],
    hits: BossHitEvent[]
  ): void {
    if (!target) {
      m.vx *= 0.9;
      m.vy *= 0.9;
      return;
    }

    if (m.state === "idle" || m.state === "move") {
      m.state = "move";
      const desiredX = target.x + (m.x < target.x ? -180 : 180);
      const dx = desiredX - m.x;
      const desiredY = Math.min(670, Math.max(530, target.y - 220));
      const dy = desiredY - m.y;
      m.vx += (clamp(dx * 1.4, -190, 190) - m.vx) * Math.min(1, dt * 3.5);
      m.vy += (clamp(dy * 1.8, -140, 140) - m.vy) * Math.min(1, dt * 3.5);
      m.x = clamp(m.x + m.vx * dt, KING_KIP_ARENA_MIN_X + 40, KING_KIP_ARENA_MAX_X - 40);
      m.y = clamp(m.y + m.vy * dt, 480, 740);
      m.facing = target.x >= m.x ? 1 : -1;

      if (m.attackCooldownMs <= 0 && Math.abs(target.x - m.x) < 520) {
        m.attackDealtThisSwing = false;
        const doSpit = Math.abs(target.x - m.x) > 260 || (this.projSeq % 2 === 0);
        if (doSpit) {
          m.state = "spit_windup";
          m.aiTimerMs = 480;
          m.vx = 0;
          m.vy = 0;
        } else {
          m.state = "dive_windup";
          m.aiTimerMs = 520;
          m.diveStartX = m.x;
          m.diveStartY = m.y;
          m.diveTargetX = clamp(target.x, KING_KIP_ARENA_MIN_X + 60, KING_KIP_ARENA_MAX_X - 60);
          m.diveTargetY = Math.min(KING_KIP_ARENA_FLOOR_Y - 38, target.y - 20);
          m.vx = 0;
          m.vy = -40;
        }
      }
    } else if (m.state === "spit_windup") {
      m.facing = target.x >= m.x ? 1 : -1;
      if (m.aiTimerMs <= 0) {
        m.state = "spit_attack";
        m.aiTimerMs = 420;
        // Fire Echo Spit projectile
        const ang = Math.atan2((target.y - 36) - m.y, target.x - m.x);
        const spd = 340;
        this.projSeq += 1;
        const pid = `eg_spit_${this.projSeq}`;
        this.projectiles.push({
          id: pid,
          x: m.x + m.facing * 32,
          y: m.y + 4,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          radius: 16,
          kind: "echo_spit",
        });
        this.projectileLifeMs.set(pid, 3200);
      }
    } else if (m.state === "spit_attack") {
      if (m.aiTimerMs <= 0) {
        m.state = "move";
        m.attackCooldownMs = 2600;
      }
    } else if (m.state === "dive_windup") {
      m.facing = m.diveTargetX >= m.x ? 1 : -1;
      m.y = clamp(m.y + m.vy * dt, 470, 720);
      if (m.aiTimerMs <= 0) {
        m.state = "dive_attack";
        m.aiTimerMs = 580;
        const dx = m.diveTargetX - m.x;
        const dy = m.diveTargetY - m.y;
        const len = Math.max(1, Math.hypot(dx, dy));
        m.vx = (dx / len) * 460;
        m.vy = (dy / len) * 460;
      }
    } else if (m.state === "dive_attack") {
      m.x = clamp(m.x + m.vx * dt, KING_KIP_ARENA_MIN_X + 30, KING_KIP_ARENA_MAX_X - 30);
      m.y = clamp(m.y + m.vy * dt, 470, KING_KIP_ARENA_FLOOR_Y - 26);
      if (!m.attackDealtThisSwing) {
        for (const p of players) {
          if (Math.hypot(p.x - m.x, (p.y - 36) - m.y) <= 46) {
            m.attackDealtThisSwing = true;
            hits.push({
              sessionId: p.sessionId,
              halfHeartsCost: 1,
              source: "echo_glider_dive",
              knockbackDir: p.x >= m.x ? 1 : -1,
            });
            break;
          }
        }
      }
      if (m.aiTimerMs <= 0 || m.y >= KING_KIP_ARENA_FLOOR_Y - 30) {
        m.state = "move";
        m.vy = -120;
        m.attackCooldownMs = 2400;
      }
    }
  }

  private stepEmberStalker(
    m: InternalMinion,
    dt: number,
    target: BossPlayerTarget | null,
    players: BossPlayerTarget[],
    hits: BossHitEvent[]
  ): void {
    m.y = KING_KIP_ARENA_FLOOR_Y;
    if (!target) {
      m.vx *= 0.85;
      return;
    }

    if (m.state === "idle" || m.state === "move") {
      const dx = target.x - m.x;
      m.facing = dx >= 0 ? 1 : -1;
      if (Math.abs(dx) > 105) {
        m.state = "move";
        m.vx = m.facing * 230;
        m.x = clamp(m.x + m.vx * dt, KING_KIP_ARENA_MIN_X + 30, KING_KIP_ARENA_MAX_X - 30);
      } else {
        m.vx = 0;
        m.state = "idle";
      }

      if (m.attackCooldownMs <= 0 && Math.abs(dx) <= 155 && Math.abs(target.y - m.y) <= 120) {
        m.state = "melee_windup";
        m.aiTimerMs = 360;
        m.vx = 0;
        m.attackDealtThisSwing = false;
      }
    } else if (m.state === "melee_windup") {
      if (m.aiTimerMs <= 0) {
        m.state = "melee_attack";
        m.aiTimerMs = 420;
        m.vx = m.facing * 240;
      }
    } else if (m.state === "melee_attack") {
      m.x = clamp(m.x + m.vx * dt, KING_KIP_ARENA_MIN_X + 30, KING_KIP_ARENA_MAX_X - 30);
      m.vx *= 0.9;
      if (!m.attackDealtThisSwing) {
        const reachX = m.facing > 0 ? m.x - 10 : m.x - 90;
        for (const p of players) {
          if (
            p.x >= reachX &&
            p.x <= reachX + 100 &&
            Math.abs(p.y - m.y) <= 74
          ) {
            m.attackDealtThisSwing = true;
            hits.push({
              sessionId: p.sessionId,
              halfHeartsCost: 1,
              source: "ember_stalker_club",
              knockbackDir: m.facing,
            });
            break;
          }
        }
      }
      if (m.aiTimerMs <= 0) {
        m.vx = 0;
        m.state = "move";
        m.attackCooldownMs = 1750;
      }
    }
  }

  private stepProjectiles(
    dt: number,
    players: BossPlayerTarget[],
    hits: BossHitEvent[]
  ): void {
    const remaining: SyncedBossProjectile[] = [];
    for (const proj of this.projectiles) {
      proj.x += proj.vx * dt;
      proj.y += proj.vy * dt;
      const life = (this.projectileLifeMs.get(proj.id) ?? 0) - dt * 1000;
      if (
        life <= 0 ||
        proj.x < KING_KIP_LOCK_MIN_X - 40 ||
        proj.x > KING_KIP_LOCK_MAX_X + 40 ||
        proj.y < 140 ||
        proj.y > KING_KIP_ARENA_FLOOR_Y + 30
      ) {
        this.projectileLifeMs.delete(proj.id);
        continue;
      }
      this.projectileLifeMs.set(proj.id, life);

      let hitPlayer = false;
      for (const p of players) {
        if (Math.hypot(p.x - proj.x, (p.y - 34) - proj.y) <= proj.radius + 22) {
          hits.push({
            sessionId: p.sessionId,
            halfHeartsCost: 1,
            source: "echo_glider_spit",
            knockbackDir: proj.vx >= 0 ? 1 : -1,
          });
          hitPlayer = true;
          break;
        }
      }
      if (!hitPlayer) {
        remaining.push(proj);
      } else {
        this.projectileLifeMs.delete(proj.id);
      }
    }
    this.projectiles = remaining;
  }

  private pickTarget(players: BossPlayerTarget[]): BossPlayerTarget | null {
    if (players.length === 0) return null;
    if (players.length === 1) {
      this.targetSessionId = players[0].sessionId;
      return players[0];
    }
    const sorted = [...players].sort(
      (a, b) => Math.hypot(a.x - this.x, a.y - this.y) - Math.hypot(b.x - this.x, b.y - this.y)
    );
    const pick = this.attackSeq % 3 === 2 ? sorted[1] : sorted[0];
    this.targetSessionId = pick.sessionId;
    return pick;
  }

  private getTarget(players: BossPlayerTarget[]): BossPlayerTarget | null {
    if (players.length === 0) return null;
    return players.find((p) => p.sessionId === this.targetSessionId) ?? players[0];
  }

  private findNearestPlayer(x: number, y: number, players: BossPlayerTarget[]): BossPlayerTarget | null {
    if (players.length === 0) return null;
    let best = players[0];
    let bestD = Math.hypot(best.x - x, best.y - y);
    for (let i = 1; i < players.length; i++) {
      const d = Math.hypot(players[i].x - x, players[i].y - y);
      if (d < bestD) {
        best = players[i];
        bestD = d;
      }
    }
    return best;
  }

  private getDecisionIntervalMs(): number {
    if (this.phase === 3) return 440;
    if (this.phase === 2) return 580;
    return 720;
  }

  private chooseNextAttack(target: BossPlayerTarget, players: BossPlayerTarget[]): void {
    const dx = Math.abs(target.x - this.x);
    const targetElevated = target.y < KING_KIP_ARENA_FLOOR_Y - 80;
    this.facing = target.x >= this.x ? 1 : -1;
    this.hitThisAttack.clear();
    this.comboStep = 0;

    // Priority 1: Summon Corrupted Sprouts in Phase 2+ when cooldown is ready and under cap
    if (this.canSummonMinions()) {
      this.startSummonSequence();
      return;
    }

    // Build candidate pool based on phase & distance
    const pool: BossAttackKind[] = [];
    if (dx <= 230 && !targetElevated) {
      pool.push("royal_sceptre_strike", "royal_sceptre_strike");
      if (this.phase >= 2) pool.push("echo_overload_burst", "sunfire_spin");
      else pool.push("royal_cataclysm");
    } else if (targetElevated) {
      pool.push("thunder_summon", "thunder_summon", "royal_cataclysm");
      if (this.phase >= 2) pool.push("echo_overload_burst");
    } else if (dx <= 620) {
      pool.push("frenzied_charge", "royal_cataclysm", "thunder_summon");
      if (this.phase >= 2) pool.push("sunfire_spin", "echo_overload_burst");
      if (this.phase === 3) pool.push("sovereigns_wrath", "sovereigns_wrath");
    } else {
      pool.push("frenzied_charge", "royal_cataclysm", "thunder_summon");
      if (this.phase >= 2) pool.push("sunfire_spin");
      if (this.phase === 3) pool.push("sovereigns_wrath");
    }

    // Avoid repeating the exact same attack twice in a row
    const filtered = pool.filter((k) => k !== this.lastAttackKind);
    const choices = filtered.length > 0 ? filtered : pool;
    const chosen = choices[this.attackSeq % choices.length];
    this.lastAttackKind = chosen;
    this.attackSeq += 1;

    if (chosen === "sovereigns_wrath") {
      this.comboStep = 1;
      this.startAttackWindup("frenzied_charge", players);
      return;
    }

    this.startAttackWindup(chosen, players);
  }

  private startSummonSequence(): void {
    const caps = this.getMinionCaps();
    const counts = this.getLivingMinionCounts();
    const spawns: Array<{ kind: "echo_glider" | "ember_stalker"; x: number; y: number }> = [];

    // Decide 1-2 spawns respecting strict caps
    let glidersToAdd = 0;
    let stalkersToAdd = 0;
    const roomTotal = caps.maxTotal - counts.total;

    if (counts.gliders < caps.maxGliders && glidersToAdd + stalkersToAdd < Math.min(2, roomTotal)) {
      glidersToAdd += 1;
    }
    if (counts.stalkers < caps.maxStalkers && glidersToAdd + stalkersToAdd < Math.min(2, roomTotal)) {
      stalkersToAdd += 1;
    }
    if (glidersToAdd + stalkersToAdd === 0 && counts.gliders < caps.maxGliders && roomTotal > 0) {
      glidersToAdd += 1;
    }

    const offsets = [-340, 340];
    let idx = 0;
    for (let i = 0; i < glidersToAdd; i++) {
      const px = clamp(this.x + offsets[idx % offsets.length], KING_KIP_ARENA_MIN_X + 120, KING_KIP_ARENA_MAX_X - 120);
      spawns.push({ kind: "echo_glider", x: px, y: 615 });
      idx += 1;
    }
    for (let i = 0; i < stalkersToAdd; i++) {
      const px = clamp(this.x + offsets[idx % offsets.length], KING_KIP_ARENA_MIN_X + 120, KING_KIP_ARENA_MAX_X - 120);
      spawns.push({ kind: "ember_stalker", x: px, y: KING_KIP_ARENA_FLOOR_Y });
      idx += 1;
    }

    if (spawns.length === 0) {
      this.summonCooldownMs = 8000;
      this.state = "idle";
      this.stateTimerMs = 300;
      return;
    }

    this.pendingMinionSpawns = spawns;
    this.summonPortals = spawns.map((sp) => {
      this.portalSeq += 1;
      return {
        id: `kk_portal_${this.portalSeq}`,
        x: sp.x,
        y: sp.kind === "echo_glider" ? sp.y : KING_KIP_ARENA_FLOOR_Y - 58,
        kind: sp.kind,
        phase: "forming",
        timerMs: 680,
      };
    });
    this.attackKind = "summon_corrupted_sprouts";
    this.lastAttackKind = "summon_corrupted_sprouts";
    this.state = "summon_windup";
    this.stateTimerMs = 680;
    this.attackSeq += 1;
  }

  private startAttackWindup(kind: BossAttackKind, players: BossPlayerTarget[]): void {
    this.attackKind = kind;
    this.state = "attack_windup";
    this.hitThisAttack.clear();
    const target = this.getTarget(players);
    if (target) {
      this.facing = target.x >= this.x ? 1 : -1;
    }

    const speedFactor = this.phase === 3 ? 0.86 : this.phase === 2 ? 0.93 : 1.0;

    if (kind === "royal_sceptre_strike") {
      this.stateTimerMs = Math.round(420 * speedFactor);
    } else if (kind === "frenzied_charge") {
      this.stateTimerMs = Math.round(480 * speedFactor);
    } else if (kind === "thunder_summon") {
      this.stateTimerMs = Math.round(700 * speedFactor);
      // Place 3 telegraphed lightning marks: target player(s) + flanking strike
      const markXs: number[] = [];
      for (const p of players) {
        markXs.push(clamp(p.x, KING_KIP_ARENA_MIN_X + 70, KING_KIP_ARENA_MAX_X - 70));
      }
      if (markXs.length < 2 && target) {
        markXs.push(clamp(target.x + 210 * this.facing, KING_KIP_ARENA_MIN_X + 70, KING_KIP_ARENA_MAX_X - 70));
      }
      if (markXs.length < 3 && target) {
        markXs.push(clamp(target.x - 210 * this.facing, KING_KIP_ARENA_MIN_X + 70, KING_KIP_ARENA_MAX_X - 70));
      }
      this.thunderStrikes = markXs.slice(0, 3).map((mx) => {
        this.thunderSeq += 1;
        return {
          id: `ts_${this.thunderSeq}`,
          x: mx,
          y: KING_KIP_ARENA_FLOOR_Y,
          phase: "telegraph",
          timerMs: this.stateTimerMs,
        };
      });
    } else if (kind === "sunfire_spin") {
      this.stateTimerMs = Math.round(460 * speedFactor);
    } else if (kind === "royal_cataclysm") {
      this.stateTimerMs = Math.round(380 * speedFactor);
      const landX = target
        ? clamp(target.x, KING_KIP_ARENA_MIN_X + 100, KING_KIP_ARENA_MAX_X - 100)
        : KING_KIP_ARENA_CENTER_X;
      this.targetLandingX = landX;
      this.targetLandingY = KING_KIP_ARENA_FLOOR_Y;
    } else if (kind === "echo_overload_burst") {
      this.stateTimerMs = Math.round(740 * speedFactor);
    } else {
      this.stateTimerMs = 450;
    }
  }

  private beginCommittedAttack(players: BossPlayerTarget[]): void {
    const target = this.getTarget(players);
    this.hitThisAttack.clear();
    this.attackSeq += 1;

    switch (this.attackKind) {
      case "royal_sceptre_strike": {
        this.state = "melee_attack";
        this.attackDurationMs = 440;
        this.stateTimerMs = 440;
        break;
      }
      case "frenzied_charge": {
        if (target) this.facing = target.x >= this.x ? 1 : -1;
        this.state = "charge_attack";
        this.attackDurationMs = 860;
        this.stateTimerMs = 860;
        this.vx = this.facing * (this.phase === 3 ? 670 : this.phase === 2 ? 620 : 570);
        break;
      }
      case "thunder_summon": {
        this.state = "thunder_attack";
        this.attackDurationMs = 420;
        this.stateTimerMs = 420;
        for (const ts of this.thunderStrikes) {
          ts.phase = "strike";
          ts.timerMs = 420;
        }
        break;
      }
      case "sunfire_spin": {
        if (target) this.facing = target.x >= this.x ? 1 : -1;
        this.state = "spin_attack";
        this.attackDurationMs = 1280;
        this.stateTimerMs = 1280;
        this.vx = this.facing * 380;
        break;
      }
      case "royal_cataclysm": {
        this.state = "leap_attack";
        this.leapStartX = this.x;
        this.leapStartY = this.y;
        this.leapDurationMs = 700;
        this.stateTimerMs = 700;
        if (this.targetLandingX === undefined) {
          this.targetLandingX = target
            ? clamp(target.x, KING_KIP_ARENA_MIN_X + 100, KING_KIP_ARENA_MAX_X - 100)
            : KING_KIP_ARENA_CENTER_X;
        }
        this.targetLandingY = KING_KIP_ARENA_FLOOR_Y;
        break;
      }
      case "echo_overload_burst": {
        this.state = "overload_attack";
        this.attackDurationMs = 560;
        this.stateTimerMs = 560;
        this.overloadRadius = 30;
        break;
      }
      default: {
        this.enterRecovery(480);
        break;
      }
    }
  }

  private finishAttackOrContinueCombo(players: BossPlayerTarget[], recoveryMs: number): void {
    if (this.comboStep === 1) {
      // Sovereign's Wrath Stage 1 (Charge) -> Stage 2 (Royal Sceptre Strike)
      this.comboStep = 2;
      this.startAttackWindup("royal_sceptre_strike", players);
      return;
    }
    if (this.comboStep === 2) {
      // Sovereign's Wrath Stage 2 (Melee) -> Stage 3 (Echo Overload Burst)
      this.comboStep = 3;
      this.startAttackWindup("echo_overload_burst", players);
      return;
    }
    const wasCombo = this.comboStep === 3;
    this.comboStep = 0;
    this.enterRecovery(wasCombo ? 940 : recoveryMs);
  }

  private enterRecovery(ms: number): void {
    this.state = "recovery";
    this.stateTimerMs = this.phase === 3 ? Math.round(ms * 0.88) : ms;
    this.vx = 0;
    this.vy = 0;
    this.attackCooldownMs = this.phase === 3 ? 340 : this.phase === 2 ? 460 : 580;
  }

  private checkBoxHit(
    players: BossPlayerTarget[],
    box: { left: number; top: number; width: number; height: number },
    halfHeartsCost: number,
    source: string,
    outHits: BossHitEvent[],
    keyPrefix = source
  ): void {
    for (const p of players) {
      const hitKey = `${keyPrefix}_${p.sessionId}`;
      if (this.hitThisAttack.has(hitKey)) continue;
      if (
        p.x + 18 >= box.left &&
        p.x - 18 <= box.left + box.width &&
        p.y >= box.top &&
        p.y - 68 <= box.top + box.height
      ) {
        this.hitThisAttack.add(hitKey);
        outHits.push({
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
      id: KING_KIP_BOSS_ID,
      name: "KING KIP",
      title: "THE ECHO-CORRUPTED MONARCH",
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
      targetLandingX: this.targetLandingX !== undefined ? Math.round(this.targetLandingX) : undefined,
      targetLandingY: this.targetLandingY !== undefined ? Math.round(this.targetLandingY) : undefined,
      shockwaveX: this.shockwaveX !== undefined ? Math.round(this.shockwaveX) : undefined,
      shockwaveRadius: this.shockwaveRadius !== undefined ? Math.round(this.shockwaveRadius) : undefined,
      overloadRadius: this.overloadRadius !== undefined ? Math.round(this.overloadRadius) : undefined,
      thunderStrikes: this.thunderStrikes.map((ts) => ({
        id: ts.id,
        x: Math.round(ts.x),
        y: Math.round(ts.y),
        phase: ts.phase,
        timerMs: Math.round(ts.timerMs),
      })),
      summonPortals: this.summonPortals.map((sp) => ({
        id: sp.id,
        x: Math.round(sp.x),
        y: Math.round(sp.y),
        kind: sp.kind,
        phase: sp.phase,
        timerMs: Math.round(sp.timerMs),
      })),
      minions: this.minions.map((m) => ({
        id: m.id,
        kind: m.kind,
        x: Math.round(m.x * 10) / 10,
        y: Math.round(m.y * 10) / 10,
        vx: Math.round(m.vx * 10) / 10,
        vy: Math.round(m.vy * 10) / 10,
        facing: m.facing,
        hp: m.hp,
        maxHp: m.maxHp,
        state: m.state,
        hitSeq: m.hitSeq,
      })),
      hitSeq: this.hitSeq,
      attackSeq: this.attackSeq,
      vulnerable: this.isVulnerable(),
      projectiles: this.projectiles.map((p) => ({
        id: p.id,
        x: Math.round(p.x * 10) / 10,
        y: Math.round(p.y * 10) / 10,
        vx: Math.round(p.vx * 10) / 10,
        vy: Math.round(p.vy * 10) / 10,
        radius: p.radius,
        kind: p.kind,
      })),
    };
  }
}
