import Phaser from "phaser";
import { SoundEngine } from "../audio/SoundEngine";
import type {
  BossAttackKind,
  BossStateName,
  SyncedBossMinion,
  SyncedBossPortal,
  SyncedBossProjectile,
  SyncedBossSnapshot,
  SyncedThunderStrike,
} from "../network/GameplaySync";
import type { LocalBossHitResult, LocalBossPlayerState } from "./CorruptedKipBossView";

export const KING_KIP_ATLAS_KEY = "boss-king-kip";
export const ECHO_GLIDER_ATLAS_KEY = "minion-echo-glider";
export const EMBER_STALKER_ATLAS_KEY = "minion-ember-stalker";

const ARENA_MIN_X = 1980;
const ARENA_MAX_X = 4620;
const ARENA_LOCK_WEST_X = 1915;
const ARENA_LOCK_EAST_X = 4685;
const ARENA_FLOOR_Y = 880;
const ARENA_CENTER_X = 3300;
const ARENA_TRIGGER_MIN_X = 1960;
const ARENA_TRIGGER_MAX_X = 4640;
const KING_KIP_MAX_HP = 240;

interface MinionVisual {
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Ellipse;
  hpBg: Phaser.GameObjects.Rectangle;
  hpFill: Phaser.GameObjects.Rectangle;
  kind: "echo_glider" | "ember_stalker";
  lastHitSeq: number;
  flashMs: number;
  animTimerMs: number;
}

interface LocalMinionState extends SyncedBossMinion {
  aiTimerMs: number;
  attackCooldownMs: number;
  hitInvulnMs: number;
  diveTargetX: number;
  diveTargetY: number;
  attackDealt: boolean;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Renders and animates KING KIP — THE ECHO-CORRUPTED MONARCH and his summoned
 * minions (Echo-Glider & Ember-Stalker) in Stage 05 — THE SHATTERED CANOPY (room_06).
 * Supports both authoritative Online Co-op snapshots and Local 2P Test simulation.
 */
export class KingKipBossView {
  private readonly sprite: Phaser.GameObjects.Sprite;
  private readonly shadow: Phaser.GameObjects.Ellipse;
  private readonly auraGlow: Phaser.GameObjects.Ellipse;
  private readonly coreGlow: Phaser.GameObjects.Ellipse;
  private readonly landingMarker: Phaser.GameObjects.Ellipse;
  private readonly shockwaveRing: Phaser.GameObjects.Ellipse;
  private readonly overloadRing: Phaser.GameObjects.Arc;
  private readonly sceptreArc: Phaser.GameObjects.Arc;

  // Arena lockdown energy barriers
  private readonly westBarrier: Phaser.GameObjects.Rectangle;
  private readonly eastBarrier: Phaser.GameObjects.Rectangle;
  private readonly westBarrierGlow: Phaser.GameObjects.Rectangle;
  private readonly eastBarrierGlow: Phaser.GameObjects.Rectangle;

  // Thunder strike visual pools (up to 3 simultaneous)
  private readonly thunderMarks: Phaser.GameObjects.Ellipse[] = [];
  private readonly thunderBeams: Phaser.GameObjects.Rectangle[] = [];
  private readonly thunderCores: Phaser.GameObjects.Rectangle[] = [];

  // Summon portal visual pools (up to 3 simultaneous)
  private readonly portalRings: Phaser.GameObjects.Ellipse[] = [];
  private readonly portalCores: Phaser.GameObjects.Ellipse[] = [];

  // Reusable spark/flame particle pool (zero per-frame allocations)
  private readonly sparkPool: Phaser.GameObjects.Arc[] = [];
  private readonly sparkStates: Array<{
    active: boolean;
    vx: number;
    vy: number;
    life: number;
    maxLife: number;
  }> = [];

  // Dynamic minions & projectiles
  private readonly minionVisuals = new Map<string, MinionVisual>();
  private readonly projectileSprites = new Map<string, Phaser.GameObjects.Arc>();

  // Synced / local state
  private state: BossStateName = "dormant";
  private attackKind: BossAttackKind = "none";
  private phase: 1 | 2 | 3 = 1;
  private hp = KING_KIP_MAX_HP;
  private maxHp = KING_KIP_MAX_HP;
  private x = ARENA_CENTER_X;
  private y = ARENA_FLOOR_Y;
  private vx = 0;
  private vy = 0;
  private facing: -1 | 1 = -1;
  private targetLandingX: number | undefined;
  private targetLandingY: number | undefined;
  private shockwaveX: number | undefined;
  private shockwaveRadius: number | undefined;
  private overloadRadius: number | undefined;
  private thunderStrikes: SyncedThunderStrike[] = [];
  private summonPortals: SyncedBossPortal[] = [];
  private minions: SyncedBossMinion[] = [];
  private projectiles: SyncedBossProjectile[] = [];
  private lastHitSeq = 0;
  private lastAttackSeq = 0;
  private lastState: BossStateName = "dormant";
  private lastPhase: 1 | 2 | 3 = 1;

  private frameTimerMs = 0;
  private flashTimerMs = 0;
  private sparkSpawnTimerMs = 0;
  private defeatAlpha = 1;
  private slamShakeFired = false;
  private entranceShakeFired = false;

  // Local 2P Test simulation state
  private localTimerMs = 0;
  private localAttackDurationMs = 500;
  private localCooldownMs = 0;
  private localSummonCooldownMs = 5500;
  private localInvulnMs = 0;
  private localStaggerHits = 0;
  private localStaggerImmunityMs = 0;
  private localComboStep = 0;
  private localLastAttack: BossAttackKind = "none";
  private localLeapStartX = ARENA_CENTER_X;
  private localLeapStartY = ARENA_FLOOR_Y;
  private localMinions: LocalMinionState[] = [];
  private localProjSeq = 0;
  private localMinionSeq = 0;
  private localThunderSeq = 0;
  private localPortalSeq = 0;
  private readonly localProjLifeMs = new Map<string, number>();
  private readonly localHitThisAttack = new Set<string>();
  private localPendingSpawns: Array<{ kind: "echo_glider" | "ember_stalker"; x: number; y: number }> = [];

