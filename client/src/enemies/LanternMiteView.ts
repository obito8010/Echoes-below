import Phaser from "phaser";
import type { LevelEnemySpawnSpec, RectBounds } from "../levels/LevelTypes";
import { SHELTER_ASSET_KEYS } from "../levels/ShelterAssetManifest";
import type { SyncedEnemySnapshot } from "../network/GameplaySync";
import type { RoomEnemyView } from "./PebbleTumblerView";

export const LANTERN_MITE_ATLAS_KEY = "enemy-lantern-mite";

/**
 * Renders and animates the Lantern Mite using the extracted original spritesheet,
 * featuring soft radial bioluminescent illumination, 28% enlarged presence, and an
 * agile hit-and-retreat dash pattern without dizzy/confused recovery in combat.
 */
export class LanternMiteView implements RoomEnemyView {
  private readonly sprite: Phaser.GameObjects.Sprite;
  private readonly glow: Phaser.GameObjects.Image | Phaser.GameObjects.Arc;
  private readonly envLight: Phaser.GameObjects.Image | Phaser.GameObjects.Arc;

  private targetX: number;
  private targetY: number;
  private readonly baseY: number;
  private facing: -1 | 1 = 1;
  private animState = "fly";
  private hp: number;
  private readonly maxHp: number;
  private lastHitSeq = 0;
  private lastStompSeq = 0;
  private stompDropMs = 0;
  private defeated = false;
  private defeatTimerMs = 0;
  private flashActive = false;

  private frameTimerMs = 0;
  private frameIdx = 0;
  private trailTimerMs = 0;
  private flashTintTimerMs = 0;
  private simClockMs = 0;

