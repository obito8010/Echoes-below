import type Phaser from "phaser";
import type { CharacterSlotId } from "../lobby/TeamSession";
import type {
  CharacterAnimState,
  CharacterAnimationManifest,
  PoseAnchor,
} from "./AnimationTypes";
import { ensurePlaceholderCharacterManifest } from "./PlaceholderSpriteBuilder";

export const ASH_KIP_SPRITESHEET_KEY = "char-ash-kip";
export const ASH_KIP_SHEET_URL = "/assets/characters/ash_kip/ash_kip_sheet.png";
export const ASH_KIP_PORTRAIT_URL = "/assets/characters/ash_kip/portrait.png";

export const FROST_KIP_SPRITESHEET_KEY = "char-frost-kip";
export const FROST_KIP_SHEET_URL = "/assets/characters/frost_kip/frost_kip_sheet.png";
export const FROST_KIP_PORTRAIT_URL = "/assets/characters/frost_kip/portrait.png";

const NEUTRAL_ANCHOR: PoseAnchor = {
  headOffsetX: 0,
  headOffsetY: -44,
  backOffsetX: -12,
  backOffsetY: -18,
  eyeOffsetX: 0,
  eyeOffsetY: 0,
  eyeVisible: false,
};

function neutralPoseAnchors(): Record<CharacterAnimState, PoseAnchor> {
  return {
    idle: NEUTRAL_ANCHOR,
    breathing: NEUTRAL_ANCHOR,
    walking: NEUTRAL_ANCHOR,
    running: NEUTRAL_ANCHOR,
    jump_anticipation: NEUTRAL_ANCHOR,
    jump_takeoff: NEUTRAL_ANCHOR,
    double_jump_flip: NEUTRAL_ANCHOR,
    rising: NEUTRAL_ANCHOR,
    falling: NEUTRAL_ANCHOR,
    landing_light: NEUTRAL_ANCHOR,
    landing_heavy: NEUTRAL_ANCHOR,
    climbing: NEUTRAL_ANCHOR,
    crawling: NEUTRAL_ANCHOR,
    swimming: NEUTRAL_ANCHOR,
    hurt: NEUTRAL_ANCHOR,
    interaction: NEUTRAL_ANCHOR,
    sleeping: NEUTRAL_ANCHOR,
    attack_left: NEUTRAL_ANCHOR,
    attack_right: NEUTRAL_ANCHOR,
    attack_up: NEUTRAL_ANCHOR,
    attack_down: NEUTRAL_ANCHOR,
    idle_stretch: NEUTRAL_ANCHOR,
    idle_yawn: NEUTRAL_ANCHOR,
    idle_confused: NEUTRAL_ANCHOR,
    idle_wave: NEUTRAL_ANCHOR,
    idle_look_partner: NEUTRAL_ANCHOR,
    head_pat: NEUTRAL_ANCHOR,
    head_pat_react: NEUTRAL_ANCHOR,
    worried_idle: NEUTRAL_ANCHOR,
  };
}

/**
 * Shared animation manifest builder for extracted 70-frame 128x128 character sheets
 * (THE ASH-KIP and THE FROST-KIP) preserving original painted artwork.
 */