  constructor(private readonly scene: Phaser.Scene, alreadyDefeated = false) {
    // Ground shadow beneath King Kip
    this.shadow = scene.add
      .ellipse(ARENA_CENTER_X, ARENA_FLOOR_Y + 4, 180, 32, 0x06040c, 0.58)
      .setDepth(8.7);

    // Warm golden-purple royal aura
    this.auraGlow = scene.add
      .ellipse(ARENA_CENTER_X, ARENA_FLOOR_Y - 105, 220, 195, 0xf59e0b, 0.14)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(8.85);

    // Corrupted turquoise chest core glow
    this.coreGlow = scene.add
      .ellipse(ARENA_CENTER_X, ARENA_FLOOR_Y - 108, 72, 72, 0x38bdf8, 0.16)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(9.42);

    // Royal Cataclysm landing target marker
    this.landingMarker = scene.add
      .ellipse(ARENA_CENTER_X, ARENA_FLOOR_Y + 2, 185, 36, 0xf59e0b, 0.28)
      .setStrokeStyle(3, 0xfde68a, 0.9)
      .setDepth(8.86)
      .setVisible(false);

    // Royal Cataclysm expanding floor shockwave
    this.shockwaveRing = scene.add
      .ellipse(ARENA_CENTER_X, ARENA_FLOOR_Y - 8, 90, 34, 0xf59e0b, 0.18)
      .setStrokeStyle(4, 0xfef08a, 0.95)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(9.45)
      .setVisible(false);

    // Echo Overload Burst expanding circular turquoise ring
    this.overloadRing = scene.add
      .arc(ARENA_CENTER_X, ARENA_FLOOR_Y - 95, 60, 0, 360, false, 0x22d3ee, 0.12)
      .setStrokeStyle(6, 0x67e8f9, 0.95)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(9.48)
      .setVisible(false);

    // Royal Sceptre Strike fiery arc
    this.sceptreArc = scene.add
      .arc(ARENA_CENTER_X, ARENA_FLOOR_Y - 90, 145, -75, 55, false, 0xf59e0b, 0.28)
      .setStrokeStyle(5, 0xfef08a, 0.92)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(9.5)
      .setVisible(false);

    // Arena lockdown energy gates (west & east of central platform)
    this.westBarrierGlow = scene.add
      .rectangle(ARENA_LOCK_WEST_X, ARENA_FLOOR_Y - 210, 32, 420, 0x22d3ee, 0.18)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(9.6)
      .setVisible(false);
    this.westBarrier = scene.add
      .rectangle(ARENA_LOCK_WEST_X, ARENA_FLOOR_Y - 210, 10, 420, 0x67e8f9, 0.65)
      .setStrokeStyle(2, 0xf59e0b, 0.85)
      .setDepth(9.62)
      .setVisible(false);

    this.eastBarrierGlow = scene.add
      .rectangle(ARENA_LOCK_EAST_X, ARENA_FLOOR_Y - 210, 32, 420, 0x22d3ee, 0.18)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(9.6)
      .setVisible(false);
    this.eastBarrier = scene.add
      .rectangle(ARENA_LOCK_EAST_X, ARENA_FLOOR_Y - 210, 10, 420, 0x67e8f9, 0.65)
      .setStrokeStyle(2, 0xf59e0b, 0.85)
      .setDepth(9.62)
      .setVisible(false);

    // Thunder Summon pool (3 strikes)
    for (let i = 0; i < 3; i++) {
      this.thunderMarks.push(
        scene.add
          .ellipse(ARENA_CENTER_X, ARENA_FLOOR_Y + 2, 118, 28, 0x38bdf8, 0.25)
          .setStrokeStyle(2.5, 0xbae6fd, 0.95)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(8.88)
          .setVisible(false)
      );
      this.thunderBeams.push(
        scene.add
          .rectangle(ARENA_CENTER_X, ARENA_FLOOR_Y - 240, 86, 480, 0x38bdf8, 0.35)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(9.55)
          .setVisible(false)
      );
      this.thunderCores.push(
        scene.add
          .rectangle(ARENA_CENTER_X, ARENA_FLOOR_Y - 240, 26, 480, 0xf0f9ff, 0.92)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(9.58)
          .setVisible(false)
      );
    }

    // Summoning portals pool (3 portals)
    for (let i = 0; i < 3; i++) {
      this.portalRings.push(
        scene.add
          .ellipse(ARENA_CENTER_X, ARENA_FLOOR_Y - 60, 82, 110, 0x9333ea, 0.28)
          .setStrokeStyle(3.5, 0x38bdf8, 0.95)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(9.1)
          .setVisible(false)
      );
      this.portalCores.push(
        scene.add
          .ellipse(ARENA_CENTER_X, ARENA_FLOOR_Y - 60, 44, 68, 0x67e8f9, 0.55)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(9.12)
          .setVisible(false)
      );
    }

    // King Kip main sprite (320x280 frames -> 285x250 world size = ~202px body height, ~1.95x player height!)
    this.sprite = scene.add
      .sprite(ARENA_CENTER_X, ARENA_FLOOR_Y, KING_KIP_ATLAS_KEY, "turn_front")
      .setOrigin(0.5, 0.95)
      .setDisplaySize(285, 250)
      .setDepth(9.35);

    // Pre-allocated flame/turquoise spark pool (28 particles)
    for (let i = 0; i < 28; i++) {
      const col = i % 3 === 0 ? 0x38bdf8 : i % 3 === 1 ? 0xf59e0b : 0xfef08a;
      const p = scene.add
        .circle(ARENA_CENTER_X, ARENA_FLOOR_Y - 80, i % 3 === 0 ? 3.5 : 4.2, col, 0.88)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(9.52)
        .setVisible(false);
      this.sparkPool.push(p);
      this.sparkStates.push({ active: false, vx: 0, vy: 0, life: 0, maxLife: 450 });
    }

    if (alreadyDefeated) {
      this.hp = 0;
      this.state = "defeated";
      this.defeatAlpha = 0;
      this.sprite.setVisible(false);
      this.shadow.setVisible(false);
      this.auraGlow.setVisible(false);
      this.coreGlow.setVisible(false);
    }
  }

  public getSnapshot(): SyncedBossSnapshot {
    return {
      id: "boss_r6_king_kip",
      name: "KING KIP",
      title: "THE ECHO-CORRUPTED MONARCH",
      x: this.x,
      y: this.y,
      vx: this.vx,
      vy: this.vy,
      facing: this.facing,
      hp: this.hp,
      maxHp: this.maxHp,
      phase: this.phase,
      state: this.state,
      attackKind: this.attackKind,
      stateTimerMs: this.localTimerMs,
      targetLandingX: this.targetLandingX,
      targetLandingY: this.targetLandingY,
      shockwaveX: this.shockwaveX,
      shockwaveRadius: this.shockwaveRadius,
      overloadRadius: this.overloadRadius,
      thunderStrikes: this.thunderStrikes,
      summonPortals: this.summonPortals,
      minions: this.minions,
      hitSeq: this.lastHitSeq,
      attackSeq: this.lastAttackSeq,
      vulnerable: this.state === "idle" || this.state === "recovery" || this.state === "staggered",
      projectiles: this.projectiles,
    };
  }

  public isDefeated(): boolean {
    return this.state === "defeated";
  }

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

  public getArenaLockBounds(): { minX: number; maxX: number } {
    return { minX: 1940, maxX: 4660 };
  }

  public applySnapshot(snap: SyncedBossSnapshot): void {
    this.x = snap.x;
    this.y = snap.y;
    this.vx = snap.vx;
    this.vy = snap.vy;
    this.facing = snap.facing;
    this.hp = snap.hp;
    this.maxHp = snap.maxHp;
    this.phase = snap.phase;
    this.attackKind = snap.attackKind;
    this.targetLandingX = snap.targetLandingX;
    this.targetLandingY = snap.targetLandingY;
    this.shockwaveX = snap.shockwaveX;
    this.shockwaveRadius = snap.shockwaveRadius;
    this.overloadRadius = snap.overloadRadius;
    this.thunderStrikes = snap.thunderStrikes ?? [];
    this.summonPortals = snap.summonPortals ?? [];
    this.minions = snap.minions ?? [];
    this.projectiles = snap.projectiles ?? [];

    if (snap.hitSeq > this.lastHitSeq) {
      this.lastHitSeq = snap.hitSeq;
      this.flashTimerMs = 150;
      SoundEngine.playBossCue("hit");
      this.spawnSparkBurst(this.x, this.y - 95, 7);
    }
    if (snap.phase !== this.lastPhase) {
      this.lastPhase = snap.phase;
      SoundEngine.playBossCue("phase");
      this.spawnSparkBurst(this.x, this.y - 100, 14);
      this.scene.cameras.main.shake(260, 0.008);
    }
    if (snap.state !== this.lastState) {
      this.onStateChanged(this.lastState, snap.state);
      this.lastState = snap.state;
    }
    this.state = snap.state;
  }

  private onStateChanged(prev: BossStateName, next: BossStateName): void {
    this.frameTimerMs = 0;
    if (next === "entrance" && prev === "dormant") {
      this.entranceShakeFired = false;
      SoundEngine.playBossCue("entrance");
      this.spawnSparkBurst(this.x, this.y - 100, 14);
    } else if (next === "attack_windup" || next === "summon_windup") {
      SoundEngine.playBossCue("windup");
    } else if (next === "melee_attack" || next === "spin_attack") {
      SoundEngine.playBossCue("cleave");
    } else if (next === "slam" || next === "thunder_attack") {
      this.slamShakeFired = false;
      SoundEngine.playBossCue("slam");
    } else if (next === "overload_attack" || next === "summoning") {
      SoundEngine.playBossCue("projectile");
      this.spawnSparkBurst(this.x, this.y - 98, 12);
    } else if (next === "defeated" && prev !== "defeated") {
      SoundEngine.playBossCue("defeat");
      this.spawnSparkBurst(this.x, this.y - 95, 22);
      this.scene.cameras.main.shake(380, 0.01);
    }
  }

