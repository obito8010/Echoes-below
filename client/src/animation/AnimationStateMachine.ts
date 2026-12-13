import type { PlayerMotionState } from "../movement/PlayerController";
import type { CharacterAnimState } from "./AnimationTypes";

export type AttackAnimState =
  | "attack_left"
  | "attack_right"
  | "attack_up"
  | "attack_down";

export type AnimationContextInput = {
  motion: PlayerMotionState;
  isCrawling: boolean;
  isClimbing: boolean;
  isClimbingMoving: boolean;
  isSwimming: boolean;
  hurtRequested: boolean;
  interactRequested: boolean;
  characterId?: "character_a" | "character_b";
  attackRequested?: AttackAnimState | null;
  lowHealth?: boolean;
  partnerRelDir?: -1 | 0 | 1;
  headPatRequested?: boolean;
  headPatReactRequested?: boolean;
  remoteStateOverride?: CharacterAnimState | null;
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

function isAttackState(state: CharacterAnimState): state is AttackAnimState {
  return (
    state === "attack_left" ||
    state === "attack_right" ||
    state === "attack_up" ||
    state === "attack_down"
  );
}

/**
 * Deterministic animation state machine linking movement, traversal modes,
 * directional Echo Claw attacks, double-jump flips, personality idle variants,
 * timed jump/landing sequences, sleep, and sound reactions.
 */
export class AnimationStateMachine {
  private currentState: CharacterAnimState = "idle";
  private stateElapsedMs = 0;
  private stillDurationMs = 0;
  private microActionTimerMs = 2800;
  private microActionKind: "none" | "glance" | "shift" = "none";
  private microActionRemainingMs = 0;

  private idleVariantCooldownMs = 2600;
  private idleVariantRemainingMs = 0;
  private activeIdleVariant: CharacterAnimState | null = null;
  private lastIdleVariant: CharacterAnimState | null = null;
  private worriedCooldownMs = 0;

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
      this.clearIdleVariant();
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
    if (this.worriedCooldownMs > 0) {
      this.worriedCooldownMs = Math.max(0, this.worriedCooldownMs - dtMs);
    }

    const soundImpulse = this.pendingSoundImpulse;
    this.pendingSoundImpulse = 0;

    // 1. Highest-priority reactions: hurt, directional Echo Claw attack, and interaction
    if (input.hurtRequested) {
      this.clearIdleVariant();
      this.transitionTo("hurt", 380);
      this.stillDurationMs = 0;
    } else if (input.remoteStateOverride) {
      this.clearIdleVariant();
      this.setState(input.remoteStateOverride);
      const forcedFacing: -1 | 1 =
        input.remoteStateOverride === "attack_left"
          ? -1
          : input.remoteStateOverride === "attack_right"
          ? 1
          : (input.remoteStateOverride === "head_pat" ||
              input.remoteStateOverride === "head_pat_react" ||
              input.remoteStateOverride === "idle_wave" ||
              input.remoteStateOverride === "idle_look_partner") &&
            input.partnerRelDir
          ? input.partnerRelDir
          : motion.facing;
      return this.buildSnapshot(previousState, forcedFacing, soundImpulse);
    } else if (
      input.attackRequested &&
      !input.isClimbing &&
      !input.isSwimming &&
      this.currentState !== "hurt"
    ) {
      this.clearIdleVariant();
      this.transitionTo(input.attackRequested, 230);
      this.stillDurationMs = 0;
    } else if (
      input.interactRequested &&
      motion.isGrounded &&
      this.currentState !== "hurt" &&
      !isAttackState(this.currentState)
    ) {
      this.clearIdleVariant();
      this.transitionTo("interaction", 440);
      this.stillDurationMs = 0;
    }

    // 2. Active non-interruptible states (hurt / attack / interaction)
    if (
      (this.currentState === "hurt" ||
        this.currentState === "interaction" ||
        isAttackState(this.currentState)) &&
      this.timedLockRemainingMs > 0
    ) {
      const atkFacing: -1 | 1 =
        this.currentState === "attack_left"
          ? -1
          : this.currentState === "attack_right"
          ? 1
          : motion.facing;
      return this.buildSnapshot(previousState, atkFacing, soundImpulse);
    }

    // 3. Traversal overrides: climbing and swimming
    if (input.isClimbing) {
      this.stillDurationMs = 0;
      this.clearIdleVariant();
      this.setState("climbing");
      return this.buildSnapshot(previousState, motion.facing, soundImpulse);
    }

    if (input.isSwimming) {
      this.stillDurationMs = 0;
      this.clearIdleVariant();
      this.setState("swimming");
      return this.buildSnapshot(previousState, motion.facing, soundImpulse);
    }

    // 4. Jump start sequence: mid-air double jump plays flip sequence cleanly
    if (motion.justDoubleJumped) {
      this.stillDurationMs = 0;
      this.clearIdleVariant();
      this.transitionTo("double_jump_flip", 310);
      return this.buildSnapshot(previousState, motion.facing, soundImpulse);
    }

    if (motion.justJumped) {
      this.stillDurationMs = 0;
      this.clearIdleVariant();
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

    // 5. Landing detection: overrides double-jump flip cleanly on touchdown
    if (motion.justLanded) {
      this.stillDurationMs = 0;
      this.clearIdleVariant();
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

    if (
      this.currentState === "double_jump_flip" &&
      !motion.isGrounded &&
      this.timedLockRemainingMs > 0
    ) {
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
      this.clearIdleVariant();
      this.setState(motion.isFalling ? "falling" : "rising");
      return this.buildSnapshot(previousState, motion.facing, soundImpulse);
    }

    // 7. Grounded locomotion: crawling, walking, running, idle -> personality idle / breathing -> sleeping
    if (input.isCrawling) {
      this.stillDurationMs = 0;
      this.clearIdleVariant();
      this.setState("crawling");
      return this.buildSnapshot(previousState, motion.facing, soundImpulse);
    }

    if (absVx >= this.config.runSpeedThreshold) {
      this.stillDurationMs = 0;
      this.clearIdleVariant();
      this.setState("running");
      return this.buildSnapshot(previousState, motion.facing, soundImpulse);
    }

    if (absVx >= this.config.walkSpeedThreshold) {
      this.stillDurationMs = 0;
      this.clearIdleVariant();
      this.setState("walking");
      return this.buildSnapshot(previousState, motion.facing, soundImpulse);
    }

    // Co-op safe-idle head pat & bashful reaction
    if (input.headPatRequested) {
      this.activeIdleVariant = "head_pat";
      this.idleVariantRemainingMs = 900;
      this.idleVariantCooldownMs = 6000;
      this.setState("head_pat");
      const patFacing: -1 | 1 =
        input.partnerRelDir
          ? input.partnerRelDir
          : motion.facing;
      return this.buildSnapshot(previousState, patFacing, soundImpulse);
    }
    if (input.headPatReactRequested) {
      this.activeIdleVariant = "head_pat_react";
      this.idleVariantRemainingMs = 950;
      this.idleVariantCooldownMs = 6000;
      this.setState("head_pat_react");
      const reactFacing: -1 | 1 =
        input.partnerRelDir
          ? input.partnerRelDir
          : motion.facing;
      return this.buildSnapshot(previousState, reactFacing, soundImpulse);
    }

    // Still on ground: remain awake & expressive with breathing + randomized personality idle variants
    this.stillDurationMs += dtMs;
    this.updateIdleMicroActions(dtMs);

    if (this.activeIdleVariant && this.idleVariantRemainingMs > 0) {
      this.idleVariantRemainingMs = Math.max(0, this.idleVariantRemainingMs - dtMs);
      this.setState(this.activeIdleVariant);
      const keepPartnerFacing =
        this.currentState === "head_pat" ||
        this.currentState === "head_pat_react" ||
        this.currentState === "idle_look_partner" ||
        this.currentState === "idle_wave";
      const facing =
        keepPartnerFacing && input.partnerRelDir
          ? input.partnerRelDir
          : motion.facing;
      if (this.idleVariantRemainingMs === 0) {
        this.activeIdleVariant = null;
      }
      return this.buildSnapshot(previousState, facing, soundImpulse);
    }

    if (this.stillDurationMs >= this.config.idleToBreathingMs) {
      this.idleVariantCooldownMs = Math.max(0, this.idleVariantCooldownMs - dtMs);
      if (
        this.stillDurationMs >= 2400 &&
        this.idleVariantCooldownMs <= 0
      ) {
        const picked = this.pickIdlePersonalityVariant(
          Boolean(input.lowHealth),
          input.characterId
        );
        if (picked) {
          this.activeIdleVariant = picked;
          this.lastIdleVariant = picked;
          this.idleVariantRemainingMs = 1250;
          this.idleVariantCooldownMs = 4200;
          if (picked === "worried_idle") {
            this.worriedCooldownMs = 13500;
          }
          this.setState(picked);
          const pickFacing =
            (picked === "idle_look_partner" || picked === "idle_wave") &&
            input.partnerRelDir
              ? input.partnerRelDir
              : picked === "idle_look_partner"
              ? ((motion.facing === 1 ? -1 : 1) as -1 | 1)
              : motion.facing;
          return this.buildSnapshot(previousState, pickFacing, soundImpulse);
        }
      }
      this.setState("breathing");
    } else {
      this.setState("idle");
    }

    const idleFacing: -1 | 1 =
      this.microActionKind === "glance" &&
      input.partnerRelDir
        ? input.partnerRelDir
        : motion.facing;
    return this.buildSnapshot(previousState, idleFacing, soundImpulse);
  }

  private clearIdleVariant(): void {
    this.activeIdleVariant = null;
    this.idleVariantRemainingMs = 0;
  }

  private pickIdlePersonalityVariant(
    lowHealth: boolean,
    characterId?: "character_a" | "character_b"
  ): CharacterAnimState | null {
    if (lowHealth && this.worriedCooldownMs <= 0) {
      return "worried_idle";
    }
    // Ash-Kip: stretch, yawn, look toward Frost-Kip, wave toward Frost-Kip
    // Frost-Kip: stretch, yawn, look toward Ash-Kip, confused, wave toward Ash-Kip
    const pool: CharacterAnimState[] =
      characterId === "character_a"
        ? ["idle_stretch", "idle_yawn", "idle_look_partner", "idle_wave"]
        : [
            "idle_stretch",
            "idle_yawn",
            "idle_confused",
            "idle_look_partner",
            "idle_wave",
          ];
    const filtered = pool.filter((v) => v !== this.lastIdleVariant);
    const choices = filtered.length > 0 ? filtered : pool;
    const idx = Math.floor(Math.random() * choices.length);
    return choices[idx] ?? null;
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