function buildExtractedCharacterManifest(
  scene: Phaser.Scene,
  characterId: CharacterSlotId,
  spritesheetKey: string
): CharacterAnimationManifest {
  if (!scene.textures.exists(spritesheetKey)) {
    return ensurePlaceholderCharacterManifest(scene, characterId);
  }

  const headPatFrames =
    characterId === "character_a" ? [38, 1, 38] : [53, 3, 53];

  return {
    characterId,
    spritesheetKey,
    useEmbeddedArtwork: true,
    bodyOffsetX: 48,
    bodyOffsetY: 74,
    frameWidth: 128,
    frameHeight: 128,
    clips: {
      idle: { state: "idle", frames: [0, 1, 2, 3, 2, 1], frameRate: 4, repeat: -1 },
      breathing: { state: "breathing", frames: [0, 1, 2, 3, 4, 3, 2, 1], frameRate: 5, repeat: -1 },
      walking: { state: "walking", frames: [5, 6, 7, 8, 9, 10, 11], frameRate: 11, repeat: -1 },
      running: { state: "running", frames: [12, 13, 14, 15, 16, 17, 18], frameRate: 14, repeat: -1 },
      jump_anticipation: { state: "jump_anticipation", frames: [19], frameRate: 16, repeat: 0 },
      jump_takeoff: { state: "jump_takeoff", frames: [20], frameRate: 14, repeat: 0 },
      double_jump_flip: { state: "double_jump_flip", frames: [39, 40, 41, 42, 43], frameRate: 16, repeat: 0 },
      rising: { state: "rising", frames: [21, 22], frameRate: 10, repeat: -1 },
      falling: { state: "falling", frames: [22, 21], frameRate: 7, repeat: -1 },
      landing_light: { state: "landing_light", frames: [19, 2], frameRate: 12, repeat: 0 },
      landing_heavy: { state: "landing_heavy", frames: [36, 19, 2], frameRate: 10, repeat: 0 },
      climbing: { state: "climbing", frames: [23, 24, 25, 26, 27], frameRate: 9, repeat: -1 },
      crawling: { state: "crawling", frames: [36, 12], frameRate: 5, repeat: -1 },
      swimming: { state: "swimming", frames: [28, 29, 30, 31, 32], frameRate: 8, repeat: -1 },
      hurt: { state: "hurt", frames: [33, 34, 35], frameRate: 8, repeat: 0 },
      interaction: { state: "interaction", frames: [38, 1], frameRate: 5, repeat: 0 },
      sleeping: { state: "sleeping", frames: [37], frameRate: 2, repeat: -1 },
      attack_up: { state: "attack_up", frames: [54, 55, 56, 57], frameRate: 18, repeat: 0 },
      attack_down: { state: "attack_down", frames: [58, 59, 60, 61], frameRate: 18, repeat: 0 },
      attack_left: { state: "attack_left", frames: [62, 63, 64, 65], frameRate: 18, repeat: 0 },
      attack_right: { state: "attack_right", frames: [66, 67, 68, 69], frameRate: 18, repeat: 0 },
      idle_yawn: { state: "idle_yawn", frames: [44, 45, 48, 0], frameRate: 4, repeat: 0 },
      idle_stretch: { state: "idle_stretch", frames: [45, 46, 47, 48], frameRate: 4, repeat: 0 },
      idle_confused: { state: "idle_confused", frames: [49, 50, 51, 52, 53], frameRate: 5, repeat: 0 },
      idle_wave: { state: "idle_wave", frames: [38, 43, 39, 43, 0], frameRate: 5, repeat: 0 },
      idle_look_partner: { state: "idle_look_partner", frames: [0, 1, 2, 1], frameRate: 4, repeat: 0 },
      head_pat: { state: "head_pat", frames: headPatFrames, frameRate: 4, repeat: 0 },
      head_pat_react: { state: "head_pat_react", frames: [53, 3, 53], frameRate: 4, repeat: 0 },
      worried_idle: { state: "worried_idle", frames: [49, 51, 52], frameRate: 4, repeat: 0 },
    },
    poseAnchors: neutralPoseAnchors(),
    attachments: [],
    walkSpeedThreshold: 18,
    runSpeedThreshold: 190,
    heavyLandingSpeedThreshold: 560,
    heavyLandingFallDistance: 210,
    idleToBreathingMs: 1600,
    idleToSleepMs: 8000,
  };
}

export function buildAshKipManifest(
  scene: Phaser.Scene
): CharacterAnimationManifest {
  return buildExtractedCharacterManifest(
    scene,
    "character_a",
    ASH_KIP_SPRITESHEET_KEY
  );
}

export function buildFrostKipManifest(
  scene: Phaser.Scene
): CharacterAnimationManifest {
  return buildExtractedCharacterManifest(
    scene,
    "character_b",
    FROST_KIP_SPRITESHEET_KEY
  );
}

/**
 * Resolves the animation manifest for either playable character slot:
 * Character I -> THE ASH-KIP, Character II -> THE FROST-KIP.
 */
export function resolveCharacterManifest(
  scene: Phaser.Scene,
  id: CharacterSlotId
): CharacterAnimationManifest {
  if (id === "character_a") {
    return buildAshKipManifest(scene);
  }
  return buildFrostKipManifest(scene);
}
