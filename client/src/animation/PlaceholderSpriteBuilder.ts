import Phaser from "phaser";
import type {
  CharacterAnimState,
  CharacterAnimationManifest,
  PoseAnchor,
} from "./AnimationTypes";

const FRAME_W = 64;
const FRAME_H = 64;
const COLS = 8;
const ROWS = 4;

type FrameDrawSpec = {
  bodyOffsetY: number;
  bodyTiltRad: number;
  torsoH: number;
  torsoW: number;
  headOffsetX: number;
  headOffsetY: number;
  leftFootX: number;
  leftFootY: number;
  rightFootX: number;
  rightFootY: number;
  armReachX: number;
  armReachY: number;
  horizontalPose?: boolean;
  hurtFlash?: boolean;
  interactGlow?: boolean;
};

function defaultSpec(): FrameDrawSpec {
  return {
    bodyOffsetY: 0,
    bodyTiltRad: 0,
    torsoH: 22,
    torsoW: 18,
    headOffsetX: 0,
    headOffsetY: -36,
    leftFootX: -5,
    leftFootY: 0,
    rightFootX: 5,
    rightFootY: 0,
    armReachX: 8,
    armReachY: -22,
  };
}

function getFrameSpecs(): FrameDrawSpec[] {
  const frames: FrameDrawSpec[] = [];

  // 0-1: idle
  frames.push({ ...defaultSpec() });
  frames.push({ ...defaultSpec(), bodyOffsetY: 0.5, headOffsetY: -35.5 });

  // 2-4: breathing
  frames.push({ ...defaultSpec(), torsoW: 18, headOffsetY: -36 });
  frames.push({ ...defaultSpec(), torsoW: 19.5, torsoH: 23, headOffsetY: -37.5 });
  frames.push({ ...defaultSpec(), torsoW: 18.5, torsoH: 22.5, headOffsetY: -36.8 });

  // 5-8: walking (4-frame stride)
  frames.push({ ...defaultSpec(), bodyTiltRad: 0.06, leftFootX: -7, leftFootY: -2, rightFootX: 6, rightFootY: 0 });
  frames.push({ ...defaultSpec(), bodyOffsetY: -1.5, bodyTiltRad: 0.05, headOffsetY: -37.5, leftFootX: -1, leftFootY: 0, rightFootX: 1, rightFootY: -3 });
  frames.push({ ...defaultSpec(), bodyTiltRad: 0.06, leftFootX: 6, leftFootY: 0, rightFootX: -7, rightFootY: -2 });
  frames.push({ ...defaultSpec(), bodyOffsetY: -1.5, bodyTiltRad: 0.05, headOffsetY: -37.5, leftFootX: 1, leftFootY: -3, rightFootX: -1, rightFootY: 0 });

  // 9-12: running (4-frame forward lean)
  frames.push({ ...defaultSpec(), bodyTiltRad: 0.22, headOffsetX: 4, headOffsetY: -34, leftFootX: -11, leftFootY: -4, rightFootX: 10, rightFootY: -1, armReachX: 12, armReachY: -24 });
  frames.push({ ...defaultSpec(), bodyOffsetY: -3, bodyTiltRad: 0.24, headOffsetX: 5, headOffsetY: -36, leftFootX: -2, leftFootY: -2, rightFootX: 4, rightFootY: -6, armReachX: 10, armReachY: -26 });
  frames.push({ ...defaultSpec(), bodyTiltRad: 0.22, headOffsetX: 4, headOffsetY: -34, leftFootX: 10, leftFootY: -1, rightFootX: -11, rightFootY: -4, armReachX: 12, armReachY: -24 });
  frames.push({ ...defaultSpec(), bodyOffsetY: -3, bodyTiltRad: 0.24, headOffsetX: 5, headOffsetY: -36, leftFootX: 4, leftFootY: -6, rightFootX: -2, rightFootY: -2, armReachX: 10, armReachY: -26 });

  // 13: jump_anticipation (coiled crouch)
  frames.push({ ...defaultSpec(), bodyOffsetY: 5, bodyTiltRad: 0.12, torsoH: 18, torsoW: 20, headOffsetX: 2, headOffsetY: -28, leftFootX: -6, rightFootX: 6, armReachX: -7, armReachY: -16 });

  // 14: jump_takeoff (upward push)
  frames.push({ ...defaultSpec(), bodyOffsetY: -4, bodyTiltRad: -0.06, torsoH: 25, torsoW: 16, headOffsetY: -41, leftFootX: -3, leftFootY: 2, rightFootX: 3, rightFootY: -2, armReachX: 7, armReachY: -32 });

  // 15-16: rising
  frames.push({ ...defaultSpec(), bodyOffsetY: -2, bodyTiltRad: 0.05, headOffsetY: -38, leftFootX: -5, leftFootY: -3, rightFootX: 4, rightFootY: -6, armReachX: 8, armReachY: -28 });
  frames.push({ ...defaultSpec(), bodyOffsetY: -3, bodyTiltRad: 0.06, headOffsetY: -39, leftFootX: -4, leftFootY: -4, rightFootX: 5, rightFootY: -5, armReachX: 9, armReachY: -29 });

  // 17-18: falling
  frames.push({ ...defaultSpec(), bodyOffsetY: -1, bodyTiltRad: -0.08, headOffsetY: -36, leftFootX: -6, leftFootY: 2, rightFootX: 5, rightFootY: 1, armReachX: 11, armReachY: -33 });
  frames.push({ ...defaultSpec(), bodyOffsetY: 0, bodyTiltRad: -0.1, headOffsetY: -35, leftFootX: -5, leftFootY: 3, rightFootX: 6, rightFootY: 0, armReachX: 12, armReachY: -34 });

  // 19: landing_light
  frames.push({ ...defaultSpec(), bodyOffsetY: 4, torsoH: 19, torsoW: 20, headOffsetY: -30, leftFootX: -7, rightFootX: 7, armReachX: 9, armReachY: -18 });

  // 20-21: landing_heavy
  frames.push({ ...defaultSpec(), bodyOffsetY: 8, bodyTiltRad: 0.14, torsoH: 16, torsoW: 22, headOffsetX: 3, headOffsetY: -24, leftFootX: -9, rightFootX: 9, armReachX: 11, armReachY: -12 });
  frames.push({ ...defaultSpec(), bodyOffsetY: 5, bodyTiltRad: 0.08, torsoH: 18, torsoW: 20, headOffsetX: 1, headOffsetY: -29, leftFootX: -7, rightFootX: 7, armReachX: 9, armReachY: -16 });

  // 22-23: climbing
  frames.push({ ...defaultSpec(), bodyOffsetY: -2, headOffsetY: -37, leftFootX: -6, leftFootY: -8, rightFootX: 5, rightFootY: -1, armReachX: 6, armReachY: -40 });
  frames.push({ ...defaultSpec(), bodyOffsetY: -4, headOffsetY: -39, leftFootX: -5, leftFootY: -1, rightFootX: 6, rightFootY: -8, armReachX: -6, armReachY: -40 });

  // 24-25: crawling
  frames.push({ ...defaultSpec(), horizontalPose: true, headOffsetX: 14, headOffsetY: -14, leftFootX: -14, leftFootY: -2, rightFootX: -6, rightFootY: 0, armReachX: 10, armReachY: -4 });
  frames.push({ ...defaultSpec(), horizontalPose: true, headOffsetX: 15, headOffsetY: -13, leftFootX: -8, leftFootY: 0, rightFootX: -15, rightFootY: -2, armReachX: 13, armReachY: -5 });

  // 26-27: swimming
  frames.push({ ...defaultSpec(), horizontalPose: true, bodyOffsetY: -8, headOffsetX: 14, headOffsetY: -20, leftFootX: -15, leftFootY: -10, rightFootX: -10, rightFootY: -6, armReachX: 12, armReachY: -12 });
  frames.push({ ...defaultSpec(), horizontalPose: true, bodyOffsetY: -10, headOffsetX: 14, headOffsetY: -21, leftFootX: -10, leftFootY: -6, rightFootX: -15, rightFootY: -10, armReachX: 6, armReachY: -8 });

  // 28-29: hurt
  frames.push({ ...defaultSpec(), bodyOffsetY: -2, bodyTiltRad: -0.28, headOffsetX: -5, headOffsetY: -34, leftFootX: -4, leftFootY: -3, rightFootX: 6, rightFootY: -1, armReachX: -10, armReachY: -26, hurtFlash: true });
  frames.push({ ...defaultSpec(), bodyOffsetY: 1, bodyTiltRad: -0.18, headOffsetX: -3, headOffsetY: -33, leftFootX: -5, leftFootY: 0, rightFootX: 5, rightFootY: 0, armReachX: -8, armReachY: -22 });

  // 30: interaction
  frames.push({ ...defaultSpec(), bodyTiltRad: 0.12, headOffsetX: 3, headOffsetY: -35, armReachX: 16, armReachY: -28, interactGlow: true });

  // 31: sleeping
  frames.push({ ...defaultSpec(), horizontalPose: true, bodyOffsetY: 4, headOffsetX: 9, headOffsetY: -10, leftFootX: -10, leftFootY: 0, rightFootX: -6, rightFootY: 0, armReachX: 4, armReachY: -4 });

  return frames;
}

