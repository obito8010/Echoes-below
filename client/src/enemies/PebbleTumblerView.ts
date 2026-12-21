import Phaser from "phaser";
import type { LevelEnemySpawnSpec, RectBounds } from "../levels/LevelTypes";
import type { SyncedEnemySnapshot } from "../network/GameplaySync";

export const PEBBLE_TUMBLER_ATLAS_KEY = "enemy-pebble-tumbler";
const PEBBLE_AMBIENT_TINT = 0x9ec9d2;

export interface RoomEnemyView {
  applySnapshot(snapshot: SyncedEnemySnapshot): void;
  update(time: number, deltaMs: number): void;
  destroy(): void;
}

/**
 * Renders and animates the Pebble Tumbler using the extracted reference sheets,
 * supporting distance-based Rolling vs Ground Slam attacks, wall-only Confused
 * recovery, and 4-hit Echo Claw combat in both Solo/Local 2P and Online Co-op.
 */
export class PebbleTumblerView implements RoomEnemyView {
  private readonly sprite: Phaser.GameObjects.Sprite;
  private readonly shadow: Phaser.GameObjects.Ellipse;

  private targetX: number;
  private targetY: number;
  private facing: -1 | 1 = -1;
  private animState = "walk";
  private hp: number;
  private readonly maxHp: number;
  private lastHitSeq = 0;
  private lastStompSeq = 0;
  private stompSquashMs = 0;
  private defeated = false;
  private defeatTimerMs = 0;

  private frameTimerMs = 0;
  private frameIdx = 0;
  private dustTimerMs = 0;
  private flashTimerMs = 0;
  private wobblePhase = 0;
  private slamFxFired = false;
  private wallCrashFxFired = false;