  // Local solo/2P AI state
  private readonly minX: number;
  private readonly maxX: number;
  private readonly speed: number;
  private readonly hitRadius: number;
  private stateTimerMs = 1100;
  private attackCooldownMs = 0;
  private hitInvulnMs = 0;
  private dashVx = 0;
  private dashVy = 0;
  private dashHitApplied = false;
  private readonly baseSize = 94;
  private readonly hollowBloom: boolean;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly spec: LevelEnemySpawnSpec,
    options?: { hollowBloom?: boolean }
  ) {
    this.hollowBloom = Boolean(options?.hollowBloom);
    this.targetX = spec.startX;
    this.targetY = spec.y;
    this.baseY = spec.y;
    this.minX = spec.minX ?? spec.startX - 130;
    this.maxX = spec.maxX ?? spec.startX + 130;
    this.speed = spec.speed ?? 84;
    this.hitRadius = spec.hitRadius ?? 44;
    this.maxHp = spec.maxHp ?? 3;
    this.hp = this.maxHp;

    const hasFxSheet =
      scene.textures.exists(SHELTER_ASSET_KEYS.FX_SHEET) &&
      scene.textures.get(SHELTER_ASSET_KEYS.FX_SHEET).has("fx_cyan_orb");

    if (hasFxSheet) {
      this.envLight = scene.add
        .image(spec.startX, spec.y, SHELTER_ASSET_KEYS.FX_SHEET, "fx_cyan_orb")
        .setDisplaySize(220, 220)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0.14)
        .setDepth(4.4);
      this.glow = scene.add
        .image(spec.startX, spec.y + 6, SHELTER_ASSET_KEYS.FX_SHEET, "fx_amber_orb")
        .setDisplaySize(96, 96)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0.28)
        .setDepth(9.0);
    } else {
      this.envLight = scene.add
        .circle(spec.startX, spec.y, 110, 0x67e8f9, 0.06)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(4.4);
      this.glow = scene.add
        .circle(spec.startX, spec.y + 6, 42, 0xfef08a, 0.14)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(9.0);
    }

    this.sprite = scene.add
      .sprite(spec.startX, spec.y, LANTERN_MITE_ATLAS_KEY, "fly_0")
      .setOrigin(0.5, 0.5)
      .setDisplaySize(this.baseSize, this.baseSize)
      .setDepth(9.3);
  }

  isDefeated(): boolean {
    return this.defeated;
  }

  getHitbox(): RectBounds {
    return {
      x: this.sprite.x - 41,
      y: this.sprite.y - 41,
      width: 82,
      height: 82,
    };
  }

  getCenter(): { x: number; y: number } {
    return { x: this.sprite.x, y: this.sprite.y };
  }

  private setAnimState(next: string): void {
    if (this.animState !== next) {
      this.animState = next;
      this.frameIdx = 0;
      this.frameTimerMs = 0;
    }
  }

  /**
   * Local 1P / 2P Echo Claw hit handler (3 hits to defeat).
   */
  applyLocalHit(attackerX: number): boolean {
    if (this.defeated || this.hitInvulnMs > 0) {
      return false;
    }
    this.hitInvulnMs = 280;
    this.hp = Math.max(0, this.hp - 1);
    this.flashActive = false;
    this.triggerHitFeedback(this.hp);
    if (this.hp <= 0) {
      this.defeated = true;
      this.setAnimState("defeated");
      this.defeatTimerMs = 0;
    } else {
      this.setAnimState("hurt");
      this.stateTimerMs = 420;
      const kbDir = this.targetX >= attackerX ? 1 : -1;
      this.targetX = Phaser.Math.Clamp(this.targetX + kbDir * 18, this.minX, this.maxX);
    }
    return true;
  }

  applySnapshot(snapshot: SyncedEnemySnapshot): void {
    this.targetX = snapshot.x;
    this.targetY = snapshot.y;
    this.facing = snapshot.facing;
    this.flashActive = Boolean(snapshot.flashActive);
    const nextState = snapshot.animState ?? (snapshot.mode === "stunned" ? "dizzy" : "fly");
    this.setAnimState(nextState);
    if (typeof snapshot.hp === "number") {
      this.hp = snapshot.hp;
    }
    if (typeof snapshot.hitSeq === "number" && snapshot.hitSeq > this.lastHitSeq) {
      this.lastHitSeq = snapshot.hitSeq;
      this.triggerHitFeedback(this.hp);
    }
    if (typeof snapshot.stompSeq === "number" && snapshot.stompSeq > this.lastStompSeq) {
      this.lastStompSeq = snapshot.stompSeq;
      this.stompDropMs = 320;
      this.spawnStompImpactFX();
    }
    if (this.animState === "defeated" && !this.defeated) {
      this.defeated = true;
      this.defeatTimerMs = 0;
    }
  }

  private distPointToSegment(
    px: number,
    py: number,
    x1: number,
    y1: number,
    x2: number,
    y2: number
  ): number {
    const l2 = (x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1);
    if (l2 <= 0.0001) return Math.hypot(px - x1, py - y1);
    const t = Math.max(0, Math.min(1, ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / l2));
    return Math.hypot(px - (x1 + t * (x2 - x1)), py - (y1 + t * (y2 - y1)));
  }

  private beginRetreat(actors: Array<{ x: number; y: number }>): void {
    let closest: { x: number; y: number } | null = null;
    let bestDist = 400;
    for (const a of actors) {
      const d = Math.hypot(a.x - this.targetX, a.y - this.targetY);
      if (d <= bestDist) {
        bestDist = d;
        closest = a;
      }
    }
    const awayDirX = closest ? (this.targetX >= closest.x ? 1 : -1) : -this.facing;
    this.facing = closest ? (closest.x >= this.targetX ? 1 : -1) : this.facing;
    const dyToBase = this.baseY - 12 - this.targetY;
    const len = Math.max(1, Math.hypot(awayDirX * 180, dyToBase));
    this.dashVx = ((awayDirX * 180) / len) * 240;
    this.dashVy = (dyToBase / len) * 240;
    this.setAnimState("retreat");
    this.stateTimerMs = 520;
    this.flashActive = false;
  }

  stepLocal(
    deltaMs: number,
    actors: Array<{ x: number; y: number; vy?: number }>,
    onHitActor: (actorIdx: number, knockbackDir: -1 | 1) => void,
    onStompActor?: (actorIdx: number) => void
  ): void {
    if (this.defeated) {
      return;
    }
    if (this.hitInvulnMs > 0) {
      this.hitInvulnMs = Math.max(0, this.hitInvulnMs - deltaMs);
    }
    if (this.attackCooldownMs > 0) {
      this.attackCooldownMs = Math.max(0, this.attackCooldownMs - deltaMs);
    }
    this.simClockMs += deltaMs;
    const dt = Math.min(deltaMs, 50) / 1000;

    if (this.animState !== "stomp_stun") {
      for (let i = 0; i < actors.length; i += 1) {
        const a = actors[i];
        if ((a.vy ?? 0) > 20) {
          const horizOk = Math.abs(a.x - this.targetX) <= this.hitRadius;
          const vertOk = a.y >= this.targetY - 58 && a.y <= this.targetY + 8;
          if (horizOk && vertOk) {
            this.setAnimState("stomp_stun");
            this.stateTimerMs = 1350;
            this.stompDropMs = 320;
            this.flashActive = false;
            this.spawnStompImpactFX();
            onStompActor?.(i);
            return;
          }
        }
      }
    }

    if (this.animState === "hurt" || this.animState === "stomp_stun") {
      this.flashActive = false;
      this.stateTimerMs = Math.max(0, this.stateTimerMs - deltaMs);
      if (this.stateTimerMs === 0) {
        this.setAnimState("fly");
        this.stateTimerMs = 800;
      }
      return;
    }

    if (this.animState === "dizzy") {
      this.flashActive = false;
      this.stateTimerMs = Math.max(0, this.stateTimerMs - deltaMs);
      if (this.stateTimerMs === 0) {
        this.setAnimState("fly");
        this.stateTimerMs = 1000;
      }
      return;
    }

    // STATE B — TARGET ACQUISITION
    if (this.animState === "acquire") {
      this.flashActive = false;
      let bestActor: { x: number; y: number } | null = null;
      let bestDist = 310;
      for (const a of actors) {
        const d = Math.hypot(a.x - this.targetX, a.y - 24 - this.targetY);
        if (d <= bestDist) {
          bestDist = d;
          bestActor = a;
        }
      }
      if (bestActor) {
        this.facing = bestActor.x >= this.targetX ? 1 : -1;
      }
      this.stateTimerMs = Math.max(0, this.stateTimerMs - deltaMs);
      if (this.stateTimerMs === 0) {
        if (bestActor) {
          this.setAnimState("charge");
          this.flashActive = true;
          this.dashVx = 0;
          this.dashVy = 0;
          this.stateTimerMs = 620;
        } else {
          this.setAnimState("fly");
          this.stateTimerMs = 900;
        }
      }
      return;
    }

    // STATE C — CHARGE
    if (this.animState === "charge") {
      this.flashActive = true;
      let bestActor: { x: number; y: number } | null = null;
      let bestDist = 340;
      for (const a of actors) {
        const d = Math.hypot(a.x - this.targetX, a.y - 24 - this.targetY);
        if (d <= bestDist) {
          bestDist = d;
          bestActor = a;
        }
      }
      if (bestActor) {
        this.facing = bestActor.x >= this.targetX ? 1 : -1;
        this.targetX = Phaser.Math.Clamp(this.targetX - this.facing * 42 * dt, this.minX, this.maxX);
        if (this.stateTimerMs > 180 || (this.dashVx === 0 && this.dashVy === 0)) {
          const dx = bestActor.x - this.targetX;
          const dy = bestActor.y - 26 - this.targetY;
          const len = Math.max(1, Math.hypot(dx, dy));
          this.dashVx = (dx / len) * 365;
          this.dashVy = (dy / len) * 365;
        }
      } else if (this.dashVx === 0 && this.dashVy === 0) {
        this.dashVx = this.facing * 365;
        this.dashVy = 0;
      }
      this.stateTimerMs = Math.max(0, this.stateTimerMs - deltaMs);
      if (this.stateTimerMs === 0) {
        this.setAnimState("dash");
        this.flashActive = false;
        this.dashHitApplied = false;
        this.stateTimerMs = 520;
      }
      return;
    }

    // STATE D — DASH ATTACK
    if (this.animState === "dash") {
      this.flashActive = false;
      const prevX = this.targetX;
      const prevY = this.targetY;
      this.targetX += this.dashVx * dt;
      this.targetY += this.dashVy * dt;

      let hitWall = false;
      if (this.targetX <= this.minX) {
        this.targetX = this.minX;
        hitWall = true;
      } else if (this.targetX >= this.maxX) {
        this.targetX = this.maxX;
        hitWall = true;
      }
      if (this.targetY < this.baseY - 85) {
        this.targetY = this.baseY - 85;
        hitWall = true;
      } else if (this.targetY > this.baseY + 145) {
        this.targetY = this.baseY + 145;
        hitWall = true;
      }

      if (!this.dashHitApplied) {
        for (let i = 0; i < actors.length; i += 1) {
          const a = actors[i];
          const dist = this.distPointToSegment(a.x, a.y - 24, prevX, prevY, this.targetX, this.targetY);
          if (dist <= this.hitRadius + 4) {
            this.dashHitApplied = true;
            onHitActor(i, this.dashVx >= 0 ? 1 : -1);
            this.setAnimState("dash_impact");
            this.stateTimerMs = 160;
            return;
          }
        }
      }

      this.stateTimerMs = Math.max(0, this.stateTimerMs - deltaMs);
      if (hitWall || this.stateTimerMs === 0) {
        this.beginRetreat(actors);
      }
      return;
    }

    if (this.animState === "dash_impact") {
      this.stateTimerMs = Math.max(0, this.stateTimerMs - deltaMs);
      if (this.stateTimerMs === 0) {
        this.beginRetreat(actors);
      }
      return;
    }

    // STATE E — RETREAT
    if (this.animState === "retreat") {
      this.flashActive = false;
      const progress = 1 - this.stateTimerMs / 520;
      const ease = Math.sin(Math.min(1, Math.max(0, progress)) * Math.PI);
      this.targetX = Phaser.Math.Clamp(this.targetX + this.dashVx * ease * dt, this.minX, this.maxX);
      this.targetY = Phaser.Math.Clamp(
        this.targetY + this.dashVy * ease * dt,
        this.baseY - 75,
        this.baseY + 95
      );
      this.stateTimerMs = Math.max(0, this.stateTimerMs - deltaMs);
      if (this.stateTimerMs === 0) {
        this.setAnimState("reposition");
        this.stateTimerMs = 750;
        this.attackCooldownMs = 750;
      }
      return;
    }

    // STATE F — REPOSITION & RECHARGE
    if (this.animState === "reposition") {
      this.flashActive = false;
      let bestActor: { x: number; y: number } | null = null;
      let bestDist = 310;
      for (const a of actors) {
        const d = Math.hypot(a.x - this.targetX, a.y - 24 - this.targetY);
        if (d <= bestDist) {
          bestDist = d;
          bestActor = a;
        }
      }
      if (bestActor) {
        this.facing = bestActor.x >= this.targetX ? 1 : -1;
      }
      const hoverY = this.baseY + Math.sin(this.simClockMs * 0.004 + this.spec.startX * 0.01) * 16;
      this.targetY += (hoverY - this.targetY) * Math.min(1, dt * 3.0);
      this.stateTimerMs = Math.max(0, this.stateTimerMs - deltaMs);
      if (this.stateTimerMs === 0) {
        if (bestActor) {
          this.setAnimState("charge");
          this.flashActive = true;
          this.dashVx = 0;
          this.dashVy = 0;
          this.stateTimerMs = 620;
        } else {
          this.setAnimState("fly");
          this.stateTimerMs = 900;
        }
      }
      return;
    }

    // STATE A — HOVER / PATROL
    this.flashActive = false;
    this.setAnimState("fly");
    this.targetX += this.facing * this.speed * dt;
    const patrolY = this.baseY + Math.sin(this.simClockMs * 0.0032 + this.spec.startX * 0.01) * 22;
    this.targetY += (patrolY - this.targetY) * Math.min(1, dt * 3.5);
    if (this.targetX <= this.minX) {
      this.targetX = this.minX;
      this.facing = 1;
    } else if (this.targetX >= this.maxX) {
      this.targetX = this.maxX;
      this.facing = -1;
    }
    this.stateTimerMs = Math.max(0, this.stateTimerMs - deltaMs);
    if (this.stateTimerMs === 0 && this.attackCooldownMs <= 0) {
      let bestActor: { x: number; y: number } | null = null;
      let bestDist = 270;
      for (const a of actors) {
        const d = Math.hypot(a.x - this.targetX, a.y - 24 - this.targetY);
        if (d <= bestDist) {
          bestDist = d;
          bestActor = a;
        }
      }
      if (bestActor) {
        this.facing = bestActor.x >= this.targetX ? 1 : -1;
        this.setAnimState("acquire");
        this.stateTimerMs = 340;
      } else {
        this.stateTimerMs = 500;
      }
    }
  }

  update(time: number, deltaMs: number): void {
    const lerp = Math.min(1, (deltaMs / 1000) * 18);
    this.sprite.x = Phaser.Math.Linear(this.sprite.x, this.targetX, lerp);
    const dropOffset = this.stompDropMs > 0 ? Math.sin((this.stompDropMs / 320) * Math.PI) * 18 : 0;
    if (this.stompDropMs > 0) {
      this.stompDropMs = Math.max(0, this.stompDropMs - deltaMs);
    }
    this.sprite.y = Phaser.Math.Linear(this.sprite.y, this.targetY + dropOffset, lerp);
    this.sprite.setFlipX(this.facing < 0);
    this.sprite.setDisplaySize(this.baseSize, this.baseSize);
    if (this.animState === "stomp_stun") {
      this.sprite.setAngle(Math.sin(time * 0.022) * 12);
    } else {
      this.sprite.setAngle(0);
    }

    this.glow.setPosition(this.sprite.x, this.sprite.y + 6);
    this.envLight.setPosition(this.sprite.x, this.sprite.y);

    if (this.flashTintTimerMs > 0) {
      this.flashTintTimerMs = Math.max(0, this.flashTintTimerMs - deltaMs);
      if (this.flashTintTimerMs === 0) {
        if (this.hollowBloom) {
          this.sprite.setTint(0xc4d4ff);
        } else {
          this.sprite.clearTint();
        }
      }
    } else if (this.hollowBloom && !this.defeated && this.sprite.tintTopLeft === 0xffffff) {
      this.sprite.setTint(0xc4d4ff);
    }

    if (this.defeated) {
      this.defeatTimerMs += deltaMs;
      const t = Math.min(1, this.defeatTimerMs / 550);
      this.sprite.setFrame("hurt_2");
      this.sprite.setAlpha(1 - t);
      this.glow.setAlpha(0.25 * (1 - t));
      this.envLight.setAlpha(0.14 * (1 - t));
      if (t >= 1) {
        this.sprite.setVisible(false);
        this.glow.setVisible(false);
        this.envLight.setVisible(false);
      }
      return;
    }

    // Soft radial bioluminescence responding to state
    const isCharging = this.flashActive || this.animState === "charge";
    const isRetreating = this.animState === "retreat" || this.animState === "reposition";
    if (isCharging) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 0.028);
      if (this.envLight instanceof Phaser.GameObjects.Image) {
        this.envLight
          .setDisplaySize(295 + pulse * 50, 295 + pulse * 50)
          .setAlpha(0.32 + pulse * 0.16)
          .setTint(this.hollowBloom ? 0x67e8f9 : 0xffffff);
        (this.glow as Phaser.GameObjects.Image)
          .setDisplaySize(142 + pulse * 24, 142 + pulse * 24)
          .setAlpha(0.62)
          .setTint(this.hollowBloom ? 0xfef08a : 0xffffff);
      } else if (this.envLight instanceof Phaser.GameObjects.Arc && this.glow instanceof Phaser.GameObjects.Arc) {
        this.envLight.setRadius(165 + pulse * 28).setFillStyle(0xfef08a, 0.14 + pulse * 0.08);
        this.glow.setRadius(56 + pulse * 10).setFillStyle(0xfef08a, 0.28);
      }
    } else if (isRetreating) {
      if (this.envLight instanceof Phaser.GameObjects.Image) {
        this.envLight
          .setDisplaySize(200, 200)
          .setAlpha(0.12)
          .setTint(this.hollowBloom ? 0xa78bfa : 0xffffff);
        (this.glow as Phaser.GameObjects.Image).setDisplaySize(86, 86).setAlpha(0.22);
      } else if (this.envLight instanceof Phaser.GameObjects.Arc && this.glow instanceof Phaser.GameObjects.Arc) {
        this.envLight.setRadius(100).setFillStyle(0x67e8f9, 0.04);
        this.glow.setRadius(38).setFillStyle(0xfef08a, 0.1);
      }
    } else {
      if (this.envLight instanceof Phaser.GameObjects.Image) {
        this.envLight
          .setDisplaySize(230, 230)
          .setAlpha(this.hollowBloom ? 0.22 : 0.14)
          .setTint(this.hollowBloom ? 0x818cf8 : 0xffffff);
        (this.glow as Phaser.GameObjects.Image)
          .setDisplaySize(102, 102)
          .setAlpha(this.hollowBloom ? 0.34 : 0.28)
          .setTint(this.hollowBloom ? 0x67e8f9 : 0xffffff);
      } else if (this.envLight instanceof Phaser.GameObjects.Arc && this.glow instanceof Phaser.GameObjects.Arc) {
        this.envLight.setRadius(110).setFillStyle(0x67e8f9, 0.06);
        this.glow.setRadius(42).setFillStyle(0xfef08a, 0.14);
      }
    }

    this.frameTimerMs += deltaMs;
    const interval =
      this.animState === "charge"
        ? 75
        : this.animState === "dash"
        ? 70
        : this.animState === "retreat"
        ? 95
        : 120;
    if (this.frameTimerMs >= interval) {
      this.frameTimerMs = 0;
      this.frameIdx += 1;
    }

    const frameName = this.resolveFrameName();
    if (this.scene.textures.get(LANTERN_MITE_ATLAS_KEY).has(frameName)) {
      this.sprite.setFrame(frameName);
    }

    // Soft cyan/violet bioluminescent particle trail
    this.trailTimerMs += deltaMs;
    if (this.trailTimerMs >= (this.animState === "dash" ? 40 : 140)) {
      this.trailTimerMs = 0;
      const trailColor =
        this.hollowBloom && Math.random() > 0.5 ? 0xc084fc : 0x67e8f9;
      const speck = this.scene.add
        .circle(
          this.sprite.x - this.facing * 14,
          this.sprite.y + 8,
          this.animState === "dash" ? 3.8 : 2.5,
          trailColor,
          0.74
        )
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(9.1);
      this.scene.tweens.add({
        targets: speck,
        y: speck.y + 10,
        alpha: 0,
        duration: 380,
        onComplete: () => speck.destroy(),
      });
    }
  }

  private resolveFrameName(): string {
    switch (this.animState) {
      case "fly":
      case "idle":
        return `fly_${this.frameIdx % 2}`;
      case "acquire":
      case "reposition":
        return `fly_${1 + (this.frameIdx % 2)}`;
      case "charge":
        return `attack_${this.frameIdx % 2}`;
      case "dash":
        return `attack_${2 + (this.frameIdx % 2)}`;
      case "dash_impact":
        return "attack_4";
      case "retreat":
        return `hurt_${3 + (this.frameIdx % 2)}`;
      case "dizzy":
        return "dizzy_0";
      case "stomp_stun":
        return this.frameIdx % 3 === 0 ? "hurt_2" : "dizzy_0";
      case "hurt":
        return `hurt_${Math.min(2, this.frameIdx)}`;
      default:
        return "fly_0";
    }
  }

  private spawnStompImpactFX(): void {
    const ring = this.scene.add
      .ellipse(this.sprite.x, this.sprite.y - 12, 22, 10, 0x5eead4, 0.55)
      .setDepth(9.2);
    this.scene.tweens.add({
      targets: ring,
      scaleX: 2.6,
      scaleY: 1.8,
      alpha: 0,
      duration: 240,
      onComplete: () => ring.destroy(),
    });
  }

  private triggerHitFeedback(remainingHp: number): void {
    this.flashTintTimerMs = 150;
    this.sprite.setTint(0x67e8f9);
    const count = remainingHp <= 0 ? 14 : 6;
    for (let i = 0; i < count; i += 1) {
      const isGold = i % 2 === 0;
      const particle = this.scene.add
        .circle(
          this.sprite.x + Phaser.Math.Between(-10, 10),
          this.sprite.y + Phaser.Math.Between(-10, 10),
          Phaser.Math.Between(2, 4),
          isGold ? 0xfef08a : 0x67e8f9,
          0.92
        )
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(11);
      this.scene.tweens.add({
        targets: particle,
        x: particle.x + Phaser.Math.Between(-36, 36),
        y: particle.y + Phaser.Math.Between(-36, 36),
        alpha: 0,
        duration: remainingHp <= 0 ? 520 : 300,
        onComplete: () => particle.destroy(),
      });
    }
  }

  destroy(): void {
    this.sprite.destroy();
    this.glow.destroy();
    this.envLight.destroy();
  }
}