  // ==================== LOCAL 2P TEST SIMULATION ====================

  public resetLocalForRetry(): void {
    if (this.state === "defeated") return;
    this.x = ARENA_CENTER_X;
    this.y = ARENA_FLOOR_Y;
    this.vx = 0;
    this.vy = 0;
    this.facing = -1;
    this.hp = KING_KIP_MAX_HP;
    this.phase = 1;
    this.lastPhase = 1;
    this.state = "dormant";
    this.lastState = "dormant";
    this.attackKind = "none";
    this.localTimerMs = 0;
    this.localCooldownMs = 0;
    this.localSummonCooldownMs = 5500;
    this.localComboStep = 0;
    this.thunderStrikes = [];
    this.summonPortals = [];
    this.localMinions = [];
    this.minions = [];
    this.projectiles = [];
    this.localProjLifeMs.clear();
    this.localHitThisAttack.clear();
    this.targetLandingX = undefined;
    this.shockwaveRadius = undefined;
    this.overloadRadius = undefined;
  }

  public applyLocalHit(
    attackerX: number,
    damage: number
  ): { accepted: boolean; defeatedNow: boolean } {
    if (
      this.state === "dormant" ||
      this.state === "entrance" ||
      this.state === "phase_transition" ||
      this.state === "defeated" ||
      this.localInvulnMs > 0
    ) {
      return { accepted: false, defeatedNow: false };
    }
    this.localInvulnMs = 170;
    this.lastHitSeq += 1;
    this.flashTimerMs = 150;
    this.hp = Math.max(0, this.hp - damage);
    SoundEngine.playBossCue("hit");
    this.spawnSparkBurst(this.x, this.y - 95, 7);

    if (this.hp <= 0) {
      this.hp = 0;
      this.onStateChanged(this.state, "defeated");
      this.state = "defeated";
      this.lastState = "defeated";
      this.attackKind = "none";
      this.vx = 0;
      this.vy = 0;
      this.y = ARENA_FLOOR_Y;
      this.thunderStrikes = [];
      this.summonPortals = [];
      this.localMinions = [];
      this.minions = [];
      this.projectiles = [];
      this.shockwaveRadius = undefined;
      this.overloadRadius = undefined;
      return { accepted: true, defeatedNow: true };
    }

    if (this.phase === 1 && this.hp <= 156) {
      this.enterLocalPhase(2, 1600);
      return { accepted: true, defeatedNow: false };
    }
    if (this.phase === 2 && this.hp <= 72) {
      this.enterLocalPhase(3, 1500);
      return { accepted: true, defeatedNow: false };
    }

    if ((this.state === "recovery" || this.state === "idle") && this.localStaggerImmunityMs <= 0) {
      this.localStaggerHits += 1;
      if (this.localStaggerHits >= 4) {
        this.localStaggerHits = 0;
        this.localStaggerImmunityMs = 6200;
        this.state = "staggered";
        this.lastState = "staggered";
        this.localTimerMs = 1050;
        this.vx = attackerX <= this.x ? 55 : -55;
      }
    }
    return { accepted: true, defeatedNow: false };
  }

  public applyLocalMinionHit(
    hitbox: { left: number; top: number; width: number; height: number },
    attackerX: number,
    damage: number
  ): { hit: boolean; killed: boolean; x: number; y: number } {
    for (const m of this.localMinions) {
      if (m.state === "defeated" || m.hitInvulnMs > 0) continue;
      const mb =
        m.kind === "echo_glider"
          ? { left: m.x - 36, top: m.y - 34, width: 72, height: 64 }
          : { left: m.x - 34, top: m.y - 62, width: 68, height: 62 };
      const overlap =
        hitbox.left < mb.left + mb.width &&
        hitbox.left + hitbox.width > mb.left &&
        hitbox.top < mb.top + mb.height &&
        hitbox.top + hitbox.height > mb.top;
      if (overlap) {
        m.hitInvulnMs = 150;
        m.hitSeq += 1;
        m.hp = Math.max(0, m.hp - damage);
        m.vx = attackerX <= m.x ? 160 : -160;
        SoundEngine.playBossCue("hit");
        this.spawnSparkBurst(m.x, m.y - 24, 5);
        if (m.hp <= 0) {
          m.state = "defeated";
          m.aiTimerMs = 550;
          return { hit: true, killed: true, x: m.x, y: m.y };
        }
        return { hit: true, killed: false, x: m.x, y: m.y };
      }
    }
    return { hit: false, killed: false, x: 0, y: 0 };
  }

  private enterLocalPhase(nextPhase: 2 | 3, durationMs: number): void {
    this.phase = nextPhase;
    this.lastPhase = nextPhase;
    this.onStateChanged(this.state, "phase_transition");
    this.state = "phase_transition";
    this.lastState = "phase_transition";
    this.localTimerMs = durationMs;
    this.localComboStep = 0;
    this.vx = 0;
    this.vy = 0;
    this.y = ARENA_FLOOR_Y;
    this.thunderStrikes = [];
    this.summonPortals = [];
    this.projectiles = [];
    this.shockwaveRadius = undefined;
    this.overloadRadius = undefined;
    this.localSummonCooldownMs = nextPhase === 2 ? 2200 : 1800;
    SoundEngine.playBossCue("phase");
    this.scene.cameras.main.shake(260, 0.008);
  }

