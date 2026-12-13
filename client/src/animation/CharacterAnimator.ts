import Phaser from "phaser";
import {
  AnimationStateMachine,
  type AnimationContextInput,
  type SoundReactionEvent,
} from "./AnimationStateMachine";
import type {
  CharacterAnimState,
  CharacterAnimationManifest,
  EyeAnimState,
} from "./AnimationTypes";
import { SecondaryMotionController } from "./SecondaryMotionController";

/**
 * Reusable layered character animator for both Character I and Character II.
 * Combines frame-based body animations, an independent eye/blink layer,
 * damped secondary motion layers, and environmental sound reactions.
 */
export class CharacterAnimator {
  private readonly stateMachine: AnimationStateMachine;
  private readonly eyeSprite: Phaser.GameObjects.Sprite | null;
  private readonly secondaryMotion: SecondaryMotionController | null;
  private readonly animKeyPrefix: string;

  private blinkTimerMs = 2600;
  private blinkPhaseMs = 0;
  private isBlinking = false;
  private currentAnim: CharacterAnimState | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly sprite: Phaser.Physics.Arcade.Sprite,
    private readonly aura: Phaser.GameObjects.Arc,
    private readonly manifest: CharacterAnimationManifest
  ) {
    this.animKeyPrefix = `${manifest.characterId}-${manifest.spritesheetKey}`;
    this.registerAnimations();

    this.stateMachine = new AnimationStateMachine({
      walkSpeedThreshold: manifest.walkSpeedThreshold,
      runSpeedThreshold: manifest.runSpeedThreshold,
      heavyLandingSpeedThreshold: manifest.heavyLandingSpeedThreshold,
      heavyLandingFallDistance: manifest.heavyLandingFallDistance,
      idleToBreathingMs: manifest.idleToBreathingMs,
      idleToSleepMs: manifest.idleToSleepMs,
    });

    if (!manifest.useEmbeddedArtwork && manifest.eyeSpritesheetKey) {
      this.eyeSprite = scene.add.sprite(
        sprite.x,
        sprite.y - 36,
        manifest.eyeSpritesheetKey,
        0
      );
      this.eyeSprite.setDepth(sprite.depth + 2);
    } else {
      this.eyeSprite = null;
    }

    if (!manifest.useEmbeddedArtwork && manifest.attachments.length > 0) {
      this.secondaryMotion = new SecondaryMotionController(
        scene,
        manifest.attachments,
        sprite.depth + 1
      );
    } else {
      this.secondaryMotion = null;
    }

    this.playClip("idle");
  }

  getCurrentState(): CharacterAnimState {
    return this.stateMachine.getState();
  }

  reactToSound(event: SoundReactionEvent): void {
    this.stateMachine.reactToSound(event);
    this.secondaryMotion?.applyImpulse(-160 * event.intensity);
  }

  update(deltaMs: number, input: AnimationContextInput): CharacterAnimState {
    const snapshot = this.stateMachine.update(deltaMs, {
      ...input,
      characterId: input.characterId ?? this.manifest.characterId,
    });
    const { state } = snapshot;

    if (snapshot.justChanged || this.currentAnim !== state) {
      this.playClip(state);
    }

    // Pause climb/crawl/swim cycle cleanly when holding still in that mode
    if (state === "climbing" && !input.isClimbingMoving) {
      this.sprite.anims.pause();
    } else if (state === "crawling" && Math.abs(input.motion.velocityX) < 8) {
      this.sprite.anims.pause();
    } else if (this.sprite.anims.isPaused) {
      this.sprite.anims.resume();
    }

    if (input.motion.justJumped) {
      this.secondaryMotion?.applyImpulse(140);
    } else if (input.motion.justLanded) {
      const heavy = state === "landing_heavy";
      this.secondaryMotion?.applyImpulse(heavy ? 290 : 130);
    } else if (snapshot.soundImpulse > 0) {
      this.secondaryMotion?.applyImpulse(-150 * snapshot.soundImpulse);
    }

    if (state === "attack_left" || state === "attack_right") {
      // Uploaded directional slash frames already face their respective direction
      this.sprite.setFlipX(false);
    } else {
      this.sprite.setFlipX(snapshot.visualFacing < 0);
    }

    const anchor = this.manifest.poseAnchors[state];
    if (this.eyeSprite) {
      this.updateEyes(deltaMs, snapshot.visualFacing, anchor.eyeOffsetX, anchor.eyeOffsetY, anchor.eyeVisible, anchor.forceEyes);
    }

    this.secondaryMotion?.update(
      deltaMs,
      this.sprite.x,
      this.sprite.y,
      snapshot.visualFacing,
      input.motion.velocityX,
      input.motion.velocityY,
      state,
      anchor
    );

    this.aura.setPosition(this.sprite.x, this.sprite.y - 24);
    return state;
  }

  destroy(): void {
    this.eyeSprite?.destroy();
    this.secondaryMotion?.destroy();
  }

  private registerAnimations(): void {
    for (const clip of Object.values(this.manifest.clips)) {
      const animKey = `${this.animKeyPrefix}-${clip.state}`;
      if (this.scene.anims.exists(animKey)) {
        continue;
      }
      this.scene.anims.create({
        key: animKey,
        frames: this.scene.anims.generateFrameNumbers(
          this.manifest.spritesheetKey,
          { frames: clip.frames }
        ),
        frameRate: clip.frameRate,
        repeat: clip.repeat,
      });
    }
  }

  private playClip(state: CharacterAnimState): void {
    this.currentAnim = state;
    const animKey = `${this.animKeyPrefix}-${state}`;
    this.sprite.play(animKey, true);
  }

  private updateEyes(
    deltaMs: number,
    facing: -1 | 1,
    offsetX: number,
    offsetY: number,
    visible: boolean,
    forced?: EyeAnimState
  ): void {
    if (!this.eyeSprite) {
      return;
    }
    this.eyeSprite.setVisible(visible);
    if (!visible) {
      return;
    }

    this.eyeSprite.setPosition(
      this.sprite.x + offsetX * facing,
      this.sprite.y + offsetY
    );
    this.eyeSprite.setFlipX(facing < 0);

    if (forced) {
      const frameByState: Record<EyeAnimState, number> = {
        open: 0,
        half: 1,
        closed: 2,
        squint: 3,
      };
      this.eyeSprite.setFrame(frameByState[forced]);
      return;
    }

    if (this.isBlinking) {
      this.blinkPhaseMs += deltaMs;
      if (this.blinkPhaseMs < 55) {
        this.eyeSprite.setFrame(1); // half
      } else if (this.blinkPhaseMs < 145) {
        this.eyeSprite.setFrame(2); // closed
      } else if (this.blinkPhaseMs < 200) {
        this.eyeSprite.setFrame(1); // half opening
      } else {
        this.isBlinking = false;
        this.blinkPhaseMs = 0;
        this.blinkTimerMs = Phaser.Math.Between(2200, 4800);
        this.eyeSprite.setFrame(0);
      }
      return;
    }

    this.eyeSprite.setFrame(0);
    this.blinkTimerMs -= deltaMs;
    if (this.blinkTimerMs <= 0) {
      this.isBlinking = true;
      this.blinkPhaseMs = 0;
    }
  }
}