  // Local solo/2P AI state
  private readonly minX: number;
  private readonly maxX: number;
  private readonly speed: number;
  private readonly hitRadius: number;
  private stateTimerMs = 1400;
  private attackCooldownMs = 0;
  private rollDistance = 0;
  private hitInvulnMs = 0;
  private slamHitFired = false;
  private readonly baseSize = 130;
  private readonly hollowBloom: boolean;
  private readonly ambientTint: number;
  private readonly underGlow: Phaser.GameObjects.Ellipse | null;
  private sporeTimerMs = 0;
  private alertIcon: Phaser.GameObjects.Text | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    spec: LevelEnemySpawnSpec,
    options?: { hollowBloom?: boolean }
  ) {
    this.hollowBloom = Boolean(options?.hollowBloom);
    this.ambientTint = this.hollowBloom ? 0x9eaad8 : PEBBLE_AMBIENT_TINT;
    this.targetX = spec.startX;
    this.targetY = spec.y;
    this.minX = spec.minX ?? spec.startX - 100;
    this.maxX = spec.maxX ?? spec.startX + 100;
    this.speed = spec.speed ?? 64;
    this.hitRadius = spec.hitRadius ?? 50;
    this.maxHp = spec.maxHp ?? 4;
    this.hp = this.maxHp;

    this.shadow = scene.add.ellipse(spec.startX, spec.y + 1, 84, 18, 0x040b10, 0.5).setDepth(8.8);
    this.underGlow = this.hollowBloom
      ? scene.add
          .ellipse(spec.startX, spec.y - 12, 92, 34, 0x7c3aed, 0.22)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(8.85)
      : null;
    this.sprite = scene.add
      .sprite(spec.startX, spec.y, PEBBLE_TUMBLER_ATLAS_KEY, "walk_0")
      .setOrigin(0.5, 1)
      .setDisplaySize(this.baseSize, this.baseSize)
      .setTint(this.ambientTint)
      .setDepth(9.2);
  }

  isDefeated(): boolean {
    return this.defeated;
  }

  getHitbox(): RectBounds {
    return {
      x: this.sprite.x - 50,
      y: this.sprite.y - 96,
      width: 100,
      height: 96,
    };
  }

  getCenter(): { x: number; y: number } {
    return { x: this.sprite.x, y: this.sprite.y - 48 };
  }

  private setAnimState(next: string): void {
    if (this.animState !== next) {
      this.animState = next;
      this.frameIdx = 0;
      this.frameTimerMs = 0;
      if (next !== "slam_impact") this.slamFxFired = false;
      if (next !== "wall_crash") this.wallCrashFxFired = false;
    }
  }

  /**
   * Local 1P / 2P Echo Claw hit handler (4 hits to defeat).
   */
  applyLocalHit(attackerX: number): boolean {
    if (this.defeated || this.hitInvulnMs > 0) {
      return false;
    }
    this.hitInvulnMs = 280;
    this.hp = Math.max(0, this.hp - 1);
    this.triggerHitFeedback(this.hp);
    if (this.hp <= 0) {
      this.defeated = true;
      this.setAnimState("defeated");
      this.defeatTimerMs = 0;
    } else {
      this.setAnimState("hurt");
      this.stateTimerMs = this.hp === 1 ? 620 : 420;
      const kbDir = this.targetX >= attackerX ? 1 : -1;
      this.targetX = Phaser.Math.Clamp(this.targetX + kbDir * 14, this.minX, this.maxX);
    }
    return true;
  }

  applySnapshot(snapshot: SyncedEnemySnapshot): void {
    this.targetX = snapshot.x;
    this.targetY = snapshot.y;
    this.facing = snapshot.facing;
    const nextState = snapshot.animState ?? (snapshot.mode === "stunned" ? "wall_confused" : "walk");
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
      this.stompSquashMs = 220;
      this.spawnGroundImpactFX(0x5eead4, 6);
    }
    if (this.animState === "defeated" && !this.defeated) {
      this.defeated = true;
      this.defeatTimerMs = 0;
    }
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
    const dt = Math.min(deltaMs, 50) / 1000;

    if (this.animState !== "stomp_stun") {
      for (let i = 0; i < actors.length; i += 1) {
        const a = actors[i];
        if ((a.vy ?? 0) > 20) {
          const horizOk = Math.abs(a.x - this.targetX) <= this.hitRadius;
          const vertOk = a.y >= this.targetY - 108 && a.y <= this.targetY - 42;
          if (horizOk && vertOk) {
            this.setAnimState("stomp_stun");
            this.stateTimerMs = 1350;
            this.stompSquashMs = 220;
            this.spawnGroundImpactFX(0x5eead4, 6);
            onStompActor?.(i);
            return;
          }
        }
      }
    }

    if (this.animState === "hurt" || this.animState === "stomp_stun") {
      this.stateTimerMs = Math.max(0, this.stateTimerMs - deltaMs);
      if (this.stateTimerMs === 0) {
        this.setAnimState("walk");
        this.stateTimerMs = 900;
      }
      return;
    }

    // Close-range Ground Slam
    if (this.animState === "slam_warn") {
      this.stateTimerMs = Math.max(0, this.stateTimerMs - deltaMs);
      if (this.stateTimerMs === 0) {
        this.setAnimState("slam_impact");
        this.stateTimerMs = 280;
        this.slamHitFired = false;
      }
      return;
    }

    if (this.animState === "slam_impact") {
      if (!this.slamHitFired) {
        this.slamHitFired = true;
        for (let i = 0; i < actors.length; i += 1) {
          const a = actors[i];
          if (Math.abs(a.x - this.targetX) <= 90 && Math.abs(a.y - this.targetY) <= 65) {
            onHitActor(i, a.x >= this.targetX ? 1 : -1);
          }
        }
      }
      this.stateTimerMs = Math.max(0, this.stateTimerMs - deltaMs);
      if (this.stateTimerMs === 0) {
        this.setAnimState("slam_recover");
        this.stateTimerMs = 380;
      }
      return;
    }

    if (this.animState === "slam_recover") {
      this.stateTimerMs = Math.max(0, this.stateTimerMs - deltaMs);
      if (this.stateTimerMs === 0) {
        this.setAnimState("walk");
        this.attackCooldownMs = 1350;
        this.stateTimerMs = 1400;
      }
      return;
    }

    // Far-range Rolling Attack
    if (this.animState === "detect") {
      this.stateTimerMs = Math.max(0, this.stateTimerMs - deltaMs);
      if (this.stateTimerMs === 0) {
        this.setAnimState("curl");
        this.stateTimerMs = 450;
      }
      return;
    }

    if (this.animState === "curl") {
      this.stateTimerMs = Math.max(0, this.stateTimerMs - deltaMs);
      if (this.stateTimerMs === 0) {
        this.setAnimState("roll");
        this.rollDistance = 0;
      }
      return;
    }

    if (this.hollowBloom) {
      this.sporeTimerMs += deltaMs;
      if (this.sporeTimerMs >= 320) {
        this.sporeTimerMs = 0;
        const sporeColor = Math.random() > 0.45 ? 0xc084fc : 0x67e8f9;
        const sp = this.scene.add
          .circle(
            this.sprite.x + Phaser.Math.Between(-28, 28),
            this.sprite.y - Phaser.Math.Between(14, 58),
            2.2,
            sporeColor,
            0.7
          )
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(9.1);
        this.scene.tweens.add({
          targets: sp,
          y: sp.y - 18,
          alpha: 0,
          duration: 520,
          onComplete: () => sp.destroy(),
        });
      }
    }

    if (this.animState === "roll") {
      const stepX = this.facing * 240 * dt;
      this.targetX += stepX;
      this.rollDistance += Math.abs(stepX);

      for (let i = 0; i < actors.length; i += 1) {
        const a = actors[i];
        if (Math.hypot(a.x - this.targetX, a.y - 24 - (this.targetY - 28)) <= this.hitRadius) {
          onHitActor(i, this.facing);
          this.setAnimState("roll_hit");
          this.stateTimerMs = 520;
          return;
        }
      }

      let hitWall = false;
      if (this.targetX <= this.minX) {
        this.targetX = this.minX;
        hitWall = true;
      } else if (this.targetX >= this.maxX) {
        this.targetX = this.maxX;
        hitWall = true;
      }
      if (hitWall) {
        this.setAnimState("wall_crash");
        this.stateTimerMs = 260;
        return;
      }
      if (this.rollDistance >= 175) {
        this.setAnimState("roll_miss");
        this.stateTimerMs = 220;
        return;
      }
      return;
    }

    if (this.animState === "roll_hit") {
      this.stateTimerMs = Math.max(0, this.stateTimerMs - deltaMs);
      if (this.stateTimerMs === 0) {
        this.setAnimState("walk");
        this.attackCooldownMs = 1150;
        this.stateTimerMs = 1400;
      }
      return;
    }

    if (this.animState === "roll_miss") {
      const brakeRatio = this.stateTimerMs / 220;
      this.targetX = Phaser.Math.Clamp(
        this.targetX + this.facing * (120 * brakeRatio) * dt,
        this.minX,
        this.maxX
      );
      this.stateTimerMs = Math.max(0, this.stateTimerMs - deltaMs);
      if (this.stateTimerMs === 0) {
        this.setAnimState("roll_recover");
        this.stateTimerMs = 480;
      }
      return;
    }

    if (this.animState === "roll_recover") {
      this.stateTimerMs = Math.max(0, this.stateTimerMs - deltaMs);
      if (this.stateTimerMs === 0) {
        this.setAnimState("walk");
        this.attackCooldownMs = 700;
        this.stateTimerMs = 1400;
      }
      return;
    }

    if (this.animState === "wall_crash") {
      this.stateTimerMs = Math.max(0, this.stateTimerMs - deltaMs);
      if (this.stateTimerMs === 0) {
        this.setAnimState("wall_tumble");
        this.stateTimerMs = 320;
      }
      return;
    }

    if (this.animState === "wall_tumble") {
      this.targetX = Phaser.Math.Clamp(this.targetX - this.facing * 45 * dt, this.minX, this.maxX);
      this.stateTimerMs = Math.max(0, this.stateTimerMs - deltaMs);
      if (this.stateTimerMs === 0) {
        this.setAnimState("wall_confused");
        this.stateTimerMs = 1400;
      }
      return;
    }

    if (this.animState === "wall_confused") {
      this.stateTimerMs = Math.max(0, this.stateTimerMs - deltaMs);
      if (this.stateTimerMs === 0) {
        this.setAnimState("wall_wake");
        this.stateTimerMs = 520;
      }
      return;
    }

    if (this.animState === "wall_wake") {
      this.stateTimerMs = Math.max(0, this.stateTimerMs - deltaMs);
      if (this.stateTimerMs === 0) {
        this.setAnimState("walk");
        this.attackCooldownMs = 1100;
        this.stateTimerMs = 1500;
      }
      return;
    }

    // Idle / Walk Patrol + Distance-Based Attack Selection
    this.stateTimerMs = Math.max(0, this.stateTimerMs - deltaMs);
    if (this.attackCooldownMs <= 0) {
      let bestActor: { x: number; y: number } | null = null;
      let bestDist = 240;
      for (const a of actors) {
        const d = Math.hypot(a.x - this.targetX, a.y - this.targetY);
        if (d <= bestDist && Math.abs(a.y - this.targetY) <= 75) {
          bestDist = d;
          bestActor = a;
        }
      }
      if (bestActor) {
        this.facing = bestActor.x >= this.targetX ? 1 : -1;
        if (Math.abs(bestActor.x - this.targetX) <= 95) {
          this.setAnimState("slam_warn");
          this.stateTimerMs = 560;
        } else {
          this.setAnimState("detect");
          this.stateTimerMs = 200;
        }
        return;
      }
    }

    if (this.animState === "idle") {
      if (this.stateTimerMs === 0) {
        this.setAnimState("walk");
        this.stateTimerMs = 2400;
      }
    } else {
      this.setAnimState("walk");
      this.targetX += this.facing * this.speed * dt;
      if (this.targetX <= this.minX) {
        this.targetX = this.minX;
        this.facing = 1;
      } else if (this.targetX >= this.maxX) {
        this.targetX = this.maxX;
        this.facing = -1;
      }
      if (this.stateTimerMs === 0) {
        this.setAnimState("idle");
        this.stateTimerMs = 950;
      }
    }
  }

  update(_time: number, deltaMs: number): void {
    const lerp = Math.min(1, (deltaMs / 1000) * 18);
    this.sprite.x = Phaser.Math.Linear(this.sprite.x, this.targetX, lerp);
    this.sprite.y = Phaser.Math.Linear(this.sprite.y, this.targetY, lerp);
    // All extracted frames face LEFT (-1); flip horizontally when facing RIGHT (+1)
    this.sprite.setFlipX(this.facing > 0);
    this.shadow.setPosition(this.sprite.x, this.sprite.y + 1);
    this.underGlow?.setPosition(this.sprite.x, this.sprite.y - 12);
    if (this.animState === "roll" || this.animState === "roll_miss") {
      this.shadow.setSize(68, 14).setAlpha(0.54);
    } else if (this.animState === "slam_impact") {
      this.shadow.setSize(100, 20).setAlpha(0.58);
    } else if (this.animState === "roll_recover" || this.animState === "roll_hit" || this.animState === "wall_tumble") {
      this.shadow.setSize(62, 13).setAlpha(0.34);
    } else if (this.animState === "walk") {
      const stepPulse = Math.abs(Math.sin(this.frameIdx * Math.PI * 0.5)) * 4;
      this.shadow.setSize(82 + stepPulse, 18).setAlpha(0.5);
    } else {
      this.shadow.setSize(84, 18).setAlpha(0.5);
    }

    if (this.flashTimerMs > 0) {
      this.flashTimerMs = Math.max(0, this.flashTimerMs - deltaMs);
      if (this.flashTimerMs === 0) {
        this.sprite.setTint(this.ambientTint);
      }
    }

    if (this.defeated) {
      this.alertIcon?.setVisible(false);
      this.defeatTimerMs += deltaMs;
      const t = Math.min(1, this.defeatTimerMs / 750);
      this.sprite.setFrame("wallcrash_3");
      this.sprite.setDisplaySize(this.baseSize, this.baseSize);
      this.sprite.setAlpha(Math.max(0, 1 - t));
      this.shadow.setAlpha(Math.max(0, 0.48 * (1 - t)));
      this.underGlow?.setAlpha(Math.max(0, 0.22 * (1 - t)));
      if (this.defeatTimerMs >= 750) {
        this.sprite.setVisible(false);
        this.shadow.setVisible(false);
        this.underGlow?.setVisible(false);
      }
      return;
    }

    if (this.stompSquashMs > 0) {
      this.stompSquashMs = Math.max(0, this.stompSquashMs - deltaMs);
      const t = this.stompSquashMs / 220;
      this.sprite.setDisplaySize(this.baseSize * (1 + 0.1 * t), this.baseSize * (1 - 0.14 * t));
    } else {
      this.sprite.setDisplaySize(this.baseSize, this.baseSize);
    }
    if (this.animState === "stomp_stun") {
      this.wobblePhase += deltaMs * 0.018;
      this.sprite.setAngle(Math.sin(this.wobblePhase) * 5.5);
    } else if (this.hp === 1 && this.animState !== "roll" && this.animState !== "roll_miss") {
      this.wobblePhase += deltaMs * 0.016;
      this.sprite.setAngle(Math.sin(this.wobblePhase) * 4.5);
    } else {
      this.sprite.setAngle(0);
    }

    if (this.animState === "detect") {
      if (!this.alertIcon) {
        this.alertIcon = this.scene.add
          .text(this.sprite.x, this.sprite.y - 88, "!", {
            fontFamily: "Georgia, serif",
            fontSize: "20px",
            fontStyle: "bold",
            color: "#fbbf24",
          })
          .setOrigin(0.5)
          .setDepth(10);
      }
      this.alertIcon.setPosition(this.sprite.x, this.sprite.y - 88).setVisible(true);
    } else {
      this.alertIcon?.setVisible(false);
    }

    if (this.animState === "slam_impact" && !this.slamFxFired) {
      this.slamFxFired = true;
      this.spawnGroundImpactFX(0xfbbf24, 9);
    }
    if (this.animState === "wall_crash" && !this.wallCrashFxFired) {
      this.wallCrashFxFired = true;
      this.spawnGroundImpactFX(0xa8a29e, 7);
    }

    this.frameTimerMs += deltaMs;
    const frameInterval =
      this.animState === "roll"
        ? 75
        : this.animState === "roll_miss"
        ? 110
        : this.animState === "curl"
        ? 90
        : this.animState === "slam_warn"
        ? 260
        : this.animState === "slam_impact"
        ? 135
        : this.animState === "slam_recover"
        ? 180
        : this.animState === "roll_hit" || this.animState === "roll_recover"
        ? 140
        : this.animState === "wall_confused"
        ? 340
        : 125;
    if (this.frameTimerMs >= frameInterval) {
      this.frameTimerMs = 0;
      this.frameIdx += 1;
    }

    const frameName = this.resolveFrameName();
    if (this.scene.textures.get(PEBBLE_TUMBLER_ATLAS_KEY).has(frameName)) {
      this.sprite.setFrame(frameName);
    }

    if (this.hollowBloom) {
      this.sporeTimerMs += deltaMs;
      if (this.sporeTimerMs >= 320) {
        this.sporeTimerMs = 0;
        const sporeColor = Math.random() > 0.45 ? 0xc084fc : 0x67e8f9;
        const sp = this.scene.add
          .circle(
            this.sprite.x + Phaser.Math.Between(-28, 28),
            this.sprite.y - Phaser.Math.Between(14, 58),
            2.2,
            sporeColor,
            0.7
          )
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(9.1);
        this.scene.tweens.add({
          targets: sp,
          y: sp.y - 18,
          alpha: 0,
          duration: 520,
          onComplete: () => sp.destroy(),
        });
      }
    }

    if (this.animState === "roll") {
      this.dustTimerMs += deltaMs;
      if (this.dustTimerMs >= 95) {
        this.dustTimerMs = 0;
        const p = this.scene.add
          .circle(this.sprite.x - this.facing * 16, this.sprite.y - 6, 3.2, 0x9ca3af, 0.85)
          .setDepth(9.1);
        this.scene.tweens.add({
          targets: p,
          x: p.x - this.facing * 24,
          y: p.y - 14,
          alpha: 0,
          duration: 280,
          onComplete: () => p.destroy(),
        });
      }
    }
  }

  private resolveFrameName(): string {
    switch (this.animState) {
      case "idle":
        return this.frameIdx % 4 === 0 ? "slam_5" : "walk_0";
      case "walk":
        return `walk_${this.frameIdx % 6}`;
      case "detect":
        return "slam_0";
      case "curl":
        return `curl_${Math.min(4, this.frameIdx)}`;
      case "roll":
      case "roll_miss":
        return `roll_${this.frameIdx % 6}`;
      case "roll_hit":
        return `rollstand_${Math.min(5, 2 + this.frameIdx)}`;
      case "roll_recover":
        return `rollstand_${Math.min(5, 3 + this.frameIdx)}`;
      case "slam_warn":
        return `slam_${Math.min(1, this.frameIdx)}`;
      case "slam_impact":
        return `slam_${Math.min(3, 2 + this.frameIdx)}`;
      case "slam_recover":
        return `slam_${Math.min(5, 4 + this.frameIdx)}`;
      case "wall_crash":
        return "wallcrash_1";
      case "wall_tumble":
        return "wallcrash_2";
      case "wall_confused":
      case "stomp_stun":
        return `wallcrash_${3 + (this.frameIdx % 2)}`;
      case "wall_wake":
        return "wallcrash_5";
      case "hurt":
        return this.frameIdx % 2 === 0 ? "wallcrash_2" : "rollstand_3";
      default:
        return "walk_0";
    }
  }

  private spawnGroundImpactFX(color: number, count: number): void {
    const ring = this.scene.add
      .ellipse(this.sprite.x, this.sprite.y - 4, 24, 8, color, 0.45)
      .setDepth(9.1);
    this.scene.tweens.add({
      targets: ring,
      scaleX: 3.4,
      scaleY: 1.8,
      alpha: 0,
      duration: 280,
      onComplete: () => ring.destroy(),
    });
    for (let i = 0; i < count; i += 1) {
      const p = this.scene.add
        .circle(
          this.sprite.x + Phaser.Math.Between(-26, 26),
          this.sprite.y - 6,
          Phaser.Math.Between(2, 4),
          color,
          0.9
        )
        .setDepth(9.3);
      this.scene.tweens.add({
        targets: p,
        x: p.x + Phaser.Math.Between(-28, 28),
        y: p.y - Phaser.Math.Between(12, 34),
        alpha: 0,
        duration: 320,
        onComplete: () => p.destroy(),
      });
    }
  }

  private triggerHitFeedback(remainingHp: number): void {
    this.flashTimerMs = 150;
    this.sprite.setTint(0xfef08a);
    const count = remainingHp <= 0 ? 12 : remainingHp === 2 ? 7 : 4;
    for (let i = 0; i < count; i += 1) {
      const isMoss = remainingHp <= 0 && i % 2 === 0;
      const particle = this.scene.add
        .circle(
          this.sprite.x + Phaser.Math.Between(-12, 12),
          this.sprite.y - Phaser.Math.Between(14, 38),
          Phaser.Math.Between(2, 4),
          isMoss ? 0x65a30d : 0xa8a29e,
          0.95
        )
        .setDepth(11);
      this.scene.tweens.add({
        targets: particle,
        x: particle.x + Phaser.Math.Between(-34, 34),
        y: particle.y + Phaser.Math.Between(-36, 10),
        alpha: 0,
        duration: remainingHp <= 0 ? 480 : 300,
        onComplete: () => particle.destroy(),
      });
    }
  }

  destroy(): void {
    this.sprite.destroy();
    this.shadow.destroy();
    this.underGlow?.destroy();
    this.alertIcon?.destroy();
  }
}