  public stepLocal(deltaMs: number, players: LocalBossPlayerState[]): LocalBossHitResult[] {
    const dt = Math.min(0.05, Math.max(0.001, deltaMs / 1000));
    const hits: LocalBossHitResult[] = [];
    if (this.localInvulnMs > 0) this.localInvulnMs = Math.max(0, this.localInvulnMs - deltaMs);
    if (this.localStaggerImmunityMs > 0) this.localStaggerImmunityMs = Math.max(0, this.localStaggerImmunityMs - deltaMs);
    if (this.localCooldownMs > 0) this.localCooldownMs = Math.max(0, this.localCooldownMs - deltaMs);
    if (this.phase >= 2 && this.localSummonCooldownMs > 0) {
      this.localSummonCooldownMs = Math.max(0, this.localSummonCooldownMs - deltaMs);
    }

    if (this.state === "defeated") {
      this.minions = [];
      this.projectiles = [];
      return hits;
    }

    if (this.state === "dormant") {
      if (
        players.length > 0 &&
        players.every(
          (p) => p.x >= ARENA_TRIGGER_MIN_X && p.x <= ARENA_TRIGGER_MAX_X && p.y <= ARENA_FLOOR_Y + 45
        )
      ) {
        this.onStateChanged("dormant", "entrance");
        this.state = "entrance";
        this.lastState = "entrance";
        this.localTimerMs = 2200;
        this.lastAttackSeq += 1;
      }
      return hits;
    }

    // Step local projectiles
    const remProj: SyncedBossProjectile[] = [];
    for (const pr of this.projectiles) {
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      const life = (this.localProjLifeMs.get(pr.id) ?? 0) - deltaMs;
      if (life <= 0 || pr.x < 1900 || pr.x > 4700 || pr.y < 140 || pr.y > ARENA_FLOOR_Y + 30) {
        this.localProjLifeMs.delete(pr.id);
        continue;
      }
      this.localProjLifeMs.set(pr.id, life);
      let hitP = false;
      for (const p of players) {
        if (Math.hypot(p.x - pr.x, (p.y - 34) - pr.y) <= pr.radius + 22) {
          hits.push({ playerId: p.id, halfHeartsCost: 1, source: "echo_glider_spit", knockbackDir: pr.vx >= 0 ? 1 : -1 });
          hitP = true;
          break;
        }
      }
      if (!hitP) remProj.push(pr);
    }
    this.projectiles = remProj;

    // Step local minions
    const aliveMinions: LocalMinionState[] = [];
    for (const m of this.localMinions) {
      if (m.hitInvulnMs > 0) m.hitInvulnMs = Math.max(0, m.hitInvulnMs - deltaMs);
      if (m.attackCooldownMs > 0) m.attackCooldownMs = Math.max(0, m.attackCooldownMs - deltaMs);
      m.aiTimerMs = Math.max(0, m.aiTimerMs - deltaMs);
      if (m.state === "defeated") {
        if (m.aiTimerMs > 0) aliveMinions.push(m);
        continue;
      }
      const target = players[0];
      if (target) {
        if (m.kind === "echo_glider") {
          if (m.state === "idle" || m.state === "move") {
            m.state = "move";
            const dx = (target.x + (m.x < target.x ? -180 : 180)) - m.x;
            const dy = clamp(target.y - 220, 520, 670) - m.y;
            m.vx += (clamp(dx * 1.4, -185, 185) - m.vx) * Math.min(1, dt * 3.5);
            m.vy += (clamp(dy * 1.8, -135, 135) - m.vy) * Math.min(1, dt * 3.5);
            m.x = clamp(m.x + m.vx * dt, ARENA_MIN_X + 40, ARENA_MAX_X - 40);
            m.y = clamp(m.y + m.vy * dt, 480, 740);
            m.facing = target.x >= m.x ? 1 : -1;
            if (m.attackCooldownMs <= 0 && Math.abs(target.x - m.x) < 520) {
              m.attackDealt = false;
              if (this.localProjSeq % 2 === 0) {
                m.state = "spit_windup";
                m.aiTimerMs = 460;
              } else {
                m.state = "dive_windup";
                m.aiTimerMs = 500;
                m.diveTargetX = clamp(target.x, ARENA_MIN_X + 60, ARENA_MAX_X - 60);
                m.diveTargetY = Math.min(ARENA_FLOOR_Y - 38, target.y - 20);
              }
            }
          } else if (m.state === "spit_windup" && m.aiTimerMs <= 0) {
            m.state = "spit_attack";
            m.aiTimerMs = 400;
            const ang = Math.atan2((target.y - 36) - m.y, target.x - m.x);
            this.localProjSeq += 1;
            const pid = `loc_spit_${this.localProjSeq}`;
            this.projectiles.push({
              id: pid,
              x: m.x + m.facing * 32,
              y: m.y + 4,
              vx: Math.cos(ang) * 340,
              vy: Math.sin(ang) * 340,
              radius: 16,
              kind: "echo_spit",
            });
            this.localProjLifeMs.set(pid, 3000);
          } else if (m.state === "spit_attack" && m.aiTimerMs <= 0) {
            m.state = "move";
            m.attackCooldownMs = 2500;
          } else if (m.state === "dive_windup" && m.aiTimerMs <= 0) {
            m.state = "dive_attack";
            m.aiTimerMs = 560;
            const dx = m.diveTargetX - m.x;
            const dy = m.diveTargetY - m.y;
            const len = Math.max(1, Math.hypot(dx, dy));
            m.vx = (dx / len) * 450;
            m.vy = (dy / len) * 450;
          } else if (m.state === "dive_attack") {
            m.x = clamp(m.x + m.vx * dt, ARENA_MIN_X + 30, ARENA_MAX_X - 30);
            m.y = clamp(m.y + m.vy * dt, 470, ARENA_FLOOR_Y - 26);
            if (!m.attackDealt) {
              for (const p of players) {
                if (Math.hypot(p.x - m.x, (p.y - 36) - m.y) <= 46) {
                  m.attackDealt = true;
                  hits.push({ playerId: p.id, halfHeartsCost: 1, source: "echo_glider_dive", knockbackDir: p.x >= m.x ? 1 : -1 });
                  break;
                }
              }
            }
            if (m.aiTimerMs <= 0 || m.y >= ARENA_FLOOR_Y - 30) {
              m.state = "move";
              m.attackCooldownMs = 2400;
            }
          }
        } else {
          // Ember-Stalker
          m.y = ARENA_FLOOR_Y;
          const dx = target.x - m.x;
          if (m.state === "idle" || m.state === "move") {
            m.facing = dx >= 0 ? 1 : -1;
            if (Math.abs(dx) > 105) {
              m.state = "move";
              m.vx = m.facing * 225;
              m.x = clamp(m.x + m.vx * dt, ARENA_MIN_X + 30, ARENA_MAX_X - 30);
            } else {
              m.vx = 0;
              m.state = "idle";
            }
            if (m.attackCooldownMs <= 0 && Math.abs(dx) <= 155) {
              m.state = "melee_windup";
              m.aiTimerMs = 360;
              m.attackDealt = false;
            }
          } else if (m.state === "melee_windup" && m.aiTimerMs <= 0) {
            m.state = "melee_attack";
            m.aiTimerMs = 420;
            m.vx = m.facing * 230;
          } else if (m.state === "melee_attack") {
            m.x = clamp(m.x + m.vx * dt, ARENA_MIN_X + 30, ARENA_MAX_X - 30);
            if (!m.attackDealt) {
              for (const p of players) {
                if (Math.abs(p.x - (m.x + m.facing * 35)) <= 55 && Math.abs(p.y - m.y) <= 74) {
                  m.attackDealt = true;
                  hits.push({ playerId: p.id, halfHeartsCost: 1, source: "ember_stalker_club", knockbackDir: m.facing });
                  break;
                }
              }
            }
            if (m.aiTimerMs <= 0) {
              m.state = "move";
              m.attackCooldownMs = 1750;
            }
          }
        }
      }
      aliveMinions.push(m);
    }
    this.localMinions = aliveMinions;
    this.minions = aliveMinions;

    // Step local King Kip state machine
    this.localTimerMs = Math.max(0, this.localTimerMs - deltaMs);
    const target = players[0];

    if (this.state === "entrance" || this.state === "phase_transition" || this.state === "staggered") {
      if (this.state === "staggered") {
        this.vx *= 0.88;
        this.x = clamp(this.x + this.vx * dt, ARENA_MIN_X, ARENA_MAX_X);
      }
      if (this.localTimerMs <= 0) {
        this.vx = 0;
        this.state = "idle";
        this.lastState = "idle";
        this.localTimerMs = 550;
      }
    } else if (this.state === "idle") {
      if (target) {
        this.facing = target.x >= this.x ? 1 : -1;
        if (Math.abs(target.x - this.x) > 340) {
          this.vx = this.facing * 155;
          this.x = clamp(this.x + this.vx * dt, ARENA_MIN_X, ARENA_MAX_X);
        } else {
          this.vx = 0;
        }
        if (this.localTimerMs <= 0 && this.localCooldownMs <= 0) {
          this.vx = 0;
          this.chooseLocalAttack(target, players);
        }
      }
    } else if (this.state === "attack_windup") {
      for (const ts of this.thunderStrikes) ts.timerMs = this.localTimerMs;
      if (this.localTimerMs <= 0) {
        this.beginLocalAttack(target);
      }
    } else if (this.state === "melee_attack") {
      const reachX = this.facing > 0 ? this.x - 10 : this.x - 175;
      this.checkLocalBoxHit(players, { left: reachX, top: this.y - 170, width: 185, height: 170 }, "king_kip_sceptre_strike", hits);
      if (this.localTimerMs <= 0) this.finishLocalAttack(players, 540);
    } else if (this.state === "charge_attack") {
      this.x += this.vx * dt;
      const hitEdge = this.x <= ARENA_MIN_X || this.x >= ARENA_MAX_X;
      this.x = clamp(this.x, ARENA_MIN_X, ARENA_MAX_X);
      this.checkLocalBoxHit(players, { left: this.x - 75, top: this.y - 135, width: 150, height: 135 }, "king_kip_frenzied_charge", hits);
      if (this.localTimerMs <= 0 || hitEdge) {
        this.vx = 0;
        this.finishLocalAttack(players, 620);
      }
    } else if (this.state === "thunder_attack") {
      for (const ts of this.thunderStrikes) {
        ts.phase = "strike";
        ts.timerMs = this.localTimerMs;
        this.checkLocalBoxHit(players, { left: ts.x - 52, top: ts.y - 460, width: 104, height: 468 }, `thunder_${ts.id}`, hits);
      }
      if (this.localTimerMs <= 0) {
        this.thunderStrikes = [];
        this.enterLocalRecovery(600);
      }
    } else if (this.state === "spin_attack") {
      if (target) {
        const dir = target.x >= this.x ? 1 : -1;
        this.vx += (dir * 380 - this.vx) * Math.min(1, dt * 4.5);
        this.facing = this.vx >= 0 ? 1 : -1;
      }
      this.x = clamp(this.x + this.vx * dt, ARENA_MIN_X, ARENA_MAX_X);
      this.checkLocalBoxHit(players, { left: this.x - 108, top: this.y - 138, width: 216, height: 138 }, "king_kip_sunfire_spin", hits);
      if (this.localTimerMs <= 0) {
        this.vx = 0;
        this.enterLocalRecovery(680);
      }
    } else if (this.state === "leap_attack") {
      const t = clamp(1 - this.localTimerMs / 700, 0, 1);
      const destX = this.targetLandingX ?? this.x;
      this.x = this.localLeapStartX + (destX - this.localLeapStartX) * t;
      this.y = this.localLeapStartY - Math.sin(t * Math.PI) * 320;
      if (this.localTimerMs <= 0) {
        this.x = clamp(destX, ARENA_MIN_X, ARENA_MAX_X);
        this.y = ARENA_FLOOR_Y;
        this.onStateChanged("leap_attack", "slam");
        this.state = "slam";
        this.lastState = "slam";
        this.localAttackDurationMs = 620;
        this.localTimerMs = 620;
        this.shockwaveX = this.x;
        this.shockwaveRadius = 35;
        this.localHitThisAttack.clear();
      }
    } else if (this.state === "slam") {
      const p = 1 - this.localTimerMs / Math.max(1, this.localAttackDurationMs);
      this.shockwaveRadius = 35 + p * 315;
      for (const pl of players) {
        const key = `slam_${pl.id}`;
        if (this.localHitThisAttack.has(key)) continue;
        const dx = Math.abs(pl.x - this.x);
        if (Math.abs(pl.y - ARENA_FLOOR_Y) <= 56 && Math.abs(dx - this.shockwaveRadius) <= 44) {
          this.localHitThisAttack.add(key);
          hits.push({ playerId: pl.id, halfHeartsCost: 2, source: "king_kip_royal_cataclysm", knockbackDir: pl.x >= this.x ? 1 : -1 });
        }
      }
      if (this.localTimerMs <= 0) {
        this.shockwaveRadius = undefined;
        this.targetLandingX = undefined;
        this.enterLocalRecovery(680);
      }
    } else if (this.state === "overload_attack") {
      const p = 1 - this.localTimerMs / Math.max(1, this.localAttackDurationMs);
      this.overloadRadius = 30 + p * 320;
      for (const pl of players) {
        const key = `overload_${pl.id}`;
        if (this.localHitThisAttack.has(key)) continue;
        const d = Math.hypot(pl.x - this.x, (pl.y - 38) - (this.y - 88));
        if (Math.abs(d - this.overloadRadius) <= 46) {
          this.localHitThisAttack.add(key);
          hits.push({ playerId: pl.id, halfHeartsCost: 2, source: "king_kip_echo_overload", knockbackDir: pl.x >= this.x ? 1 : -1 });
        }
      }
      if (this.localTimerMs <= 0) {
        this.overloadRadius = undefined;
        this.finishLocalAttack(players, 740);
      }
    } else if (this.state === "summon_windup") {
      if (this.localTimerMs <= 0) {
        this.onStateChanged("summon_windup", "summoning");
        this.state = "summoning";
        this.lastState = "summoning";
        this.localTimerMs = 650;
        for (const sp of this.summonPortals) sp.phase = "open";
        for (const pend of this.localPendingSpawns) {
          this.localMinionSeq += 1;
          this.localMinions.push({
            id: `loc_m_${this.localMinionSeq}`,
            kind: pend.kind,
            x: pend.x,
            y: pend.y,
            vx: 0,
            vy: 0,
            facing: this.facing,
            hp: pend.kind === "echo_glider" ? 6 : 8,
            maxHp: pend.kind === "echo_glider" ? 6 : 8,
            state: "idle",
            hitSeq: 0,
            aiTimerMs: 600,
            attackCooldownMs: 1400,
            hitInvulnMs: 250,
            diveTargetX: pend.x,
            diveTargetY: ARENA_FLOOR_Y - 30,
            attackDealt: false,
          });
        }
        this.localPendingSpawns = [];
      }
    } else if (this.state === "summoning") {
      if (this.localTimerMs <= 0) {
        this.summonPortals = [];
        this.localSummonCooldownMs = this.phase === 3 ? 18000 : 22000;
        this.enterLocalRecovery(520);
      }
    } else if (this.state === "recovery") {
      if (this.localTimerMs <= 0) {
        this.state = "idle";
        this.lastState = "idle";
        this.localTimerMs = 520;
      }
    }

    return hits;
  }

