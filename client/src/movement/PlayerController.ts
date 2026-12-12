import type Phaser from "phaser";
import {
  DEFAULT_MOVEMENT_CONFIG,
  type PlayerMovementConfig,
} from "./MovementConfig";

export type MovementEnvironmentMode =
  | "normal"
  | "crawling"
  | "climbing"
  | "swimming";

export type MovementInput = {
  moveX: -1 | 0 | 1;
  jumpPressed: boolean;
  jumpHeld: boolean;
  jumpJustReleased: boolean;
  verticalMove?: -1 | 0 | 1;
  speedMultiplier?: number;
  environmentMode?: MovementEnvironmentMode;
};

export type PlayerMotionState = {
  isGrounded: boolean;
  isFalling: boolean;
  justLanded: boolean;
  justJumped: boolean;
  justDoubleJumped: boolean;
  landingSpeed: number;
  fallDistance: number;
  facing: -1 | 1;
  velocityX: number;
  velocityY: number;
};

/**
 * Reusable 2D platformer movement controller shared by both playable character slots.
 * Supports normal platforming, double jumping, crawling, climbing, and swimming traversal modes.
 */
export class PlayerController {
  private wasGrounded = false;
  private coyoteTimerMs = 0;
  private jumpBufferTimerMs = 0;
  private remainingAirJumps = 0;
  private peakAirY = 0;
  private previousVy = 0;
  private facing: -1 | 1 = 1;

  constructor(
    private readonly sprite: Phaser.Physics.Arcade.Sprite,
    private readonly config: PlayerMovementConfig = DEFAULT_MOVEMENT_CONFIG
  ) {
    const body = this.getBody();
    body.setAllowGravity(true);
    body.setGravityY(0);
    body.setMaxVelocity(this.config.moveSpeed, this.config.maxFallSpeed);
    body.setCollideWorldBounds(true);
    this.peakAirY = this.sprite.y;
    this.remainingAirJumps = this.config.maxAirJumps;
  }

  getSprite(): Phaser.Physics.Arcade.Sprite {
    return this.sprite;
  }

  resetPosition(x: number, y: number): void {
    const body = this.getBody();
    this.sprite.setPosition(x, y);
    body.setVelocity(0, 0);
    this.coyoteTimerMs = 0;
    this.jumpBufferTimerMs = 0;
    this.remainingAirJumps = this.config.maxAirJumps;
    this.peakAirY = y;
    this.previousVy = 0;
    this.wasGrounded = false;
  }

