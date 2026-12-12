import type { PlayerMotionState } from "../movement/PlayerController";
import type { CharacterAnimState } from "./AnimationTypes";

export type AnimationContextInput = {
  motion: PlayerMotionState;
  isCrawling: boolean;
  isClimbing: boolean;
  isClimbingMoving: boolean;
  isSwimming: boolean;
  hurtRequested: boolean;
  interactRequested: boolean;
};

export type SoundReactionEvent = {
  direction: -1 | 1;
  intensity: number;
  wakeSleeping: boolean;
};

export type AnimationMachineSnapshot = {
  state: CharacterAnimState;
  justChanged: boolean;
  previousState: CharacterAnimState;
  visualFacing: -1 | 1;
  idleMicroAction: "none" | "glance" | "shift";
  soundImpulse: number;
};

export type AnimationMachineConfig = {
  walkSpeedThreshold: number;
  runSpeedThreshold: number;
  heavyLandingSpeedThreshold: number;
  heavyLandingFallDistance: number;
  idleToBreathingMs: number;
  idleToSleepMs: number;
};

const DEFAULT_MACHINE_CONFIG: AnimationMachineConfig = {
  walkSpeedThreshold: 18,
  runSpeedThreshold: 190,
  heavyLandingSpeedThreshold: 560,
  heavyLandingFallDistance: 210,
  idleToBreathingMs: 1400,
  idleToSleepMs: 7500,
};

/**
 * Deterministic animation state machine linking movement, traversal modes,
 * timed jump/landing sequences, idle micro-movements, sleep, and sound reactions.
 */
export class AnimationStateMachine {
  private currentState: CharacterAnimState = "idle";
  private stateElapsedMs = 0;
  private stillDurationMs = 0;
  private microActionTimerMs = 2800;
  private microActionKind: "none" | "glance" | "shift" = "none";
  private microActionRemainingMs = 0;

  private timedLockRemainingMs = 0;
  private soundReactionRemainingMs = 0;
  private soundReactionFacing: -1 | 1 = 1;
  private pendingSoundImpulse = 0;

  constructor(
    private readonly config: AnimationMachineConfig = DEFAULT_MACHINE_CONFIG
  ) {}

  getState(): CharacterAnimState {
    return this.currentState;
  }

  reactToSound(event: SoundReactionEvent): void {
    this.soundReactionFacing = event.direction;
    this.soundReactionRemainingMs = 650;
    this.pendingSoundImpulse = Math.max(
      this.pendingSoundImpulse,
      event.intensity
    );

    if (this.currentState === "sleeping" && event.wakeSleeping) {
      this.stillDurationMs = 0;
      this.currentState = "idle";
      this.stateElapsedMs = 0;
    }
  }