  private chooseLocalAttack(target: LocalBossPlayerState, players: LocalBossPlayerState[]): void {
    this.localHitThisAttack.clear();
    this.localComboStep = 0;
    const living = this.localMinions.filter((m) => m.state !== "defeated");
    const maxTotal = this.phase === 1 ? 0 : this.phase === 2 ? 3 : 4;
    if (this.phase >= 2 && this.localSummonCooldownMs <= 0 && living.length < maxTotal) {
      const gliders = living.filter((m) => m.kind === "echo_glider").length;
      const stalkers = living.filter((m) => m.kind === "ember_stalker").length;
      const maxStalkers = this.phase === 3 ? 2 : 1;
      const spawns: Array<{ kind: "echo_glider" | "ember_stalker"; x: number; y: number }> = [];
      if (gliders < 2 && spawns.length < maxTotal - living.length) {
        spawns.push({ kind: "echo_glider", x: clamp(this.x - 320, ARENA_MIN_X + 100, ARENA_MAX_X - 100), y: 615 });
      }
      if (stalkers < maxStalkers && spawns.length < maxTotal - living.length) {
        spawns.push({ kind: "ember_stalker", x: clamp(this.x + 320, ARENA_MIN_X + 100, ARENA_MAX_X - 100), y: ARENA_FLOOR_Y });
      }
      if (spawns.length > 0) {
        this.localPendingSpawns = spawns;
        this.summonPortals = spawns.map((sp) => {
          this.localPortalSeq += 1;
          return {
            id: `loc_p_${this.localPortalSeq}`,
            x: sp.x,
            y: sp.kind === "echo_glider" ? sp.y : ARENA_FLOOR_Y - 58,
            kind: sp.kind,
            phase: "forming",
            timerMs: 680,
          };
        });
        this.attackKind = "summon_corrupted_sprouts";
        this.onStateChanged(this.state, "summon_windup");
        this.state = "summon_windup";
        this.lastState = "summon_windup";
        this.localTimerMs = 680;
        return;
      }
    }

    const pool: BossAttackKind[] =
      this.phase === 1
        ? ["royal_sceptre_strike", "frenzied_charge", "thunder_summon", "royal_cataclysm"]
        : this.phase === 2
          ? ["royal_sceptre_strike", "frenzied_charge", "thunder_summon", "sunfire_spin", "royal_cataclysm", "echo_overload_burst"]
          : ["sovereigns_wrath", "thunder_summon", "sunfire_spin", "royal_cataclysm", "echo_overload_burst", "royal_sceptre_strike"];
    const filtered = pool.filter((k) => k !== this.localLastAttack);
    const chosen = filtered[this.lastAttackSeq % filtered.length] ?? pool[0];
    this.localLastAttack = chosen;
    this.lastAttackSeq += 1;
    if (chosen === "sovereigns_wrath") {
      this.localComboStep = 1;
      this.startLocalWindup("frenzied_charge", target, players);
    } else {
      this.startLocalWindup(chosen, target, players);
    }
  }

