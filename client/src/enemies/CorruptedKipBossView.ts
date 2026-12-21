import Phaser from "phaser";
import { SoundEngine } from "../audio/SoundEngine";
import type {
  BossAttackKind,
  BossStateName,
  SyncedBossProjectile,
  SyncedBossSnapshot,
} from "../network/GameplaySync";

export const CORRUPTED_KIP_BOSS_ATLAS_KEY = "boss-corrupted-kip";

const ARENA_MIN_X = 4230;
const ARENA_MAX_X = 6100;
const ARENA_FLOOR_Y = 920;
const ARENA_CENTER_X = 5175;
const ARENA_TRIGGER_MIN_X = 4260;
const BOSS_MAX_HP = 60;

const LOCAL_ARENA_SURFACES = [
  { id: "floor", left: 4180, right: 6152, top: 920, bottom: 1360 },
  { id: "west_low", left: 4230, right: 4430, top: 740, bottom: 768 },
  { id: "west_high", left: 4280, right: 4450, top: 565, bottom: 591 },
  { id: "east_low", left: 5780, right: 5980, top: 740, bottom: 768 },
  { id: "east_high", left: 5750, right: 5920, top: 565, bottom: 591 },
];

export interface LocalBossPlayerState {
  id: string;
  x: number;
  y: number;
}

export interface LocalBossHitResult {
  playerId: string;
  halfHeartsCost: number;
  source: string;
  knockbackDir: -1 | 1;
}

/**
 * Renders and animates THE CORRUPTED KIP (THE VOID STALKER) in Stage 04's
 * Bloomwarden Arena, supporting both authoritative Online Co-op snapshots and
 * a self-contained Local 2P Test simulation.
 */
export class CorruptedKipBossView {
  private readonly sprite: Phaser.GameObjects.Sprite;
  private readonly shadow: Phaser.GameObjects.Ellipse;
  private readonly auraGlow: Phaser.GameObjects.Ellipse;
  private readonly landingMarker: Phaser.GameObjects.Ellipse;
  private readonly shockwaveRing: Phaser.GameObjects.Ellipse;
  private readonly bladeArc: Phaser.GameObjects.Arc;
  private readonly projectileSprites = new Map<string, Phaser.GameObjects.Sprite>();
  private readonly emberPool: Phaser.GameObjects.Arc[] = [];
  private readonly emberStates: Array<{ active: boolean; vx: number; vy: number; life: number; maxLife: number }> = [];

  private state: BossStateName = "dormant";
  private attackKind: BossAttackKind = "none";
  private phase: 1 | 2 | 3 = 1;
  private hp = BOSS_MAX_HP;
  private maxHp = BOSS_MAX_HP;
  private x = ARENA_CENTER_X;
  private y = ARENA_FLOOR_Y;
  private vx = 0;
  private facing: -1 | 1 = -1;
  private targetLandingX: number | undefined;
  private targetLandingY: number | undefined;
  private shockwaveX: number | undefined;
  private shockwaveRadius: number | undefined;
  private lastHitSeq = 0;
  private lastAttackSeq = 0;
  private lastState: BossStateName = "dormant";
  private lastPhase: 1 | 2 | 3 = 1;
  private projectiles: SyncedBossProjectile[] = [];

  private frameTimerMs = 0;
  private flashTimerMs = 0;
  private emberSpawnTimerMs = 0;
  private slamShakeFired = false;
  private entranceBurstFired = false;
  private defeatDissipateAlpha = 1;

  // Local 2P Test AI state
  private localTimerMs = 0;
  private localCooldownMs = 0;
  private localEmberCooldownMs = 0;
  private localInvulnMs = 0;
  private localStaggerHits = 0;
  private localStaggerImmunityMs = 0;
  private localComboStep = 0;
  private localLastAttack: BossAttackKind = "none";
  private localLeapStartX = ARENA_CENTER_X;
  private localLeapStartY = ARENA_FLOOR_Y;
  private localLeapDurationMs = 680;
  private localCurrentSurface = LOCAL_ARENA_SURFACES[0];
  private localLandingSurface = LOCAL_ARENA_SURFACES[0];
  private localProjSeq = 0;
  private readonly localProjLifeMs = new Map<string, number>();
  private localHurtCooldowns = new Map<string, number>();

