export type CharacterAnimState =
  | "idle"
  | "breathing"
  | "walking"
  | "running"
  | "jump_anticipation"
  | "jump_takeoff"
  | "rising"
  | "falling"
  | "landing_light"
  | "landing_heavy"
  | "climbing"
  | "crawling"
  | "swimming"
  | "hurt"
  | "interaction"
  | "sleeping";

export type EyeAnimState = "open" | "half" | "closed" | "squint";

export type AnimClipSpec = {
  state: CharacterAnimState;
  frames: number[];
  frameRate: number;
  repeat: number; // -1 for loop, 0 for play once
};

export type PoseAnchor = {
  headOffsetX: number;
  headOffsetY: number;
  backOffsetX: number;
  backOffsetY: number;
  eyeOffsetX: number;
  eyeOffsetY: number;
  eyeVisible: boolean;
  forceEyes?: EyeAnimState;
};

export type SecondaryAttachmentConfig = {
  id: string;
  anchor: "head" | "back";
  offsetX: number;
  offsetY: number;
  textureKey: string;
  originX: number;
  originY: number;
  baseAngleDeg: number;
  stiffness: number;
  damping: number;
  velocityDrag: number;
  gravityBiasDeg: number;
  soundPerkMultiplier: number;
};

export type CharacterAnimationManifest = {
  characterId: "character_a" | "character_b";
  spritesheetKey: string;
  eyeSpritesheetKey?: string;
  useEmbeddedArtwork?: boolean;
  bodyOffsetX?: number;
  bodyOffsetY?: number;
  frameWidth: number;
  frameHeight: number;
  clips: Record<CharacterAnimState, AnimClipSpec>;
  poseAnchors: Record<CharacterAnimState, PoseAnchor>;
  attachments: SecondaryAttachmentConfig[];
  walkSpeedThreshold: number;
  runSpeedThreshold: number;
  heavyLandingSpeedThreshold: number;
  heavyLandingFallDistance: number;
  idleToBreathingMs: number;
  idleToSleepMs: number;
};