  private startLocalWindup(kind: BossAttackKind, target: LocalBossPlayerState, players: LocalBossPlayerState[]): void {
    this.attackKind = kind;
    this.onStateChanged(this.state, "attack_windup");
    this.state = "attack_windup";
    this.lastState = "attack_windup";
    this.localHitThisAttack.clear();
    this.facing = target.x >= this.x ? 1 : -1;
    this.localTimerMs = kind === "thunder_summon" ? 700 : kind === "echo_overload_burst" ? 720 : 440;
    if (kind === "thunder_summon") {
      const xs = [
        clamp(target.x, ARENA_MIN_X + 80, ARENA_MAX_X - 80),
        clamp(target.x + 220, ARENA_MIN_X + 80, ARENA_MAX_X - 80),
        clamp(target.x - 220, ARENA_MIN_X + 80, ARENA_MAX_X - 80),
      ];
      if (players.length > 1) xs[1] = clamp(players[1].x, ARENA_MIN_X + 80, ARENA_MAX_X - 80);
      this.thunderStrikes = xs.map((mx) => {
        this.localThunderSeq += 1;
        return { id: `lts_${this.localThunderSeq}`, x: mx, y: ARENA_FLOOR_Y, phase: "telegraph", timerMs: 700 };
      });
    } else if (kind === "royal_cataclysm") {
      this.targetLandingX = clamp(target.x, ARENA_MIN_X + 100, ARENA_MAX_X - 100);
      this.targetLandingY = ARENA_FLOOR_Y;
    }
  }

  private beginLocalAttack(target?: LocalBossPlayerState): void {
    this.localHitThisAttack.clear();
    if (this.attackKind === "royal_sceptre_strike") {
      this.onStateChanged("attack_windup", "melee_attack");
      this.state = "melee_attack";
      this.lastState = "melee_attack";
      this.localAttackDurationMs = 440;
      this.localTimerMs = 440;
    } else if (this.attackKind === "frenzied_charge") {
      if (target) this.facing = target.x >= this.x ? 1 : -1;
      this.onStateChanged("attack_windup", "charge_attack");
      this.state = "charge_attack";
      this.lastState = "charge_attack";
      this.vx = this.facing * 600;
      this.localTimerMs = 840;
    } else if (this.attackKind === "thunder_summon") {
      this.onStateChanged("attack_windup", "thunder_attack");
      this.state = "thunder_attack";
      this.lastState = "thunder_attack";
      this.localTimerMs = 420;
    } else if (this.attackKind === "sunfire_spin") {
      this.onStateChanged("attack_windup", "spin_attack");
      this.state = "spin_attack";
      this.lastState = "spin_attack";
      this.vx = this.facing * 380;
      this.localTimerMs = 1250;
    } else if (this.attackKind === "royal_cataclysm") {
      this.onStateChanged("attack_windup", "leap_attack");
      this.state = "leap_attack";
      this.lastState = "leap_attack";
      this.localLeapStartX = this.x;
      this.localLeapStartY = this.y;
      this.localTimerMs = 700;
    } else if (this.attackKind === "echo_overload_burst") {
      this.onStateChanged("attack_windup", "overload_attack");
      this.state = "overload_attack";
      this.lastState = "overload_attack";
      this.localAttackDurationMs = 560;
      this.localTimerMs = 560;
      this.overloadRadius = 30;
    }
  }

  private finishLocalAttack(players: LocalBossPlayerState[], recoveryMs: number): void {
    const t = players[0];
    if (this.localComboStep === 1 && t) {
      this.localComboStep = 2;
      this.startLocalWindup("royal_sceptre_strike", t, players);
      return;
    }
    if (this.localComboStep === 2 && t) {
      this.localComboStep = 3;
      this.startLocalWindup("echo_overload_burst", t, players);
      return;
    }
    this.localComboStep = 0;
    this.enterLocalRecovery(recoveryMs);
  }

  private enterLocalRecovery(ms: number): void {
    this.state = "recovery";
    this.lastState = "recovery";
    this.localTimerMs = ms;
    this.localCooldownMs = 450;
    this.vx = 0;
  }

  private checkLocalBoxHit(
    players: LocalBossPlayerState[],
    box: { left: number; top: number; width: number; height: number },
    source: string,
    outHits: LocalBossHitResult[]
  ): void {
    for (const p of players) {
      const key = `${source}_${p.id}`;
      if (this.localHitThisAttack.has(key)) continue;
      if (p.x + 18 >= box.left && p.x - 18 <= box.left + box.width && p.y >= box.top && p.y - 68 <= box.top + box.height) {
        this.localHitThisAttack.add(key);
        outHits.push({ playerId: p.id, halfHeartsCost: 2, source, knockbackDir: p.x >= this.x ? 1 : -1 });
      }
    }
  }

  // ==================== VISUAL RENDERING & VFX UPDATE ====================

  private spawnSparkBurst(cx: number, cy: number, count: number): void {
    let spawned = 0;
    for (let i = 0; i < this.sparkPool.length && spawned < count; i++) {
      const st = this.sparkStates[i];
      if (!st.active) {
        st.active = true;
        const ang = (Math.PI * 2 * spawned) / Math.max(1, count) + (Math.random() - 0.5) * 0.6;
        const spd = 70 + Math.random() * 145;
        st.vx = Math.cos(ang) * spd;
        st.vy = Math.sin(ang) * spd - 45;
        st.life = 0;
        st.maxLife = 340 + Math.random() * 260;
        this.sparkPool[i].setPosition(cx, cy).setAlpha(0.92).setVisible(true);
        spawned += 1;
      }
    }
  }