  constructor(private readonly scene: Phaser.Scene, alreadyDefeated = false) {
    this.shadow = scene.add
      .ellipse(ARENA_CENTER_X, ARENA_FLOOR_Y + 2, 158, 28, 0x05050a, 0.56)
      .setDepth(8.7)
      .setVisible(false);

    this.auraGlow = scene.add
      .ellipse(ARENA_CENTER_X, ARENA_FLOOR_Y - 74, 176, 148, 0xef4444, 0.16)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(8.9)
      .setVisible(false);

    this.landingMarker = scene.add
      .ellipse(ARENA_CENTER_X, ARENA_FLOOR_Y + 1, 168, 32, 0xef4444, 0.32)
      .setStrokeStyle(2, 0xfca5a5, 0.85)
      .setDepth(8.85)
      .setVisible(false);

    this.shockwaveRing = scene.add
      .ellipse(ARENA_CENTER_X, ARENA_FLOOR_Y - 6, 80, 26, 0xef4444, 0.14)
      .setStrokeStyle(3, 0xf87171, 0.9)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(9.4)
      .setVisible(false);

    this.bladeArc = scene.add
      .arc(ARENA_CENTER_X, ARENA_FLOOR_Y - 65, 120, -65, 55, false, 0xef4444, 0.35)
      .setStrokeStyle(4, 0xfca5a5, 0.9)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(9.5)
      .setVisible(false);

    this.sprite = scene.add
      .sprite(ARENA_CENTER_X, ARENA_FLOOR_Y, CORRUPTED_KIP_BOSS_ATLAS_KEY, "turn_front")
      .setOrigin(0.5, 1)
      .setDisplaySize(265, 200)
      .setDepth(9.3)
      .setVisible(false);

    // Pre-allocate small reusable ember particle pool (zero per-frame allocations)
    for (let i = 0; i < 18; i++) {
      const arc = scene.add
        .circle(ARENA_CENTER_X, ARENA_FLOOR_Y - 30, 3.2, i % 2 === 0 ? 0xf87171 : 0xfb923c, 0.85)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(9.45)
        .setVisible(false);
      this.emberPool.push(arc);
      this.emberStates.push({ active: false, vx: 0, vy: 0, life: 0, maxLife: 450 });
    }

    if (alreadyDefeated) {
      this.hp = 0;
      this.state = "defeated";
      this.defeatDissipateAlpha = 0;
    }
  }

  public getSnapshot(): SyncedBossSnapshot {
    return {
      id: "boss_r4_corrupted_kip",
      name: "THE CORRUPTED KIP",
      title: "THE VOID STALKER",
      x: this.x,
      y: this.y,
      vx: this.vx,
      vy: 0,
      facing: this.facing,
      hp: this.hp,
      maxHp: this.maxHp,
      phase: this.phase,
      state: this.state,
      attackKind: this.attackKind,
      stateTimerMs: this.localTimerMs,
      targetLandingX: this.targetLandingX,
      targetLandingY: ARENA_FLOOR_Y,
      shockwaveX: this.shockwaveX,
      shockwaveRadius: this.shockwaveRadius,
      hitSeq: this.lastHitSeq,
      attackSeq: this.lastAttackSeq,
      vulnerable: this.state === "idle" || this.state === "recovery" || this.state === "staggered",
      projectiles: this.projectiles,
    };
  }

  public applySnapshot(snap: SyncedBossSnapshot): void {
    this.x = snap.x;
    this.y = snap.y;
    this.vx = snap.vx;
    this.facing = snap.facing;
    this.hp = snap.hp;
    this.maxHp = snap.maxHp;
    this.phase = snap.phase;
    this.attackKind = snap.attackKind;
    this.targetLandingX = snap.targetLandingX;
    this.targetLandingY = snap.targetLandingY;
    this.shockwaveX = snap.shockwaveX;
    this.shockwaveRadius = snap.shockwaveRadius;
    this.projectiles = snap.projectiles ?? [];

    if (snap.hitSeq > this.lastHitSeq) {
      this.lastHitSeq = snap.hitSeq;
      this.flashTimerMs = 150;
      SoundEngine.playBossCue("hit");
      this.spawnEmberBurst(this.x, this.y - 52, 5);
    }

    if (snap.phase !== this.lastPhase) {
      this.lastPhase = snap.phase;
      SoundEngine.playBossCue("phase");
      this.spawnEmberBurst(this.x, this.y - 54, 10);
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
      this.entranceBurstFired = false;
      SoundEngine.playBossCue("entrance");
    } else if (next === "attack_windup" || next === "projectile_charge") {
      SoundEngine.playBossCue("windup");
    } else if (next === "cleave") {
      SoundEngine.playBossCue("cleave");
    } else if (next === "slam") {
      this.slamShakeFired = false;
      SoundEngine.playBossCue("slam");
    } else if (next === "projectile_release") {
      SoundEngine.playBossCue("projectile");
    } else if (next === "defeated" && prev !== "defeated") {
      SoundEngine.playBossCue("defeat");
      this.spawnEmberBurst(this.x, this.y - 50, 12);
    }
  }