  update(deltaMs: number, input: MovementInput): PlayerMotionState {
    // Clamp step to prevent huge frame spikes from tunneling platforms
    const clampedMs = Math.min(deltaMs, 25);
    const dt = clampedMs / 1000;
    const body = this.getBody();
    const mode = input.environmentMode ?? "normal";

    const isGrounded = body.blocked.down || body.touching.down;
    const justLanded = isGrounded && !this.wasGrounded;
    const landingSpeed = justLanded ? Math.max(0, this.previousVy) : 0;
    const fallDistance = justLanded
      ? Math.max(0, this.sprite.y - this.peakAirY)
      : 0;

    if (input.moveX !== 0) {
      this.facing = input.moveX;
    }

    // Climbing traversal mode suspends gravity and drives vertical movement
    if (mode === "climbing") {
      body.setAllowGravity(false);
      body.setAccelerationY(0);
      const climbSpeed = 165;
      const vx = input.moveX * (climbSpeed * 0.75);
      const vy = (input.verticalMove ?? 0) * climbSpeed;
      body.setVelocity(vx, vy);

      this.wasGrounded = isGrounded;
      this.coyoteTimerMs = this.config.coyoteTimeMs;
      this.remainingAirJumps = this.config.maxAirJumps;
      this.previousVy = vy;
      return {
        isGrounded: false,
        isFalling: false,
        justLanded: false,
        justJumped: false,
        justDoubleJumped: false,
        landingSpeed: 0,
        fallDistance: 0,
        facing: this.facing,
        velocityX: vx,
        velocityY: vy,
      };
    }

    body.setAllowGravity(true);

    // Swimming mode: buoyant low gravity and gentle upward strokes
    if (mode === "swimming") {
      body.setGravityY(-this.config.gravityY * 0.72);
      body.setAccelerationY(0);

      const swimMaxVx = this.config.moveSpeed * 0.65;
      const nextVx = this.approach(
        body.velocity.x,
        input.moveX * swimMaxVx,
        this.config.airAcceleration * dt
      );
      body.setVelocityX(nextVx);

      let justJumped = false;
      if (input.jumpPressed) {
        body.setVelocityY(-240);
        justJumped = true;
      } else if ((input.verticalMove ?? 0) > 0) {
        body.setVelocityY(Math.min(220, body.velocity.y + 420 * dt));
      } else if (body.velocity.y > 160) {
        body.setVelocityY(160);
      }

      this.wasGrounded = isGrounded;
      this.remainingAirJumps = this.config.maxAirJumps;
      this.previousVy = body.velocity.y;
      return {
        isGrounded,
        isFalling: false,
        justLanded,
        justJumped,
        justDoubleJumped: false,
        landingSpeed,
        fallDistance,
        facing: this.facing,
        velocityX: body.velocity.x,
        velocityY: body.velocity.y,
      };
    }

    body.setGravityY(0);

    if (isGrounded) {
      this.coyoteTimerMs = this.config.coyoteTimeMs;
      this.remainingAirJumps = this.config.maxAirJumps;
      this.peakAirY = this.sprite.y;
    } else {
      this.coyoteTimerMs = Math.max(0, this.coyoteTimerMs - clampedMs);
      if (this.sprite.y < this.peakAirY) {
        this.peakAirY = this.sprite.y;
      }
    }

    if (input.jumpPressed) {
      this.jumpBufferTimerMs = this.config.jumpBufferMs;
    } else {
      this.jumpBufferTimerMs = Math.max(0, this.jumpBufferTimerMs - clampedMs);
    }

    const modeMultiplier = mode === "crawling" ? 0.45 : 1;
    const speedMultiplier = (input.speedMultiplier ?? 1) * modeMultiplier;
    const targetVx = input.moveX * this.config.moveSpeed * speedMultiplier;
    const currentVx = body.velocity.x;
    const rate =
      input.moveX !== 0
        ? isGrounded
          ? this.config.groundAcceleration
          : this.config.airAcceleration
        : isGrounded
        ? this.config.groundDeceleration
        : this.config.airDeceleration;

    const nextVx = this.approach(currentVx, targetVx, rate * dt);
    body.setVelocityX(nextVx);

    let justJumped = false;
    let justDoubleJumped = false;
    if (
      mode !== "crawling" &&
      this.jumpBufferTimerMs > 0 &&
      this.coyoteTimerMs > 0
    ) {
      body.setVelocityY(this.config.jumpVelocity);
      this.jumpBufferTimerMs = 0;
      this.coyoteTimerMs = 0;
      this.peakAirY = this.sprite.y;
      justJumped = true;
    } else if (
      mode !== "crawling" &&
      input.jumpPressed &&
      !isGrounded &&
      this.coyoteTimerMs <= 0 &&
      this.remainingAirJumps > 0
    ) {
      body.setVelocityY(this.config.doubleJumpVelocity);
      this.remainingAirJumps -= 1;
      this.jumpBufferTimerMs = 0;
      this.peakAirY = this.sprite.y;
      justJumped = true;
      justDoubleJumped = true;
    }

    if (
      input.jumpJustReleased &&
      !input.jumpHeld &&
      body.velocity.y < -120
    ) {
      body.setVelocityY(body.velocity.y * this.config.jumpCutMultiplier);
    }

    if (!isGrounded && body.velocity.y > 0) {
      body.setAccelerationY(this.config.fallGravityExtraY);
    } else {
      body.setAccelerationY(0);
    }

    if (body.velocity.y > this.config.maxFallSpeed) {
      body.setVelocityY(this.config.maxFallSpeed);
    }

    const isFalling = !isGrounded && body.velocity.y > 40;
    const state: PlayerMotionState = {
      isGrounded,
      isFalling,
      justLanded,
      justJumped,
      justDoubleJumped,
      landingSpeed,
      fallDistance,
      facing: this.facing,
      velocityX: body.velocity.x,
      velocityY: body.velocity.y,
    };

    this.wasGrounded = isGrounded;
    this.previousVy = body.velocity.y;
    return state;
  }

  private getBody(): Phaser.Physics.Arcade.Body {
    return this.sprite.body as Phaser.Physics.Arcade.Body;
  }

  private approach(current: number, target: number, maxDelta: number): number {
    if (Math.abs(target - current) <= maxDelta) {
      return target;
    }
    return current + Math.sign(target - current) * maxDelta;
  }
}