  public update(time: number, deltaMs: number): void {
    this.frameTimerMs += deltaMs;
    if (this.flashTimerMs > 0) this.flashTimerMs = Math.max(0, this.flashTimerMs - deltaMs);

    const locked = this.state !== "dormant" && this.state !== "defeated";
    // Arena lockdown visual barriers
    this.westBarrier.setVisible(locked);
    this.eastBarrier.setVisible(locked);
    this.westBarrierGlow.setVisible(locked);
    this.eastBarrierGlow.setVisible(locked);
    if (locked) {
      const pulse = 0.52 + Math.sin(time * 0.008) * 0.16;
      this.westBarrier.setAlpha(pulse);
      this.eastBarrier.setAlpha(pulse);
      this.westBarrierGlow.setAlpha(pulse * 0.38);
      this.eastBarrierGlow.setAlpha(pulse * 0.38);
    }

    // Update particles even during defeat
    const dt = Math.min(0.05, deltaMs / 1000);
    for (let i = 0; i < this.sparkPool.length; i++) {
      const st = this.sparkStates[i];
      if (!st.active) continue;
      st.life += deltaMs;
      if (st.life >= st.maxLife) {
        st.active = false;
        this.sparkPool[i].setVisible(false);
        continue;
      }
      const p = this.sparkPool[i];
      p.x += st.vx * dt;
      p.y += st.vy * dt;
      st.vy += 120 * dt;
      p.setAlpha((1 - st.life / st.maxLife) * 0.9);
    }

    // Handle Defeat fadeout
    if (this.state === "defeated") {
      if (this.defeatAlpha > 0) {
        this.defeatAlpha = Math.max(0, this.defeatAlpha - deltaMs * 0.00055);
        this.sprite.setFrame("pose_overload").setAlpha(this.defeatAlpha).setTint(0x67e8f9);
        this.shadow.setAlpha(this.defeatAlpha * 0.45);
        this.auraGlow.setAlpha(this.defeatAlpha * 0.35).setFillStyle(0x38bdf8, 0.35);
        this.coreGlow.setAlpha(this.defeatAlpha * 0.5).setScale(1.8 - this.defeatAlpha * 0.8);
        if (this.defeatAlpha <= 0) {
          this.sprite.setVisible(false);
          this.shadow.setVisible(false);
          this.auraGlow.setVisible(false);
          this.coreGlow.setVisible(false);
        }
      }
      this.hideAllCombatVfx();
      this.syncMinions(time, deltaMs);
      this.syncProjectiles();
      return;
    }

    this.sprite.setVisible(true).setAlpha(1);
    this.shadow.setVisible(true);
    this.auraGlow.setVisible(true);
    this.coreGlow.setVisible(true);

    // Position King Kip & shadow (grounded on arena floor)
    const groundDist = Math.max(0, ARENA_FLOOR_Y - this.y);
    const shadowScale = clamp(1 - groundDist / 480, 0.35, 1.0);
    this.shadow.setPosition(this.x, ARENA_FLOOR_Y + 4).setScale(shadowScale, shadowScale * 0.9);
    this.sprite.setPosition(this.x, this.y).setFlipX(this.facing < 0);

    // Subtle breathing / aura pulse
    const auraColor = this.phase === 3 ? 0x38bdf8 : this.phase === 2 ? 0xa855f7 : 0xf59e0b;
    const auraPulse = 0.14 + Math.sin(time * 0.006) * 0.05 + (this.phase - 1) * 0.04;
    this.auraGlow.setPosition(this.x, this.y - 108).setFillStyle(auraColor, auraPulse);
    this.coreGlow
      .setPosition(this.x + this.facing * 6, this.y - 110)
      .setAlpha(0.14 + Math.sin(time * 0.009) * 0.08 + (this.phase - 1) * 0.06);

    // Ambient golden tail flames / turquoise core sparks
    this.sparkSpawnTimerMs += deltaMs;
    const sparkInterval = this.state === "charge_attack" || this.state === "spin_attack" ? 55 : 220;
    if (this.sparkSpawnTimerMs >= sparkInterval) {
      this.sparkSpawnTimerMs = 0;
      this.spawnSparkBurst(this.x - this.facing * 45, this.y - 70, 1);
    }

    // Select animation frame from King Kip atlas
    const frameName = this.pickBossFrame(time);
    if (this.sprite.frame.name !== frameName) {
      this.sprite.setFrame(frameName);
    }

    // Flash white/cyan on hit, golden on windup, normal otherwise
    if (this.flashTimerMs > 0) {
      this.sprite.setTintFill(0xe0f2fe);
    } else if (this.state === "attack_windup" || this.state === "summon_windup") {
      this.sprite.setTint(Math.floor(time / 70) % 2 === 0 ? 0xfef08a : 0xffffff);
    } else if (this.state === "phase_transition") {
      this.sprite.setTint(Math.floor(time / 60) % 2 === 0 ? 0x67e8f9 : 0xfde68a);
    } else {
      this.sprite.clearTint();
    }

    // Camera shakes on key moments
    if (this.state === "entrance" && !this.entranceShakeFired && this.frameTimerMs > 650) {
      this.entranceShakeFired = true;
      this.scene.cameras.main.shake(260, 0.007);
    }
    if ((this.state === "slam" || this.state === "thunder_attack") && !this.slamShakeFired) {
      this.slamShakeFired = true;
      this.scene.cameras.main.shake(220, 0.0085);
    }

    // Combat VFX: Royal Sceptre arc
    const showArc = this.state === "melee_attack";
    this.sceptreArc.setVisible(showArc);
    if (showArc) {
      this.sceptreArc
        .setPosition(this.x + this.facing * 52, this.y - 92)
        .setScale(this.facing, 1)
        .setAlpha(0.75);
    }

    // Combat VFX: Royal Cataclysm landing target marker
    const showLanding =
      (this.state === "leap_attack" || (this.state === "attack_windup" && this.attackKind === "royal_cataclysm")) &&
      this.targetLandingX !== undefined;
    this.landingMarker.setVisible(showLanding);
    if (showLanding && this.targetLandingX !== undefined) {
      const p = 0.88 + Math.sin(time * 0.02) * 0.14;
      this.landingMarker.setPosition(this.targetLandingX, ARENA_FLOOR_Y + 2).setScale(p);
    }

    // Combat VFX: Royal Cataclysm expanding floor shockwave
    const showShock = this.state === "slam" && this.shockwaveRadius !== undefined;
    this.shockwaveRing.setVisible(showShock);
    if (showShock && this.shockwaveRadius !== undefined) {
      const sx = this.shockwaveX ?? this.x;
      this.shockwaveRing
        .setPosition(sx, ARENA_FLOOR_Y - 10)
        .setDisplaySize(this.shockwaveRadius * 2, Math.max(28, this.shockwaveRadius * 0.24))
        .setAlpha(clamp(1 - this.shockwaveRadius / 420, 0.2, 0.95));
    }

    // Combat VFX: Echo Overload Burst expanding circular turquoise ring
    const showOverload =
      (this.state === "overload_attack" && this.overloadRadius !== undefined) ||
      (this.state === "attack_windup" && this.attackKind === "echo_overload_burst");
    this.overloadRing.setVisible(showOverload);
    if (showOverload) {
      const r = this.state === "overload_attack" ? (this.overloadRadius ?? 40) : 55 + Math.sin(time * 0.025) * 14;
      this.overloadRing
        .setPosition(this.x, this.y - 92)
        .setRadius(r)
        .setAlpha(this.state === "overload_attack" ? clamp(1 - r / 410, 0.25, 0.95) : 0.45);
    }

    // Combat VFX: Thunder Summon marks & lightning columns
    for (let i = 0; i < 3; i++) {
      const ts = this.thunderStrikes[i];
      if (!ts) {
        this.thunderMarks[i].setVisible(false);
        this.thunderBeams[i].setVisible(false);
        this.thunderCores[i].setVisible(false);
        continue;
      }
      const isStrike = ts.phase === "strike" || this.state === "thunder_attack";
      this.thunderMarks[i]
        .setVisible(true)
        .setPosition(ts.x, ts.y + 2)
        .setScale(isStrike ? 1.25 : 0.85 + Math.sin(time * 0.028 + i) * 0.16);
      this.thunderBeams[i]
        .setVisible(isStrike)
        .setPosition(ts.x, ts.y - 240)
        .setAlpha(0.32 + Math.sin(time * 0.06 + i) * 0.14);
      this.thunderCores[i]
        .setVisible(isStrike)
        .setPosition(ts.x + (Math.sin(time * 0.09 + i) * 6), ts.y - 240);
    }

    // Combat VFX: Summoning portals
    for (let i = 0; i < 3; i++) {
      const sp = this.summonPortals[i];
      if (!sp) {
        this.portalRings[i].setVisible(false);
        this.portalCores[i].setVisible(false);
        continue;
      }
      const scale = sp.phase === "open" ? 1.15 + Math.sin(time * 0.02) * 0.12 : 0.72 + Math.sin(time * 0.015) * 0.12;
      this.portalRings[i].setVisible(true).setPosition(sp.x, sp.y).setScale(scale);
      this.portalCores[i].setVisible(true).setPosition(sp.x, sp.y).setScale(scale * 0.85);
    }

    this.syncMinions(time, deltaMs);
    this.syncProjectiles();
  }