  public isDefeated(): boolean {
    return this.state === "defeated";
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
    this.localInvulnMs = 190;
    this.lastHitSeq += 1;
    this.flashTimerMs = 150;
    this.hp = Math.max(0, this.hp - damage);
    SoundEngine.playBossCue("hit");
    this.spawnEmberBurst(this.x, this.y - 52, 5);

    if (this.hp <= 0) {
      this.hp = 0;
      this.onStateChanged(this.state, "defeated");
      this.state = "defeated";
      this.lastState = "defeated";
      this.attackKind = "none";
      this.vx = 0;
      this.projectiles = [];
      this.shockwaveRadius = undefined;
      this.targetLandingX = undefined;
      return { accepted: true, defeatedNow: true };
    }

    if (this.phase === 1 && this.hp <= 39) {
      this.phase = 2;
      this.lastPhase = 2;
      this.onStateChanged(this.state, "phase_transition");
      this.state = "phase_transition";
      this.lastState = "phase_transition";
      this.localTimerMs = 1500;
      this.vx = 0;
      this.y = ARENA_FLOOR_Y;
      this.projectiles = [];
      SoundEngine.playBossCue("phase");
      return { accepted: true, defeatedNow: false };
    }
    if (this.phase === 2 && this.hp <= 18) {
      this.phase = 3;
      this.lastPhase = 3;
      this.onStateChanged(this.state, "phase_transition");
      this.state = "phase_transition";
      this.lastState = "phase_transition";
      this.localTimerMs = 1300;
      this.vx = 0;
      this.y = ARENA_FLOOR_Y;
      this.projectiles = [];
      SoundEngine.playBossCue("phase");
      return { accepted: true, defeatedNow: false };
    }

    if ((this.state === "recovery" || this.state === "idle") && this.localStaggerImmunityMs <= 0) {
      this.localStaggerHits += 1;
      if (this.localStaggerHits >= 3) {
        this.localStaggerHits = 0;
        this.localStaggerImmunityMs = 5200;
        this.state = "staggered";
        this.lastState = "staggered";
        this.localTimerMs = 1100;
        this.vx = attackerX <= this.x ? 45 : -45;
      }
    }
    return { accepted: true, defeatedNow: false };
  }

  public resetLocalForRetry(): void {
    if (this.state === "defeated") return;
    this.x = ARENA_CENTER_X;
    this.y = ARENA_FLOOR_Y;
    this.vx = 0;
    this.facing = -1;
    this.hp = BOSS_MAX_HP;
    this.phase = 1;
    this.lastPhase = 1;
    this.state = "dormant";
    this.lastState = "dormant";
    this.attackKind = "none";
    this.projectiles = [];
    this.targetLandingX = undefined;
    this.targetLandingY = undefined;
    this.shockwaveRadius = undefined;
    this.defeatDissipateAlpha = 1;
    this.localCurrentSurface = LOCAL_ARENA_SURFACES[0];
    this.localLandingSurface = LOCAL_ARENA_SURFACES[0];
    this.localEmberCooldownMs = 0;
    this.localProjLifeMs.clear();
  }

  public stepLocal(deltaMs: number, players: LocalBossPlayerState[]): LocalBossHitResult[] {
    const dt = Math.min(0.05, Math.max(0.001, deltaMs / 1000));
    const hits: LocalBossHitResult[] = [];
    if (this.localInvulnMs > 0) this.localInvulnMs = Math.max(0, this.localInvulnMs - deltaMs);
    if (this.localCooldownMs > 0) this.localCooldownMs = Math.max(0, this.localCooldownMs - deltaMs);
    if (this.localEmberCooldownMs > 0) this.localEmberCooldownMs = Math.max(0, this.localEmberCooldownMs - deltaMs);
    if (this.localStaggerImmunityMs > 0) this.localStaggerImmunityMs = Math.max(0, this.localStaggerImmunityMs - deltaMs);
    for (const [pid, cd] of this.localHurtCooldowns.entries()) {
      if (cd > deltaMs) this.localHurtCooldowns.set(pid, cd - deltaMs);
      else this.localHurtCooldowns.delete(pid);
    }

    if (this.state === "defeated") return hits;

    // Step projectiles
    const nextProj: SyncedBossProjectile[] = [];
    for (const p of this.projectiles) {
      const life = (this.localProjLifeMs.get(p.id) ?? 0) - deltaMs;
      if (life <= 0) { this.localProjLifeMs.delete(p.id); continue; }
      this.localProjLifeMs.set(p.id, life);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.x <= ARENA_MIN_X - 20 || p.x >= ARENA_MAX_X + 20 || p.y <= 55 || p.y >= ARENA_FLOOR_Y + 12) {
        this.localProjLifeMs.delete(p.id);
        continue;
      }
      let hitPlatform = false;
      for (let i = 1; i < LOCAL_ARENA_SURFACES.length; i++) {
        const s = LOCAL_ARENA_SURFACES[i];
        if (p.x >= s.left && p.x <= s.right && p.y + p.radius * 0.5 >= s.top && p.y - p.radius * 0.5 <= s.bottom) {
          hitPlatform = true;
          break;
        }
      }
      if (hitPlatform) { this.localProjLifeMs.delete(p.id); continue; }
      let hit = false;
      for (const pl of players) {
        if (this.localHurtCooldowns.has(pl.id)) continue;
        const dx = pl.x - p.x;
        const dy = pl.y - 32 - p.y;
        if (dx * dx + dy * dy <= (p.radius + 22) * (p.radius + 22)) {
          this.localHurtCooldowns.set(pl.id, 1150);
          hits.push({ playerId: pl.id, halfHeartsCost: 1, source: "Corrupted Kip Ember Rend", knockbackDir: p.vx >= 0 ? 1 : -1 });
          hit = true;
          break;
        }
      }
      if (hit) this.localProjLifeMs.delete(p.id);
      else nextProj.push(p);
    }
    this.projectiles = nextProj;