  update(
    deltaMs: number,
    input: AnimationContextInput
  ): AnimationMachineSnapshot {
    const dtMs = Math.min(deltaMs, 50);
    const previousState = this.currentState;
    const { motion } = input;

    this.stateElapsedMs += dtMs;
    if (this.timedLockRemainingMs > 0) {
      this.timedLockRemainingMs = Math.max(0, this.timedLockRemainingMs - dtMs);
    }
    if (this.soundReactionRemainingMs > 0) {
      this.soundReactionRemainingMs = Math.max(
        0,
        this.soundReactionRemainingMs - dtMs
      );
    }

    const soundImpulse = this.pendingSoundImpulse;
    this.pendingSoundImpulse = 0;

    // 1. Highest-priority reactions: hurt and interaction
    if (input.hurtRequested) {
      this.transitionTo("hurt", 380);
      this.stillDurationMs = 0;
    } else if (
      input.interactRequested &&
      motion.isGrounded &&
      this.currentState !== "hurt"
    ) {
      this.transitionTo("interaction", 440);
      this.stillDurationMs = 0;
    }

    // 2. Active non-interruptible states (hurt / interaction)
    if (
      (this.currentState === "hurt" || this.currentState === "interaction") &&
      this.timedLockRemainingMs > 0
    ) {
      return this.buildSnapshot(previousState, motion.facing, soundImpulse);
    }

    // 3. Traversal overrides: climbing and swimming
    if (input.isClimbing) {
      this.stillDurationMs = 0;
      this.setState("climbing");
      return this.buildSnapshot(previousState, motion.facing, soundImpulse);
    }

    if (input.isSwimming) {
      this.stillDurationMs = 0;
      this.setState("swimming");
      return this.buildSnapshot(previousState, motion.facing, soundImpulse);
    }

    // 4. Jump start sequence: mid-air double jump launches straight to takeoff
    if (motion.justDoubleJumped) {
      this.stillDurationMs = 0;
      this.transitionTo("jump_takeoff", 105);
      return this.buildSnapshot(previousState, motion.facing, soundImpulse);
    }

    if (motion.justJumped) {
      this.stillDurationMs = 0;
      this.transitionTo("jump_anticipation", 55);
      return this.buildSnapshot(previousState, motion.facing, soundImpulse);
    }

    if (this.currentState === "jump_anticipation") {
      if (this.timedLockRemainingMs <= 0) {
        this.transitionTo("jump_takeoff", 105);
      }
      return this.buildSnapshot(previousState, motion.facing, soundImpulse);
    }

    if (this.currentState === "jump_takeoff") {
      if (this.timedLockRemainingMs <= 0) {
        this.setState(motion.velocityY > 35 ? "falling" : "rising");
      }
      return this.buildSnapshot(previousState, motion.facing, soundImpulse);
    }

    // 5. Landing detection: choose light vs heavy landing reaction
    if (motion.justLanded) {
      this.stillDurationMs = 0;
      const isHeavy =
        motion.landingSpeed >= this.config.heavyLandingSpeedThreshold ||
        motion.fallDistance >= this.config.heavyLandingFallDistance;
      if (isHeavy) {
        this.transitionTo("landing_heavy", 320);
      } else {
        this.transitionTo("landing_light", 150);
      }
      return this.buildSnapshot(previousState, motion.facing, soundImpulse);
    }

    // Allow moving out of light landing, while heavy landing holds briefly
    const absVx = Math.abs(motion.velocityX);
    if (
      this.currentState === "landing_heavy" &&
      this.timedLockRemainingMs > 0
    ) {
      return this.buildSnapshot(previousState, motion.facing, soundImpulse);
    }
    if (
      this.currentState === "landing_light" &&
      this.timedLockRemainingMs > 0 &&
      absVx < this.config.walkSpeedThreshold
    ) {
      return this.buildSnapshot(previousState, motion.facing, soundImpulse);
    }

    // 6. Airborne states
    if (!motion.isGrounded) {
      this.stillDurationMs = 0;
      this.setState(motion.isFalling ? "falling" : "rising");
      return this.buildSnapshot(previousState, motion.facing, soundImpulse);
    }

    // 7. Grounded locomotion: crawling, walking, running, idle -> breathing -> sleeping
    if (input.isCrawling) {
      this.stillDurationMs = 0;
      this.setState("crawling");
      return this.buildSnapshot(previousState, motion.facing, soundImpulse);
    }

    if (absVx >= this.config.runSpeedThreshold) {
      this.stillDurationMs = 0;
      this.setState("running");
      return this.buildSnapshot(previousState, motion.facing, soundImpulse);
    }

    if (absVx >= this.config.walkSpeedThreshold) {
      this.stillDurationMs = 0;
      this.setState("walking");
      return this.buildSnapshot(previousState, motion.facing, soundImpulse);
    }

    // Still on ground: progress idle -> breathing -> sleeping, with small idle movements
    this.stillDurationMs += dtMs;
    this.updateIdleMicroActions(dtMs);

    if (this.stillDurationMs >= this.config.idleToSleepMs) {
      this.setState("sleeping");
    } else if (this.stillDurationMs >= this.config.idleToBreathingMs) {
      this.setState("breathing");
    } else {
      this.setState("idle");
    }

    return this.buildSnapshot(previousState, motion.facing, soundImpulse);
  }

  private transitionTo(state: CharacterAnimState, lockMs: number): void {
    this.setState(state);
    this.timedLockRemainingMs = lockMs;
  }

  private setState(state: CharacterAnimState): void {
    if (this.currentState !== state) {
      this.currentState = state;
      this.stateElapsedMs = 0;
    }
  }

  private updateIdleMicroActions(dtMs: number): void {
    if (this.microActionRemainingMs > 0) {
      this.microActionRemainingMs = Math.max(
        0,
        this.microActionRemainingMs - dtMs
      );
      if (this.microActionRemainingMs === 0) {
        this.microActionKind = "none";
      }
      return;
    }

    this.microActionTimerMs -= dtMs;
    if (this.microActionTimerMs <= 0) {
      this.microActionKind =
        Math.floor(this.stateElapsedMs) % 2 === 0 ? "glance" : "shift";
      this.microActionRemainingMs = 550;
      this.microActionTimerMs = 2800 + (Math.floor(this.stillDurationMs) % 1800);
    }
  }

  private buildSnapshot(
    previousState: CharacterAnimState,
    motionFacing: -1 | 1,
    soundImpulse: number
  ): AnimationMachineSnapshot {
    const canGlance =
      this.currentState === "idle" || this.currentState === "breathing";
    let visualFacing = motionFacing;
    if (canGlance && this.soundReactionRemainingMs > 0) {
      visualFacing = this.soundReactionFacing;
    } else if (canGlance && this.microActionKind === "glance") {
      visualFacing = motionFacing === 1 ? -1 : 1;
    }

    return {
      state: this.currentState,
      justChanged: this.currentState !== previousState,
      previousState,
      visualFacing,
      idleMicroAction: canGlance ? this.microActionKind : "none",
      soundImpulse,
    };
  }
}
