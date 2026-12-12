import Phaser from "phaser";
import type {
  CharacterAnimState,
  PoseAnchor,
  SecondaryAttachmentConfig,
} from "./AnimationTypes";

type AttachmentRuntime = {
  config: SecondaryAttachmentConfig;
  sprite: Phaser.GameObjects.Image;
  angleDeg: number;
  angularVelocity: number;
};

/**
 * Simulates layered secondary motion (ears, tails, antennae, hair, ribbons)
 * using damped spring physics driven by character velocity, jumps, landings,
 * and environmental sound impulses.
 */
export class SecondaryMotionController {
  private readonly runtimes: AttachmentRuntime[] = [];
  private windPhase = 0;

  constructor(
    scene: Phaser.Scene,
    attachments: SecondaryAttachmentConfig[],
    depth: number
  ) {
    for (const config of attachments) {
      const sprite = scene.add.image(0, 0, config.textureKey);
      sprite.setOrigin(config.originX, config.originY);
      sprite.setDepth(depth);
      this.runtimes.push({
        config,
        sprite,
        angleDeg: config.baseAngleDeg,
        angularVelocity: 0,
      });
    }
  }

  applyImpulse(strengthDeg: number): void {
    for (const item of this.runtimes) {
      item.angularVelocity += strengthDeg * item.config.soundPerkMultiplier;
    }
  }

  update(
    deltaMs: number,
    spriteX: number,
    spriteY: number,
    facing: -1 | 1,
    velocityX: number,
    velocityY: number,
    animState: CharacterAnimState,
    anchorPose: PoseAnchor
  ): void {
    const dt = Math.min(deltaMs, 40) / 1000;
    this.windPhase += dt * 2.2;

    const sleepDroop = animState === "sleeping" ? 26 : 0;

    for (let i = 0; i < this.runtimes.length; i += 1) {
      const item = this.runtimes[i];
      const cfg = item.config;

      const baseOffsetX =
        cfg.anchor === "head" ? anchorPose.headOffsetX : anchorPose.backOffsetX;
      const baseOffsetY =
        cfg.anchor === "head" ? anchorPose.headOffsetY : anchorPose.backOffsetY;

      const worldX = spriteX + (baseOffsetX + cfg.offsetX) * facing;
      const worldY = spriteY + baseOffsetY + cfg.offsetY;

      // Target angle combines rest angle, velocity trail, vertical drag, and gentle sway
      const sway = Math.sin(this.windPhase + i * 1.1) * 4;
      const horizontalTrail = (-velocityX * facing * cfg.velocityDrag) * 0.09;
      const verticalDrag = (velocityY * 0.03) * (cfg.gravityBiasDeg >= 0 ? 1 : -0.4);
      const targetAngle =
        cfg.baseAngleDeg +
        sway +
        horizontalTrail +
        verticalDrag +
        sleepDroop * (cfg.gravityBiasDeg >= 0 ? 0.6 : -0.5);

      const displacement = targetAngle - item.angleDeg;
      const springForce = displacement * cfg.stiffness;
      item.angularVelocity += springForce * dt;
      item.angularVelocity *= Math.exp(-cfg.damping * dt);
      item.angleDeg += item.angularVelocity * dt;

      item.sprite.setPosition(worldX, worldY);
      item.sprite.setFlipX(facing < 0);
      item.sprite.setAngle(item.angleDeg * facing);
    }
  }

  destroy(): void {
    for (const item of this.runtimes) {
      item.sprite.destroy();
    }
    this.runtimes.length = 0;
  }
}