    if (this.state === "dormant") {
      if (players.length > 0 && players.every((p) => p.x >= ARENA_TRIGGER_MIN_X)) {
        this.onStateChanged("dormant", "entrance");
        this.state = "entrance";
        this.lastState = "entrance";
        this.localTimerMs = 2100;
        this.facing = -1;
      }
      return hits;
    }

    this.localTimerMs = Math.max(0, this.localTimerMs - deltaMs);
    const pickClosest = () => {
      const pool = players.filter((p) => p.x >= 4170);
      const list = pool.length > 0 ? pool : players;
      if (list.length === 0) return null;
      return list.reduce((a, b) => (Math.abs(a.x - this.x) <= Math.abs(b.x - this.x) ? a : b));
    };

    const checkBox = (box: { left: number; top: number; width: number; height: number }, dmg: number, src: string) => {
      for (const pl of players) {
        if (this.localHurtCooldowns.has(pl.id)) continue;
        if (
          pl.x - 18 < box.left + box.width &&
          pl.x + 18 > box.left &&
          pl.y - 62 < box.top + box.height &&
          pl.y > box.top
        ) {
          this.localHurtCooldowns.set(pl.id, 1150);
          hits.push({ playerId: pl.id, halfHeartsCost: dmg, source: src, knockbackDir: pl.x >= this.x ? 1 : -1 });
        }
      }
    };