  private pickBossFrame(time: number): string {
    switch (this.state) {
      case "dormant":
        return "turn_front";
      case "entrance":
        return this.frameTimerMs < 700 ? "turn_front" : this.frameTimerMs < 1550 ? "pose_overload" : "land_3";
      case "phase_transition":
        return Math.floor(this.frameTimerMs / 240) % 2 === 0 ? "pose_overload" : "thunder_3";
      case "staggered":
        return "land_0";
      case "recovery":
        return this.frameTimerMs < 240 ? "land_1" : "land_3";
      case "idle": {
        if (Math.abs(this.vx) > 20) {
          const idx = Math.floor(time / 115) % 6;
          return `walk_${idx}`;
        }
        return Math.floor(time / 650) % 2 === 0 ? "land_3" : "turn_3q";
      }
      case "attack_windup": {
        if (this.attackKind === "thunder_summon") {
          return this.frameTimerMs < 260 ? "thunder_1" : "thunder_2";
        }
        if (this.attackKind === "royal_sceptre_strike") return "melee_1";
        if (this.attackKind === "frenzied_charge") return "pose_charge";
        if (this.attackKind === "sunfire_spin") return "spin_1";
        if (this.attackKind === "royal_cataclysm") return "jump_0";
        if (this.attackKind === "echo_overload_burst") return "land_2";
        return "melee_0";
      }
      case "melee_attack": {
        const idx = Math.min(5, Math.floor(this.frameTimerMs / 72));
        return `melee_${idx}`;
      }
      case "charge_attack": {
        const idx = Math.floor(this.frameTimerMs / 75) % 6;
        return `run_${idx}`;
      }
      case "thunder_attack": {
        const idx = Math.min(5, 3 + Math.floor(this.frameTimerMs / 130));
        return `thunder_${idx}`;
      }
      case "spin_attack": {
        const idx = 2 + (Math.floor(this.frameTimerMs / 75) % 2);
        return `spin_${idx}`;
      }
      case "leap_attack": {
        const idx = Math.min(5, 1 + Math.floor(this.frameTimerMs / 135));
        return `jump_${idx}`;
      }
      case "slam": {
        const idx = Math.min(3, Math.floor(this.frameTimerMs / 150));
        return `land_${idx}`;
      }
      case "overload_attack":
        return "pose_overload";
      case "summon_windup":
        return "thunder_2";
      case "summoning":
        return "thunder_3";
      default:
        return "turn_front";
    }
  }

  private syncMinions(time: number, deltaMs: number): void {
    const activeIds = new Set<string>();
    for (const m of this.minions) {
      activeIds.add(m.id);
      let vis = this.minionVisuals.get(m.id);
      if (!vis) {
        const isGlider = m.kind === "echo_glider";
        const shadow = this.scene.add
          .ellipse(m.x, ARENA_FLOOR_Y + 3, isGlider ? 52 : 58, 14, 0x05030a, 0.48)
          .setDepth(8.75);
        const sprite = this.scene.add
          .sprite(
            m.x,
            m.y,
            isGlider ? ECHO_GLIDER_ATLAS_KEY : EMBER_STALKER_ATLAS_KEY,
            isGlider ? "fly_0" : "run_0"
          )
          .setOrigin(0.5, isGlider ? 0.5 : 0.92)
          .setDisplaySize(isGlider ? 96 : 92, isGlider ? 86 : 82)
          .setDepth(9.38);
        const hpBg = this.scene.add
          .rectangle(m.x, m.y - 54, 48, 5, 0x090b12, 0.85)
          .setDepth(9.45);
        const hpFill = this.scene.add
          .rectangle(m.x - 23, m.y - 54, 46, 3, isGlider ? 0x38bdf8 : 0xf59e0b, 0.95)
          .setOrigin(0, 0.5)
          .setDepth(9.46);
        vis = {
          sprite,
          shadow,
          hpBg,
          hpFill,
          kind: m.kind,
          lastHitSeq: m.hitSeq,
          flashMs: 0,
          animTimerMs: 0,
        };
        this.minionVisuals.set(m.id, vis);
      }

      vis.animTimerMs += deltaMs;
      if (m.hitSeq > vis.lastHitSeq) {
        vis.lastHitSeq = m.hitSeq;
        vis.flashMs = 140;
      }
      if (vis.flashMs > 0) vis.flashMs = Math.max(0, vis.flashMs - deltaMs);

      vis.sprite.setPosition(m.x, m.y).setFlipX(m.facing < 0);
      vis.shadow.setPosition(m.x, ARENA_FLOOR_Y + 3);
      const hpY = m.kind === "echo_glider" ? m.y - 50 : m.y - 84;
      const showHp = m.state !== "defeated" && m.hp < m.maxHp;
      vis.hpBg.setVisible(showHp).setPosition(m.x, hpY);
      vis.hpFill
        .setVisible(showHp)
        .setPosition(m.x - 23, hpY)
        .setSize(Math.max(1, 46 * (m.hp / Math.max(1, m.maxHp))), 3);

      // Pick minion animation frame
      let frame = "fly_0";
      if (m.kind === "echo_glider") {
        if (m.state === "defeated") frame = "defeated";
        else if (m.state === "dive_windup") frame = "dive_windup";
        else if (m.state === "dive_attack") frame = "dive_bomb";
        else if (m.state === "spit_windup") frame = "attack_0";
        else if (m.state === "spit_attack") frame = "attack_2";
        else frame = `fly_${Math.floor(time / 100) % 6}`;
      } else {
        if (m.state === "defeated") frame = "defeated";
        else if (m.state === "melee_windup") frame = "attack_1";
        else if (m.state === "melee_attack") frame = `attack_${2 + (Math.floor(time / 85) % 3)}`;
        else if (m.state === "idle") frame = "combat_ready";
        else frame = `run_${Math.floor(time / 90) % 6}`;
      }
      if (vis.sprite.frame.name !== frame) {
        vis.sprite.setFrame(frame);
      }

      if (m.state === "defeated") {
        vis.sprite.setAlpha(0.65);
        vis.sprite.clearTint();
      } else if (vis.flashMs > 0) {
        vis.sprite.setAlpha(1).setTintFill(0xe0f2fe);
      } else {
        vis.sprite.setAlpha(1).clearTint();
      }
    }

    for (const [id, vis] of this.minionVisuals.entries()) {
      if (!activeIds.has(id)) {
        vis.sprite.destroy();
        vis.shadow.destroy();
        vis.hpBg.destroy();
        vis.hpFill.destroy();
        this.minionVisuals.delete(id);
      }
    }
  }

  private syncProjectiles(): void {
    const activeIds = new Set<string>();
    for (const pr of this.projectiles) {
      activeIds.add(pr.id);
      let sp = this.projectileSprites.get(pr.id);
      if (!sp) {
        sp = this.scene.add
          .circle(pr.x, pr.y, pr.radius, 0x38bdf8, 0.88)
          .setStrokeStyle(3, 0xe0f2fe, 0.95)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(9.55);
        this.projectileSprites.set(pr.id, sp);
      }
      sp.setPosition(pr.x, pr.y);
    }
    for (const [id, sp] of this.projectileSprites.entries()) {
      if (!activeIds.has(id)) {
        sp.destroy();
        this.projectileSprites.delete(id);
      }
    }
  }

  private hideAllCombatVfx(): void {
    this.landingMarker.setVisible(false);
    this.shockwaveRing.setVisible(false);
    this.overloadRing.setVisible(false);
    this.sceptreArc.setVisible(false);
    for (let i = 0; i < 3; i++) {
      this.thunderMarks[i].setVisible(false);
      this.thunderBeams[i].setVisible(false);
      this.thunderCores[i].setVisible(false);
      this.portalRings[i].setVisible(false);
      this.portalCores[i].setVisible(false);
    }
  }

  public destroy(): void {
    this.sprite.destroy();
    this.shadow.destroy();
    this.auraGlow.destroy();
    this.coreGlow.destroy();
    this.landingMarker.destroy();
    this.shockwaveRing.destroy();
    this.overloadRing.destroy();
    this.sceptreArc.destroy();
    this.westBarrier.destroy();
    this.eastBarrier.destroy();
    this.westBarrierGlow.destroy();
    this.eastBarrierGlow.destroy();
    for (let i = 0; i < 3; i++) {
      this.thunderMarks[i].destroy();
      this.thunderBeams[i].destroy();
      this.thunderCores[i].destroy();
      this.portalRings[i].destroy();
      this.portalCores[i].destroy();
    }
    for (const p of this.sparkPool) p.destroy();
    for (const vis of this.minionVisuals.values()) {
      vis.sprite.destroy();
      vis.shadow.destroy();
      vis.hpBg.destroy();
      vis.hpFill.destroy();
    }
    this.minionVisuals.clear();
    for (const sp of this.projectileSprites.values()) sp.destroy();
    this.projectileSprites.clear();
  }
}
