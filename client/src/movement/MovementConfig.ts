export type PlayerMovementConfig = {
  moveSpeed: number;
  groundAcceleration: number;
  groundDeceleration: number;
  airAcceleration: number;
  airDeceleration: number;
  jumpVelocity: number;
  doubleJumpVelocity: number;
  maxAirJumps: number;
  jumpCutMultiplier: number;
  gravityY: number;
  fallGravityExtraY: number;
  maxFallSpeed: number;
  coyoteTimeMs: number;
  jumpBufferMs: number;
};

export const DEFAULT_MOVEMENT_CONFIG: PlayerMovementConfig = {
  moveSpeed: 310,
  groundAcceleration: 2600,
  groundDeceleration: 3000,
  airAcceleration: 1850,
  airDeceleration: 1100,
  jumpVelocity: -610,
  doubleJumpVelocity: -550,
  maxAirJumps: 1,
  jumpCutMultiplier: 0.48,
  gravityY: 1350,
  fallGravityExtraY: 480,
  maxFallSpeed: 820,
  coyoteTimeMs: 115,
  jumpBufferMs: 125,
};