    switch (this.state) {
      case "entrance":
      case "phase_transition":
        if (this.localTimerMs <= 0) {
          this.state = "idle";
          this.lastState = "idle";
          this.localTimerMs = 500;
        }
        break;
      case "staggered":
        this.x = Math.max(ARENA_MIN_X, Math.min(ARENA_MAX_X, this.x + this.vx * dt));
        this.vx *= 0.88;
        if (this.localTimerMs <= 0) {
          this.vx = 0;
          this.state = "idle";
          this.lastState = "idle";
          this.localTimerMs = this.phase === 3 ? 440 : this.phase === 2 ? 640 : 840;
        }
        break;
      case "idle": {
        const t = pickClosest();
        if (t) this.facing = t.x >= this.x ? 1 : -1;
        if (this.localTimerMs <= 0 && this.localCooldownMs <= 0 && t) {
          const findSurf = (px: number, py: number) => {
            let best = LOCAL_ARENA_SURFACES[0];
            let bestS = Infinity;
            for (const s of LOCAL_ARENA_SURFACES) {
              if (px >= s.left - 12 && px <= s.right + 12 && py <= s.top + 28) {
                const sc = Math.abs(py - s.top);
                if (sc < bestS) { bestS = sc; best = s; }
              }
            }
            return best;
          };
          const targetSurf = findSurf(t.x, t.y);
          const sameSurf = this.localCurrentSurface.id === targetSurf.id && Math.abs(this.y - t.y) <= 55;
          const dist = Math.hypot(t.x - this.x, t.y - this.y);
          const canEmber = this.localEmberCooldownMs <= 0 && this.localLastAttack !== "ember_rend";
          const pool: BossAttackKind[] = [];
          if (dist <= 180) {
            if (sameSurf) {
              pool.push("crimson_cleave", "crimson_cleave", "falling_ruin");
              if (this.phase >= 2) pool.push("predators_fury");
            } else {
              pool.push("falling_ruin", "falling_ruin");
              if (canEmber) pool.push("ember_rend");
            }
          } else if (dist <= 420) {
            if (sameSurf) {
              pool.push("void_stalk", "void_stalk", "falling_ruin");
              if (canEmber) pool.push("ember_rend", "ember_rend");
              if (this.phase >= 2) pool.push("predators_fury");
            } else {
              pool.push("falling_ruin", "falling_ruin");
              if (canEmber) pool.push("ember_rend", "ember_rend");
              if (this.phase >= 2) pool.push("predators_fury");
            }
          } else {
            if (canEmber) {
              pool.push("ember_rend", "ember_rend", "ember_rend", "void_stalk");
            } else {
              pool.push(sameSurf ? "void_stalk" : "falling_ruin", "falling_ruin");
              if (this.phase >= 2) pool.push("predators_fury");
            }
          }
          const filtered = pool.filter((c) => c !== this.localLastAttack);
          const chosen = (filtered.length > 0 ? filtered : pool)[Math.floor(Math.random() * (filtered.length || pool.length))];
          this.localLastAttack = chosen;
          this.attackKind = chosen;
          this.localComboStep = 0;
          if (chosen === "ember_rend") {
            this.localEmberCooldownMs = this.phase === 3 ? 1900 : 2400;
            this.onStateChanged(this.state, "projectile_charge");
            this.state = "projectile_charge";
            this.localTimerMs = this.phase === 3 ? 620 : 720;
          } else if (chosen === "falling_ruin") {
            this.onStateChanged(this.state, "attack_windup");
            this.state = "attack_windup";
            this.localTimerMs = 480;
            this.localLandingSurface = targetSurf;
            const minX = targetSurf.id === "floor" ? ARENA_MIN_X : targetSurf.left + 28;
            const maxX = targetSurf.id === "floor" ? ARENA_MAX_X : targetSurf.right - 28;
            this.targetLandingX = Math.max(minX, Math.min(maxX, t.x));
            this.targetLandingY = targetSurf.top;
          } else {
            this.onStateChanged(this.state, "attack_windup");
            this.state = "attack_windup";
            this.localTimerMs = 500;
          }
          this.lastState = this.state;
        }
        break;
      }
      case "attack_windup":
        if (this.localTimerMs <= 0) {
          if (this.attackKind === "void_stalk" || (this.attackKind === "predators_fury" && this.localComboStep === 0)) {
            this.state = "stalking";
            this.vx = this.facing * (this.phase === 3 ? 520 : 460);
            this.localTimerMs = this.attackKind === "predators_fury" ? 680 : 920;
          } else if (
            this.attackKind === "falling_ruin" ||
            (this.attackKind === "predators_fury" && this.localComboStep === 1 && this.targetLandingY !== undefined && Math.abs(this.targetLandingY - this.y) > 35)
          ) {
            this.localLeapStartX = this.x;
            this.localLeapStartY = this.y;
            this.localLeapDurationMs = this.phase === 3 ? 620 : 680;
            this.state = "leap";
            this.localTimerMs = this.localLeapDurationMs;
          } else if (this.attackKind === "crimson_cleave" || (this.attackKind === "predators_fury" && this.localComboStep === 1)) {
            this.onStateChanged(this.state, "cleave");
            this.state = "cleave";
            this.localTimerMs = 320;
          }
          this.lastState = this.state;
        }
        break;
      case "stalking": {
        const minX = this.localCurrentSurface.id === "floor" ? ARENA_MIN_X : this.localCurrentSurface.left + 28;
        const maxX = this.localCurrentSurface.id === "floor" ? ARENA_MAX_X : this.localCurrentSurface.right - 28;
        this.x += this.vx * dt;
        const wall = this.x <= minX || this.x >= maxX;
        this.x = Math.max(minX, Math.min(maxX, this.x));
        checkBox({ left: this.x - 70, top: this.y - 106, width: 140, height: 102 }, 1, "Corrupted Kip Void Stalk");
        if (wall || this.localTimerMs <= 0) {
          this.vx = 0;
          if (this.attackKind === "predators_fury" && this.localComboStep === 0) {
            this.localComboStep = 1;
            const t = pickClosest();
            if (t) {
              this.facing = t.x >= this.x ? 1 : -1;
              let destSurf = LOCAL_ARENA_SURFACES[0];
              let bestS = Infinity;
              for (const s of LOCAL_ARENA_SURFACES) {
                if (t.x >= s.left - 12 && t.x <= s.right + 12 && t.y <= s.top + 28) {
                  const sc = Math.abs(t.y - s.top);
                  if (sc < bestS) { bestS = sc; destSurf = s; }
                }
              }
              if (destSurf.id !== this.localCurrentSurface.id || Math.abs(t.x - this.x) > 165) {
                this.localLandingSurface = destSurf;
                const dMin = destSurf.id === "floor" ? ARENA_MIN_X : destSurf.left + 28;
                const dMax = destSurf.id === "floor" ? ARENA_MAX_X : destSurf.right - 28;
                this.targetLandingX = Math.max(dMin, Math.min(dMax, t.x));
                this.targetLandingY = destSurf.top;
              }
            }
            this.state = "attack_windup";
            this.lastState = "attack_windup";
            this.localTimerMs = 340;
          } else {
            this.state = "recovery";
            this.lastState = "recovery";
            this.localTimerMs = this.attackKind === "predators_fury" ? 950 : 650;
            this.localCooldownMs = this.phase === 3 ? 380 : 520;
          }
        }
        break;
      }
      case "cleave": {
        const reach = 195;
        checkBox({ left: this.facing > 0 ? this.x - 20 : this.x - reach, top: this.y - 115, width: reach + 20, height: 105 }, 2, "Corrupted Kip Crimson Cleave");
        if (this.localTimerMs <= 0) {
          this.state = "recovery";
          this.lastState = "recovery";
          this.localTimerMs = this.attackKind === "predators_fury" ? 950 : 620;
          this.localCooldownMs = this.phase === 3 ? 380 : 520;
        }
        break;
      }
      case "leap": {
        const t = Math.max(0, Math.min(1, (this.localLeapDurationMs - this.localTimerMs) / this.localLeapDurationMs));
        const destX = this.targetLandingX ?? this.x;
        const destY = this.targetLandingY ?? ARENA_FLOOR_Y;
        this.x = Math.max(ARENA_MIN_X, Math.min(ARENA_MAX_X, this.localLeapStartX + (destX - this.localLeapStartX) * t));
        const linearY = this.localLeapStartY + (destY - this.localLeapStartY) * t;
        const arcBoost = 210 + Math.abs(destY - this.localLeapStartY) * 0.25;
        this.y = linearY - Math.sin(t * Math.PI) * arcBoost;
        if (this.localTimerMs <= 0) {
          this.localCurrentSurface = this.localLandingSurface;
          this.y = destY;
          this.onStateChanged(this.state, "slam");
          this.state = "slam";
          this.lastState = "slam";
          this.localTimerMs = 400;
          this.shockwaveX = this.x;
          this.shockwaveRadius = 28;
        }
        break;
      }
      case "slam": {
        const surfY = this.localCurrentSurface.top;
        this.y = surfY;
        const maxWave = this.phase === 3 ? 235 : 210;
        const elapsed = 400 - this.localTimerMs;
        this.shockwaveRadius = 28 + (maxWave - 28) * Math.min(1, elapsed / 320);
        if (elapsed < 160) {
          checkBox({ left: this.x - 92, top: surfY - 118, width: 184, height: 118 }, 2, "Corrupted Kip Falling Ruin");
        }
        const waveR = this.shockwaveRadius ?? 0;
        const waveLeft = Math.max(this.localCurrentSurface.left, (this.shockwaveX ?? this.x) - waveR);
        const waveRight = Math.min(this.localCurrentSurface.right, (this.shockwaveX ?? this.x) + waveR);
        checkBox({ left: waveLeft, top: surfY - 34, width: Math.max(0, waveRight - waveLeft), height: 40 }, 1, "Corrupted Kip Shockwave");
        if (this.localTimerMs <= 0) {
          this.shockwaveRadius = undefined;
          this.targetLandingX = undefined;
          this.targetLandingY = undefined;
          this.state = "recovery";
          this.lastState = "recovery";
          this.localTimerMs = 750;
          this.localCooldownMs = this.phase === 3 ? 380 : 520;
        }
        break;
      }
      case "projectile_charge": {
        const t = pickClosest();
        if (t) this.facing = t.x >= this.x ? 1 : -1;
        if (this.localTimerMs <= 0) {
          this.onStateChanged(this.state, "projectile_release");
          this.state = "projectile_release";
          this.lastState = "projectile_release";
          this.localTimerMs = 340;
          this.localProjSeq += 1;
          const projId = `local_kip_ember_${this.localProjSeq}`;
          const speed = this.phase === 3 ? 580 : 520;
          const sx = this.x + this.facing * 82;
          const sy = this.y - 64;
          let vx = this.facing * speed;
          let vy = 0;
          if (t) {
            const dx = t.x - sx;
            const dy = (t.y - 38) - sy;
            const len = Math.hypot(dx, dy);
            if (len > 20) {
              vx = (dx / len) * speed;
              vy = (dy / len) * speed;
            }
          }
          this.localProjLifeMs.set(projId, 2600);
          this.projectiles.push({
            id: projId,
            x: sx,
            y: sy,
            vx,
            vy,
            radius: 22,
          });
        }
        break;
      }
      case "projectile_release":
        if (this.localTimerMs <= 0) {
          this.state = "recovery";
          this.lastState = "recovery";
          this.localTimerMs = 640;
          this.localCooldownMs = this.phase === 3 ? 380 : 520;
        }
        break;
      case "recovery":
        if (this.localTimerMs <= 0) {
          this.attackKind = "none";
          this.state = "idle";
          this.lastState = "idle";
          this.localTimerMs = this.phase === 3 ? 440 : this.phase === 2 ? 640 : 840;
        }
        break;
    }