function drawFrame(
  ctx: CanvasRenderingContext2D,
  frameIndex: number,
  spec: FrameDrawSpec,
  accentHex: string,
  fillHex: string
): void {
  const col = frameIndex % COLS;
  const row = Math.floor(frameIndex / COLS);
  const cx = col * FRAME_W + FRAME_W / 2;
  const groundY = row * FRAME_H + FRAME_H - 2;

  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  const bodyFill = spec.hurtFlash ? "#fca5a5" : fillHex;
  const stroke = spec.hurtFlash ? "#f87171" : accentHex;

  if (spec.horizontalPose) {
    // Low horizontal capsule for crawling / swimming / sleeping
    const cy = groundY + spec.bodyOffsetY - 10;
    ctx.fillStyle = bodyFill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.roundRect(cx - 16, cy - 6, 26, 13, 6);
    ctx.fill();
    ctx.stroke();

    // Head
    ctx.beginPath();
    ctx.arc(cx + spec.headOffsetX, groundY + spec.headOffsetY, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Limbs
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy + 4);
    ctx.lineTo(cx + spec.leftFootX, groundY + spec.leftFootY);
    ctx.moveTo(cx + 6, cy + 4);
    ctx.lineTo(cx + spec.armReachX, groundY + spec.armReachY);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Legs
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(cx - 4, groundY - 12 + spec.bodyOffsetY);
  ctx.lineTo(cx + spec.leftFootX, groundY + spec.leftFootY);
  ctx.moveTo(cx + 4, groundY - 12 + spec.bodyOffsetY);
  ctx.lineTo(cx + spec.rightFootX, groundY + spec.rightFootY);
  ctx.stroke();

  // Torso
  ctx.save();
  const torsoBaseY = groundY - 12 + spec.bodyOffsetY;
  ctx.translate(cx, torsoBaseY);
  ctx.rotate(spec.bodyTiltRad);

  ctx.fillStyle = bodyFill;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(
    -spec.torsoW / 2,
    -spec.torsoH,
    spec.torsoW,
    spec.torsoH,
    7
  );
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Arm / gesture line
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(cx + 2, groundY - 26 + spec.bodyOffsetY);
  ctx.lineTo(cx + spec.armReachX, groundY + spec.armReachY);
  ctx.stroke();

  if (spec.interactGlow) {
    ctx.fillStyle = "rgba(103, 232, 249, 0.7)";
    ctx.beginPath();
    ctx.arc(cx + spec.armReachX, groundY + spec.armReachY, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Head
  const headX = cx + spec.headOffsetX;
  const headY = groundY + spec.headOffsetY;
  ctx.fillStyle = bodyFill;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(headX, headY, 9.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function buildPoseAnchors(specs: FrameDrawSpec[]): Record<CharacterAnimState, PoseAnchor> {
  const fromFrame = (idx: number, eyeVisible = true, forceEyes?: PoseAnchor["forceEyes"]): PoseAnchor => {
    const s = specs[idx];
    const groundOffset = -2;
    return {
      headOffsetX: s.headOffsetX,
      headOffsetY: groundOffset + s.headOffsetY - 6,
      backOffsetX: s.horizontalPose ? -10 : -5,
      backOffsetY: groundOffset + s.bodyOffsetY - (s.horizontalPose ? 10 : 26),
      eyeOffsetX: s.headOffsetX + 4,
      eyeOffsetY: groundOffset + s.headOffsetY,
      eyeVisible,
      forceEyes,
    };
  };

  return {
    idle: fromFrame(0),
    breathing: fromFrame(2),
    walking: fromFrame(5),
    running: fromFrame(9),
    jump_anticipation: fromFrame(13),
    jump_takeoff: fromFrame(14),
    double_jump_flip: fromFrame(15),
    rising: fromFrame(15),
    falling: fromFrame(17),
    landing_light: fromFrame(19),
    landing_heavy: fromFrame(20, true, "squint"),
    climbing: fromFrame(22),
    crawling: fromFrame(24),
    swimming: fromFrame(26),
    hurt: fromFrame(28, true, "squint"),
    interaction: fromFrame(30),
    sleeping: fromFrame(31, true, "closed"),
    attack_left: fromFrame(30),
    attack_right: fromFrame(30),
    attack_up: fromFrame(14),
    attack_down: fromFrame(19),
    idle_stretch: fromFrame(2),
    idle_yawn: fromFrame(3),
    idle_confused: fromFrame(0),
    idle_wave: fromFrame(30),
    idle_look_partner: fromFrame(1),
    head_pat: fromFrame(30),
    head_pat_react: fromFrame(1),
    worried_idle: fromFrame(28, true, "half"),
  };
}

/**
 * Generates temporary multi-frame placeholder spritesheets, eye/blink overlays,
 * and secondary attachment textures until original character artwork is provided.
 */
export function ensurePlaceholderCharacterManifest(
  scene: Phaser.Scene,
  characterId: "character_a" | "character_b"
): CharacterAnimationManifest {
  const isA = characterId === "character_a";
  const accentHex = isA ? "#7dd3fc" : "#5eead4";
  const fillHex = isA ? "#dbeafe" : "#ccfbf1";

  const sheetKey = `anim-sheet-${characterId}`;
  const eyeKey = `anim-eyes-${characterId}`;
  const tipKey = `anim-attach-tip-${characterId}`;
  const trailKey = `anim-attach-trail-${characterId}`;

  const specs = getFrameSpecs();

  if (!scene.textures.exists(sheetKey)) {
    const canvas = document.createElement("canvas");
    canvas.width = COLS * FRAME_W;
    canvas.height = ROWS * FRAME_H;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      specs.forEach((spec, idx) => drawFrame(ctx, idx, spec, accentHex, fillHex));
      scene.textures.addSpriteSheet(
        sheetKey,
        canvas as unknown as HTMLImageElement,
        {
          frameWidth: FRAME_W,
          frameHeight: FRAME_H,
        }
      );
    }
  }

  if (!scene.textures.exists(eyeKey)) {
    const eyeCanvas = document.createElement("canvas");
    eyeCanvas.width = 16 * 4;
    eyeCanvas.height = 16;
    const ctx = eyeCanvas.getContext("2d");
    if (ctx) {
      ctx.clearRect(0, 0, 64, 16);
      ctx.fillStyle = "#082f49";
      ctx.strokeStyle = "#082f49";
      ctx.lineWidth = 1.6;

      // 0: open
      ctx.beginPath();
      ctx.ellipse(8, 8, 2.2, 2.8, 0, 0, Math.PI * 2);
      ctx.fill();

      // 1: half-blink
      ctx.beginPath();
      ctx.ellipse(24, 8.5, 2.4, 1.1, 0, 0, Math.PI * 2);
      ctx.fill();

      // 2: closed
      ctx.beginPath();
      ctx.moveTo(37, 8.5);
      ctx.lineTo(43, 8.5);
      ctx.stroke();

      // 3: squint
      ctx.beginPath();
      ctx.moveTo(53, 6.5);
      ctx.lineTo(59, 8.5);
      ctx.lineTo(53, 10.5);
      ctx.stroke();

      scene.textures.addSpriteSheet(
        eyeKey,
        eyeCanvas as unknown as HTMLImageElement,
        {
          frameWidth: 16,
          frameHeight: 16,
        }
      );
    }
  }

  // Temporary geometric secondary attachment textures (placeholder for ears/antennae/tail/hair)
  if (!scene.textures.exists(tipKey)) {
    const gfx = scene.add.graphics();
    gfx.fillStyle(isA ? 0x7dd3fc : 0x5eead4, 0.9);
    gfx.fillRoundedRect(2, 0, 5, 16, 2.5);
    gfx.generateTexture(tipKey, 9, 18);
    gfx.destroy();
  }

  if (!scene.textures.exists(trailKey)) {
    const gfx = scene.add.graphics();
    gfx.fillStyle(isA ? 0x38bdf8 : 0x2dd4bf, 0.72);
    gfx.fillRoundedRect(0, 1, 20, 6, 3);
    gfx.generateTexture(trailKey, 22, 8);
    gfx.destroy();
  }

  return {
    characterId,
    spritesheetKey: sheetKey,
    eyeSpritesheetKey: eyeKey,
    frameWidth: FRAME_W,
    frameHeight: FRAME_H,
    clips: {
      idle: { state: "idle", frames: [0, 1], frameRate: 3, repeat: -1 },
      breathing: { state: "breathing", frames: [2, 3, 4, 3], frameRate: 4, repeat: -1 },
      walking: { state: "walking", frames: [5, 6, 7, 8], frameRate: 9, repeat: -1 },
      running: { state: "running", frames: [9, 10, 11, 12], frameRate: 14, repeat: -1 },
      jump_anticipation: { state: "jump_anticipation", frames: [13], frameRate: 16, repeat: 0 },
      jump_takeoff: { state: "jump_takeoff", frames: [14], frameRate: 12, repeat: 0 },
      double_jump_flip: { state: "double_jump_flip", frames: [14, 15, 17], frameRate: 12, repeat: 0 },
      rising: { state: "rising", frames: [15, 16], frameRate: 8, repeat: -1 },
      falling: { state: "falling", frames: [17, 18], frameRate: 8, repeat: -1 },
      landing_light: { state: "landing_light", frames: [19], frameRate: 10, repeat: 0 },
      landing_heavy: { state: "landing_heavy", frames: [20, 21], frameRate: 9, repeat: 0 },
      climbing: { state: "climbing", frames: [22, 23], frameRate: 7, repeat: -1 },
      crawling: { state: "crawling", frames: [24, 25], frameRate: 7, repeat: -1 },
      swimming: { state: "swimming", frames: [26, 27], frameRate: 6, repeat: -1 },
      hurt: { state: "hurt", frames: [28, 29], frameRate: 10, repeat: 0 },
      interaction: { state: "interaction", frames: [30], frameRate: 8, repeat: 0 },
      sleeping: { state: "sleeping", frames: [31], frameRate: 2, repeat: -1 },
      attack_left: { state: "attack_left", frames: [30, 10], frameRate: 14, repeat: 0 },
      attack_right: { state: "attack_right", frames: [30, 10], frameRate: 14, repeat: 0 },
      attack_up: { state: "attack_up", frames: [14, 30], frameRate: 14, repeat: 0 },
      attack_down: { state: "attack_down", frames: [19, 30], frameRate: 14, repeat: 0 },
      idle_stretch: { state: "idle_stretch", frames: [2, 3, 4], frameRate: 4, repeat: 0 },
      idle_yawn: { state: "idle_yawn", frames: [2, 4, 0], frameRate: 4, repeat: 0 },
      idle_confused: { state: "idle_confused", frames: [0, 1, 0], frameRate: 4, repeat: 0 },
      idle_wave: { state: "idle_wave", frames: [30, 1, 30, 0], frameRate: 5, repeat: 0 },
      idle_look_partner: { state: "idle_look_partner", frames: [0, 1, 2, 1], frameRate: 4, repeat: 0 },
      head_pat: { state: "head_pat", frames: [30, 0], frameRate: 4, repeat: 0 },
      head_pat_react: { state: "head_pat_react", frames: [1, 3, 1], frameRate: 4, repeat: 0 },
      worried_idle: { state: "worried_idle", frames: [28, 1], frameRate: 4, repeat: 0 },
    },
    poseAnchors: buildPoseAnchors(specs),
    attachments: [
      {
        id: "head_feature_1",
        anchor: "head",
        offsetX: -3,
        offsetY: 0,
        textureKey: tipKey,
        originX: 0.5,
        originY: 0.9,
        baseAngleDeg: isA ? -16 : -26,
        stiffness: 140,
        damping: 11,
        velocityDrag: 0.7,
        gravityBiasDeg: -10,
        soundPerkMultiplier: 1.2,
      },
      {
        id: "head_feature_2",
        anchor: "head",
        offsetX: -7,
        offsetY: 2,
        textureKey: tipKey,
        originX: 0.5,
        originY: 0.9,
        baseAngleDeg: isA ? -34 : -42,
        stiffness: 125,
        damping: 10,
        velocityDrag: 0.85,
        gravityBiasDeg: -8,
        soundPerkMultiplier: 1.4,
      },
      {
        id: "back_trail",
        anchor: "back",
        offsetX: -4,
        offsetY: 0,
        textureKey: trailKey,
        originX: 0.9,
        originY: 0.5,
        baseAngleDeg: -8,
        stiffness: 95,
        damping: 9,
        velocityDrag: 1.25,
        gravityBiasDeg: 14,
        soundPerkMultiplier: 0.6,
      },
    ],
    walkSpeedThreshold: 18,
    runSpeedThreshold: 190,
    heavyLandingSpeedThreshold: 560,
    heavyLandingFallDistance: 210,
    idleToBreathingMs: 1400,
    idleToSleepMs: 7500,
  };
}