    return hits;
  }

  public update(time: number, deltaMs: number): void {
    this.updateEmbers(deltaMs);
    this.syncProjectiles(time);

    if (this.state === "dormant") {
      this.sprite.setVisible(false);
      this.shadow.setVisible(false);
      this.auraGlow.setVisible(false);
      this.landingMarker.setVisible(false);
      this.shockwaveRing.setVisible(false);
      this.bladeArc.setVisible(false);
      return;
    }

    if (this.state === "defeated") {
      this.landingMarker.setVisible(false);
      this.shockwaveRing.setVisible(false);
      this.bladeArc.setVisible(false);
      this.auraGlow.setVisible(false);
      if (this.defeatDissipateAlpha > 0) {
        this.defeatDissipateAlpha = Math.max(0, this.defeatDissipateAlpha - deltaMs / 1100);
        this.sprite
          .setVisible(this.defeatDissipateAlpha > 0.02)
          .setPosition(this.x, this.y)
          .setAlpha(this.defeatDissipateAlpha)
          .setFrame("recovery");
        this.shadow.setVisible(this.defeatDissipateAlpha > 0.05).setAlpha(this.defeatDissipateAlpha * 0.5);
      } else {
        this.sprite.setVisible(false);
        this.shadow.setVisible(false);
      }
      return;
    }

    this.sprite.setVisible(true).setAlpha(1);
    this.shadow.setVisible(true).setAlpha(this.state === "leap" ? 0.28 : 0.56);

    // Art frames face RIGHT by default; flipX = true when facing LEFT (-1)
    this.sprite.setFlipX(this.facing < 0);
    this.sprite.setPosition(this.x, this.y);
    const groundY = this.state === "leap" ? (this.targetLandingY ?? ARENA_FLOOR_Y) : this.y;
    this.shadow.setPosition(this.x, groundY + 2);

    // Hit flash or phase tint
    if (this.flashTimerMs > 0) {
      this.flashTimerMs = Math.max(0, this.flashTimerMs - deltaMs);
      this.sprite.setTintFill(0xffedd5);
    } else if (this.phase === 3) {
      this.sprite.setTint(0xffc7c7);
    } else if (this.phase === 2) {
      this.sprite.setTint(0xffdfdf);
    } else {
      this.sprite.clearTint();
    }

    // Aura & Phase 2-3 embers + blade charge glow
    const isChargingFire = this.state === "projectile_charge";
    const auraAlpha = isChargingFire
      ? 0.34 + Math.sin(time * 0.025) * 0.1
      : this.phase === 3
      ? 0.28 + Math.sin(time * 0.015) * 0.09
      : this.phase === 2
      ? 0.2
      : 0.12;
    this.auraGlow
      .setVisible(true)
      .setPosition(isChargingFire ? this.x + this.facing * 26 : this.x, this.y - 72)
      .setAlpha(auraAlpha)
      .setScale(this.phase === 3 || isChargingFire ? 1.2 : 1.0);

    this.emberSpawnTimerMs -= deltaMs;
    if (this.emberSpawnTimerMs <= 0) {
      this.emberSpawnTimerMs = isChargingFire ? 55 : this.phase === 3 ? 75 : this.phase === 2 ? 120 : 210;
      const ex = isChargingFire ? this.x + this.facing * 62 : this.x - this.facing * 32;
      const ey = isChargingFire ? this.y - 62 : this.y - 38;
      this.spawnEmberBurst(ex, ey, isChargingFire ? 2 : 1);
    }

    // Frame selection
    this.frameTimerMs += deltaMs;
    const frameName = this.resolveFrameName(time);
    if (this.scene.textures.get(CORRUPTED_KIP_BOSS_ATLAS_KEY).has(frameName)) {
      this.sprite.setFrame(frameName);
    }

    // Attack VFX overlays
    if (this.state === "leap" || (this.state === "attack_windup" && this.attackKind === "falling_ruin")) {
      const lx = this.targetLandingX ?? this.x;
      const ly = this.targetLandingY ?? ARENA_FLOOR_Y;
      this.landingMarker
        .setVisible(true)
        .setPosition(lx, ly + 2)
        .setScale(0.92 + Math.sin(time * 0.02) * 0.08);
    } else {
      this.landingMarker.setVisible(false);
    }

    if (this.state === "slam" && this.shockwaveRadius) {
      if (!this.slamShakeFired) {
        this.slamShakeFired = true;
        this.scene.cameras.main.shake(160, 0.005);
        this.spawnEmberBurst(this.x, this.y - 10, 10);
      }
      this.shockwaveRing
        .setVisible(true)
        .setPosition(this.shockwaveX ?? this.x, this.y - 6)
        .setDisplaySize(this.shockwaveRadius * 2, 28)
        .setAlpha(0.75);
    } else {
      this.shockwaveRing.setVisible(false);
    }

    if (this.state === "cleave") {
      this.bladeArc
        .setVisible(true)
        .setPosition(this.x + this.facing * 54, this.y - 65)
        .setScale(this.facing, 1);
    } else {
      this.bladeArc.setVisible(false);
    }

    if (this.state === "entrance" && !this.entranceBurstFired) {
      this.entranceBurstFired = true;
      this.spawnEmberBurst(this.x, this.y - 48, 12);
    }
  }

  private resolveFrameName(time: number): string {
    switch (this.state) {
      case "entrance":
        return Math.floor(time / 220) % 2 === 0 ? "turn_front" : "guard";
      case "idle":
        return "guard";
      case "stalking": {
        const idx = Math.floor(this.frameTimerMs / 85) % 6;
        return `run_${idx}`;
      }
      case "attack_windup":
        return this.attackKind === "falling_ruin" ? "leap_charge" : "cleave_windup";
      case "cleave":
        return "cleave_swing";
      case "leap":
        return "leap_air";
      case "slam":
        return "slam_impact";
      case "projectile_charge":
        return this.frameTimerMs < 240 ? "proj_charge_0" : this.frameTimerMs < 480 ? "proj_charge_1" : "proj_windup";
      case "projectile_release":
        return this.frameTimerMs < 160 ? "proj_slash" : "proj_burst";
      case "phase_transition":
        return Math.floor(time / 160) % 2 === 0 ? "proj_charge_1" : "turn_front";
      case "recovery":
      case "staggered":
      default:
        return "recovery";
    }
  }

  private syncProjectiles(time: number): void {
    const activeIds = new Set(this.projectiles.map((p) => p.id));
    for (const [id, spr] of this.projectileSprites.entries()) {
      if (!activeIds.has(id)) {
        spr.destroy();
        this.projectileSprites.delete(id);
      }
    }
    for (const p of this.projectiles) {
      let spr = this.projectileSprites.get(p.id);
      if (!spr) {
        spr = this.scene.add
          .sprite(p.x, p.y, CORRUPTED_KIP_BOSS_ATLAS_KEY, "fire_projectile")
          .setDisplaySize(96, 68)
          .setDepth(9.55);
        this.projectileSprites.set(p.id, spr);
      }
      spr
        .setPosition(p.x, p.y)
        .setFlipX(p.vx < 0)
        .setRotation(p.vx < 0 ? Math.atan2(-p.vy, -p.vx) : Math.atan2(p.vy, p.vx))
        .setScale(1 + Math.sin(time * 0.03) * 0.07);
      if (Math.random() < 0.45) {
        this.spawnEmberBurst(p.x - Math.sign(p.vx || 1) * 18, p.y, 1);
      }
    }
  }

  private spawnEmberBurst(cx: number, cy: number, count: number): void {
    let spawned = 0;
    for (let i = 0; i < this.emberPool.length && spawned < count; i++) {
      if (this.emberStates[i].active) continue;
      const st = this.emberStates[i];
      st.active = true;
      st.life = 0;
      st.maxLife = 360 + Math.random() * 260;
      st.vx = (Math.random() - 0.5) * 110;
      st.vy = -45 - Math.random() * 85;
      this.emberPool[i]
        .setPosition(cx + (Math.random() - 0.5) * 28, cy + (Math.random() - 0.5) * 20)
        .setAlpha(0.85)
        .setVisible(true);
      spawned++;
    }
  }

  private updateEmbers(deltaMs: number): void {
    const dt = deltaMs / 1000;
    for (let i = 0; i < this.emberPool.length; i++) {
      const st = this.emberStates[i];
      if (!st.active) continue;
      st.life += deltaMs;
      if (st.life >= st.maxLife) {
        st.active = false;
        this.emberPool[i].setVisible(false);
        continue;
      }
      const arc = this.emberPool[i];
      arc.x += st.vx * dt;
      arc.y += st.vy * dt;
      arc.setAlpha(Math.max(0, 1 - st.life / st.maxLife) * 0.85);
    }
  }

  public destroy(): void {
    this.sprite.destroy();
    this.shadow.destroy();
    this.auraGlow.destroy();
    this.landingMarker.destroy();
    this.shockwaveRing.destroy();
    this.bladeArc.destroy();
    for (const spr of this.projectileSprites.values()) {
      spr.destroy();
    }
    this.projectileSprites.clear();
    for (const arc of this.emberPool) {
      arc.destroy();
    }
  }
}
