import Phaser from "phaser";
import type { StoneBlockSpec } from "./AwakeningArtLayer";
import {
  SHELTER_ASSET_KEYS,
  SHELTER_ASSET_MANIFEST,
  prepareShelterTextures,
  type ShelterAtlasFrameSpec,
} from "./ShelterAssetManifest";

type DriftingFx = {
  sprite: Phaser.GameObjects.Image;
  baseX: number;
  baseY: number;
  vx: number;
  vy: number;
  phase: number;
  speed: number;
  baseAlpha: number;
  ampAlpha: number;
  minY: number;
  resetY: number;
  bobX?: number;
};

type PulsingGlow = {
  sprite: Phaser.GameObjects.Image;
  baseAlpha: number;
  ampAlpha: number;
  baseScale: number;
  ampScale: number;
  phase: number;
  speed: number;
};

export type ShelterBuildOptions = {
  climbZones?: Array<{ x: number; y: number; width: number; height: number }>;
  waterZones?: Array<{ x: number; y: number; width: number; height: number }>;
  checkpointPos?: { x: number; y: number };
  trainingTargets?: Array<{
    id: string;
    x: number;
    y: number;
    characterId?: "character_a" | "character_b";
  }>;
};

/**
 * Hand-painted, asset-driven visual environment for Location 2: THE ROOTBOUND SANCTUARY
 * (`room_02`, Region 2: Shelter).
 *
 * Uses the 10 uploaded artwork files registered in `ShelterAssetManifest.ts`:
 * - Parallax layers: `shelter_bg_far.png`, runtime-feathered `shelter_bg_mid.png`,
 *   and runtime-feathered `shelter_safe_room.png`
 * - Landmarks & Hearth shrine: `shelter_hearth.png`, `shelter_landmarks.png`
 * - Climbable vines & structural roots: `shelter_climb_roots.png`
 * - Platform slabs, moss caps, steps & walls: `shelter_platform_tiles.png`
 * - Sanctuary props & flora: `shelter_decorations.png`
 * - Subtle edge-only foreground roots: `shelter_fg_roots.png`
 * - Amber/cyan light orbs, spores, dust & water FX: `shelter_fx_sheet.png`
 *
 * Strictly visual — contains zero physics colliders and preserves every gameplay
 * surface, crawl clearance, climb shaft, and interactive prompt untouched.
 */
export type ShelterLayerDiagnostic = {
  role: string;
  textureKey: string;
  frameName?: string;
  x: number;
  y: number;
  displayWidth: number;
  displayHeight: number;
  scaleX: number;
  scaleY: number;
  depth: number;
  alpha: number;
  scrollFactorX: number;
  scrollFactorY: number;
  visible: boolean;
  isCropped: boolean;
};

export type ShelterDiagnostics = {
  instantiated: boolean;
  assetsReady: boolean;
  texturesLoaded: Record<string, boolean>;
  softTextures: Record<string, { exists: boolean; width: number; height: number }>;
  backdropLayers: ShelterLayerDiagnostic[];
  ownedObjectCount: number;
};

export class ShelterArtLayer {
  private readonly ownedObjects: Phaser.GameObjects.GameObject[] = [];
  private readonly ownedTweens: Phaser.Tweens.Tween[] = [];
  private readonly driftingFx: DriftingFx[] = [];
  private readonly pulsingGlows: PulsingGlow[] = [];

  private assetsReady = false;
  private readonly trackedBackdropRoles: Array<{
    role: string;
    obj: Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle;
  }> = [];

  private readonly lanternRigs: Array<{
    container: Phaser.GameObjects.Container;
    glow: Phaser.GameObjects.Image;
    phaseOffset: number;
  }> = [];
  private readonly waterSurfaces: Phaser.GameObjects.Graphics[] = [];
  private echoNestCrystalGlow: Phaser.GameObjects.Image | null = null;
  private echoNestCrystalSprite: Phaser.GameObjects.Image | null = null;
  private caretakerRig: Phaser.GameObjects.Container | null = null;
  private caretakerStaffGlow: Phaser.GameObjects.Arc | null = null;
  private animPhase = 0;

  private readonly frameLookup = new Map<string, ShelterAtlasFrameSpec>();

  constructor(private readonly scene: Phaser.Scene) {
    for (const entry of SHELTER_ASSET_MANIFEST) {
      if (entry.frames) {
        for (const [name, spec] of Object.entries(entry.frames)) {
          this.frameLookup.set(`${entry.key}:${name}`, spec);
        }
      }
    }
  }

  private trackObj<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.ownedObjects.push(obj);
    return obj;
  }

  private trackTween(tween: Phaser.Tweens.Tween): Phaser.Tweens.Tween {
    this.ownedTweens.push(tween);
    return tween;
  }

  destroy(): void {
    for (const tween of this.ownedTweens) {
      tween.stop();
    }
    this.ownedTweens.length = 0;
    for (const obj of this.ownedObjects) {
      obj.destroy();
    }
    this.ownedObjects.length = 0;
    this.driftingFx.length = 0;
    this.pulsingGlows.length = 0;
    this.lanternRigs.length = 0;
    this.waterSurfaces.length = 0;
    this.echoNestCrystalGlow = null;
    this.echoNestCrystalSprite = null;
    this.caretakerRig = null;
    this.caretakerStaffGlow = null;
  }

  build(
    worldWidth: number,
    worldHeight: number,
    blocks: StoneBlockSpec[],
    climbVine: { x: number; y: number; width: number; height: number } | undefined,
    npcPos: { x: number; y: number },
    waterZone?: { x: number; y: number; width: number; height: number },
    options?: ShelterBuildOptions
  ): void {
    this.trackedBackdropRoles.length = 0;

    const allClimbs = options?.climbZones?.length
      ? options.climbZones
      : climbVine
        ? [climbVine]
        : [];
    const allWaters = options?.waterZones?.length
      ? options.waterZones
      : waterZone
        ? [waterZone]
        : [];
    const echoNestPos = options?.checkpointPos ?? { x: 1265, y: 760 };
    const trainingTargets = options?.trainingTargets ?? [];

    const assetsReady = prepareShelterTextures(this.scene);
    this.assetsReady = assetsReady;
    if (!assetsReady) {
      this.buildMinimalFallback(worldWidth, worldHeight, blocks, allClimbs, npcPos);
      return;
    }

    this.createParallaxBackdrop(worldWidth, worldHeight);
    if (
      this.scene.textures.exists(SHELTER_ASSET_KEYS.LANDMARKS) ||
      this.scene.textures.exists(SHELTER_ASSET_KEYS.HEARTH)
    ) {
      this.createSanctuaryLandmarks(allWaters, echoNestPos, npcPos, trainingTargets);
    }
    if (this.scene.textures.exists(SHELTER_ASSET_KEYS.CLIMB_ROOTS)) {
      this.createStructuralRootsAndVines(allClimbs, echoNestPos, npcPos);
    }
    if (this.scene.textures.exists(SHELTER_ASSET_KEYS.PLATFORM_TILES)) {
      this.createPlatformAndTerrainArtwork(worldWidth, blocks, allWaters);
    }
    if (this.scene.textures.exists(SHELTER_ASSET_KEYS.DECORATIONS)) {
      this.createShelterDecorations(worldWidth, allWaters, echoNestPos, npcPos, trainingTargets);
      this.createHangingSanctuaryLanterns(npcPos, echoNestPos);
    }
    this.createCaretakerNpc(npcPos.x, npcPos.y);
    if (this.scene.textures.exists(SHELTER_ASSET_KEYS.FX_SHEET)) {
      this.createAmbientShelterEffects(worldWidth, allWaters, echoNestPos, npcPos);
    }
    if (this.scene.textures.exists(SHELTER_ASSET_KEYS.FG_ROOTS)) {
      this.createForegroundEdgeFraming(worldWidth);
    }
  }

  playCaretakerReaction(): void {
    if (!this.caretakerRig || !this.caretakerStaffGlow) {
      return;
    }

    this.trackTween(
      this.scene.tweens.add({
        targets: this.caretakerRig,
        scaleY: 0.96,
        duration: 180,
        yoyo: true,
        ease: "Sine.easeInOut",
      })
    );

    this.trackTween(
      this.scene.tweens.add({
        targets: this.caretakerStaffGlow,
        scale: 1.9,
        alpha: 0.95,
        duration: 240,
        yoyo: true,
        ease: "Quad.easeOut",
      })
    );
  }

  playEchoNestPulse(): void {
    if (this.echoNestCrystalGlow) {
      this.trackTween(
        this.scene.tweens.add({
          targets: this.echoNestCrystalGlow,
          scale: this.echoNestCrystalGlow.scaleX * 1.45,
          alpha: 0.52,
          duration: 340,
          yoyo: true,
          ease: "Sine.easeOut",
        })
      );
    }
    if (this.echoNestCrystalSprite) {
      const originScale = this.echoNestCrystalSprite.scaleX;
      this.trackTween(
        this.scene.tweens.add({
          targets: this.echoNestCrystalSprite,
          scaleX: originScale * 1.12,
          scaleY: this.echoNestCrystalSprite.scaleY * 1.12,
          duration: 260,
          yoyo: true,
          ease: "Quad.easeOut",
        })
      );
    }
  }

  update(deltaMs: number): void {
    const dt = Math.min(deltaMs, 50) / 1000;
    this.animPhase += dt * 1.65;

    for (const l of this.lanternRigs) {
      l.container.setAngle(Math.sin(this.animPhase * 0.72 + l.phaseOffset) * 2.2);
      l.glow.setAlpha(0.13 + 0.045 * Math.sin(this.animPhase * 2.3 + l.phaseOffset));
      l.glow.setScale(0.95 + 0.06 * Math.sin(this.animPhase * 1.9 + l.phaseOffset));
    }
    if (this.caretakerRig) {
      const baseY = this.caretakerRig.getData("baseY") as number;
      this.caretakerRig.y = baseY + Math.sin(this.animPhase * 0.9) * 1.1;
    }
    for (let i = 0; i < this.waterSurfaces.length; i += 1) {
      this.waterSurfaces[i].y = Math.sin(this.animPhase * 1.45 + i * 1.1) * 1.1;
    }

    for (const p of this.pulsingGlows) {
      p.phase += dt * p.speed;
      const s = 0.5 + 0.5 * Math.sin(p.phase);
      p.sprite.setAlpha(p.baseAlpha + p.ampAlpha * s);
      p.sprite.setScale(p.baseScale + p.ampScale * s);
    }

    for (const d of this.driftingFx) {
      d.phase += dt * d.speed;
      d.sprite.x = d.baseX + (d.bobX ?? 0) * Math.sin(d.phase * 0.75);
      d.baseX += d.vx * dt;
      d.sprite.y += d.vy * dt;
      d.sprite.setAlpha(d.baseAlpha + d.ampAlpha * (0.5 + 0.5 * Math.sin(d.phase)));

      if (d.vy < 0 && d.sprite.y < d.minY) {
        d.sprite.y = d.resetY;
      } else if (d.vy > 0 && d.sprite.y > d.minY) {
        d.sprite.y = d.resetY;
      }
    }
  }

  getDiagnostics(): ShelterDiagnostics {
    const texturesLoaded: Record<string, boolean> = {};
    for (const [label, key] of Object.entries(SHELTER_ASSET_KEYS)) {
      texturesLoaded[label] = this.scene.textures.exists(key);
    }

    const softKeys = [SHELTER_ASSET_KEYS.BG_MID_SOFT, SHELTER_ASSET_KEYS.SAFE_ROOM_SOFT];
    const softTextures: Record<string, { exists: boolean; width: number; height: number }> = {};
    for (const sk of softKeys) {
      const exists = this.scene.textures.exists(sk);
      const src = exists
        ? (this.scene.textures.get(sk).getSourceImage() as
            | { width?: number; height?: number }
            | undefined)
        : undefined;
      softTextures[sk] = {
        exists,
        width: src?.width ?? 0,
        height: src?.height ?? 0,
      };
    }

    const backdropLayers: ShelterLayerDiagnostic[] = this.trackedBackdropRoles.map(
      ({ role, obj }) => {
        const img = obj as Phaser.GameObjects.Image;
        return {
          role,
          textureKey: "texture" in img && img.texture ? img.texture.key : obj.type,
          frameName: "frame" in img && img.frame ? String(img.frame.name) : undefined,
          x: obj.x,
          y: obj.y,
          displayWidth: obj.displayWidth,
          displayHeight: obj.displayHeight,
          scaleX: obj.scaleX,
          scaleY: obj.scaleY,
          depth: obj.depth,
          alpha: obj.alpha,
          scrollFactorX: obj.scrollFactorX,
          scrollFactorY: obj.scrollFactorY,
          visible: obj.visible,
          isCropped: Boolean((img as unknown as { isCropped?: boolean }).isCropped),
        };
      }
    );

    return {
      instantiated: true,
      assetsReady: this.assetsReady,
      texturesLoaded,
      softTextures,
      backdropLayers,
      ownedObjectCount: this.ownedObjects.length,
    };
  }

  private getDeckFrac(textureKey: string, frameName: string, fallback = 0.12): number {
    return this.frameLookup.get(`${textureKey}:${frameName}`)?.deckOffsetFrac ?? fallback;
  }

  private createParallaxBackdrop(worldWidth: number, worldHeight: number): void {
    const abyss = this.trackObj(
      this.scene.add
        .rectangle(worldWidth / 2, worldHeight / 2, worldWidth, worldHeight, 0x050b0e, 1)
        .setDepth(-30)
    );
    this.trackedBackdropRoles.push({ role: "abyss_rect", obj: abyss });

    // 1. Far hollow-tree valley scenery tiled seamlessly with mirrored second span for 3200px breadth
    const farSpanW = 1920;
    const farLeft = this.trackObj(
      this.scene.add
        .image(-60, 26, SHELTER_ASSET_KEYS.BG_FAR)
        .setOrigin(0, 0)
        .setCrop(0, 0, 2890, 1185)
        .setDisplaySize(farSpanW, 835)
        .setScrollFactor(0.14, 0.24)
        .setAlpha(1)
        .setDepth(-24)
    );
    this.trackedBackdropRoles.push({ role: "bg_far", obj: farLeft });

    const farRight = this.trackObj(
      this.scene.add
        .image(-60 + farSpanW - 24, 26, SHELTER_ASSET_KEYS.BG_FAR)
        .setOrigin(0, 0)
        .setCrop(0, 0, 2890, 1185)
        .setDisplaySize(farSpanW, 835)
        .setFlipX(true)
        .setScrollFactor(0.14, 0.24)
        .setAlpha(0.95)
        .setDepth(-24)
    );
    this.trackedBackdropRoles.push({ role: "bg_far_east", obj: farRight });

    // 2. Midground ancient arches & massive roots across west and east wings
    const midKey = this.scene.textures.exists(SHELTER_ASSET_KEYS.BG_MID_SOFT)
      ? SHELTER_ASSET_KEYS.BG_MID_SOFT
      : SHELTER_ASSET_KEYS.BG_MID;
    const midLeft = this.trackObj(
      this.scene.add
        .image(-50, 96, midKey)
        .setOrigin(0, 0)
        .setDisplaySize(2100, 880)
        .setScrollFactor(0.34, 0.52)
        .setAlpha(0.92)
        .setDepth(-18)
    );
    if (midKey === SHELTER_ASSET_KEYS.BG_MID) {
      midLeft.setCrop(0, 0, 2890, 1185);
    }
    this.trackedBackdropRoles.push({ role: "bg_mid", obj: midLeft });

    const midRight = this.trackObj(
      this.scene.add
        .image(1550, 96, midKey)
        .setOrigin(0, 0)
        .setDisplaySize(1950, 880)
        .setFlipX(true)
        .setScrollFactor(0.34, 0.52)
        .setAlpha(0.88)
        .setDepth(-18.5)
    );
    if (midKey === SHELTER_ASSET_KEYS.BG_MID) {
      midRight.setCrop(0, 0, 2890, 1185);
    }
    this.trackedBackdropRoles.push({ role: "bg_mid_east", obj: midRight });

    // 3. Vaulted central Sanctuary chamber hall behind Caretaker balcony & Echo Nest
    const safeKey = this.scene.textures.exists(SHELTER_ASSET_KEYS.SAFE_ROOM_SOFT)
      ? SHELTER_ASSET_KEYS.SAFE_ROOM_SOFT
      : SHELTER_ASSET_KEYS.SAFE_ROOM;
    const safeRoom = this.trackObj(
      this.scene.add
        .image(1235, 480, safeKey)
        .setOrigin(0.5, 0.5)
        .setDisplaySize(1760, 775)
        .setScrollFactor(0.84, 0.92)
        .setAlpha(0.95)
        .setDepth(-12)
    );
    if (safeKey === SHELTER_ASSET_KEYS.SAFE_ROOM) {
      safeRoom.setCrop(180, 0, 2660, 1185);
    }
    this.trackedBackdropRoles.push({ role: "safe_room", obj: safeRoom });
  }

  private createSanctuaryLandmarks(
    waterZones: Array<{ x: number; y: number; width: number; height: number }>,
    echoNestPos: { x: number; y: number },
    npcPos: { x: number; y: number },
    trainingTargets: Array<{ id: string; x: number; y: number; characterId?: "character_a" | "character_b" }>
  ): void {
    // 1. Two-way Awakening Return Archway (Area 1 Courtyard: x=135, floor y=780)
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.LANDMARKS, "lm_portal_arch", 135, 784, 232, 210, 0.9, 0.98);

    // Subtle archway backdrop ruins above left cistern walk (y=560)
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.LANDMARKS, "lm_sleeping_alcove", 285, 562, 152, 122, 0.75, 0.88);

    // 2. Mossy Stone Arch Bridges spanning both waterfall pools
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.LANDMARKS, "lm_stone_bridge", 705, 882, 312, 178, 2.55, 0.94);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.LANDMARKS, "lm_stone_bridge", 2585, 882, 360, 178, 2.55, 0.94, true);

    // Waterfalls cascading softly into both Sanctuary pools beside natural cliffs
    const leftWater = waterZones[0] ?? { x: 592, y: 802, width: 258, height: 83 };
    this.placeBottomLandmark(
      SHELTER_ASSET_KEYS.DECORATIONS,
      "dec_waterfall_prop",
      leftWater.x + leftWater.width * 0.34,
      leftWater.y + leftWater.height + 6,
      142,
      268,
      0.55,
      0.84
    );
    const rightWater = waterZones[1] ?? { x: 2410, y: 802, width: 350, height: 83 };
    this.placeBottomLandmark(
      SHELTER_ASSET_KEYS.DECORATIONS,
      "dec_waterfall_prop",
      rightWater.x + rightWater.width * 0.64,
      rightWater.y + rightWater.height + 6,
      166,
      290,
      0.55,
      0.86,
      true
    );

    // 3. The Echo Nest — Curved Root Cradle + Glowing Cyan Crystal + Sanctuary Resting Benches
    this.createEchoNestShowcase(echoNestPos.x, echoNestPos.y);

    // 4. Caretaker's Upper Vaulted Chamber (Bookshelf/Relics + Twin Sanctuary Banners + Arched Backdrop)
    this.createCaretakerChamberShowcase(npcPos.x, npcPos.y);

    // 5. Combat Training Grounds — Side-by-side Amber Ash-Kip & Cyan Frost-Kip Banners
    this.createTrainingGroundBanners(trainingTargets);

    // 6. Upper-Right Echo Resonance Terrace Colonnade & Knight Watcher + Secret Vault Arch (y=520)
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.LANDMARKS, "lm_knight_statue", 2325, 522, 144, 150, 0.9, 0.92);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.LANDMARKS, "lm_sacred_arch", 2525, 522, 260, 215, 0.68, 0.78);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.LANDMARKS, "lm_sleeping_alcove", 2865, 522, 152, 128, 0.8, 0.9);

    // 7. Canopy & Shop Terrace (top=365): Overgrowth Arch + Sanctuary Curio Shop Exterior
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.LANDMARKS, "lm_sacred_arch", 2835, 367, 178, 160, 0.9, 0.95, true);
    this.createSanctuaryShopExterior(3090, 365);

    // 8. Far-Right Open Main Route Exit Archway -> Next Area (`room_03`, floor y=760)
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.LANDMARKS, "lm_portal_arch", 3295, 764, 232, 210, 0.9, 0.98, true);
  }

  private createSanctuaryShopExterior(x: number, groundY: number): void {
    // Ancient stone foundation + hand-painted alcove backdrop + pitched shingled canopy roof
    const exteriorGfx = this.trackObj(this.scene.add.graphics().setDepth(1.15));
    // Stone plinth & walls
    exteriorGfx.fillStyle(0x162226, 0.98);
    exteriorGfx.fillRoundedRect(x - 96, groundY - 128, 192, 128, 10);
    exteriorGfx.lineStyle(2.5, 0x3f5e62, 0.85);
    exteriorGfx.strokeRoundedRect(x - 96, groundY - 128, 192, 128, 10);

    // Pitched Sanctuary timber & moss roof
    exteriorGfx.fillStyle(0x2d2118, 0.98);
    exteriorGfx.fillTriangle(x - 114, groundY - 122, x, groundY - 176, x + 114, groundY - 122);
    exteriorGfx.lineStyle(3, 0x5f855c, 0.9);
    exteriorGfx.strokeTriangle(x - 114, groundY - 122, x, groundY - 176, x + 114, groundY - 122);

    // Recessed stone doorway facade from Sanctuary landmark atlas
    this.placeBottomLandmark(
      SHELTER_ASSET_KEYS.LANDMARKS,
      "lm_workshop_alcove",
      x,
      groundY + 2,
      194,
      152,
      1.28,
      0.92
    );

    // Warm arched entrance doorway (centered at x=3090) & glowing apothecary window on the left
    const facadeDetail = this.trackObj(this.scene.add.graphics().setDepth(1.45));
    // Left warm curio window
    facadeDetail.fillStyle(0x22160c, 1);
    facadeDetail.fillRoundedRect(x - 74, groundY - 82, 34, 42, 8);
    facadeDetail.fillStyle(0xf59e0b, 0.72);
    facadeDetail.fillRoundedRect(x - 70, groundY - 78, 26, 34, 6);
    facadeDetail.lineStyle(2, 0x4b3523, 0.95);
    facadeDetail.lineBetween(x - 57, groundY - 78, x - 57, groundY - 44);
    facadeDetail.lineBetween(x - 70, groundY - 61, x - 44, groundY - 61);

    // Arched timber-and-stone shop entrance door
    facadeDetail.fillStyle(0x1f140d, 1);
    facadeDetail.fillRoundedRect(x - 24, groundY - 92, 54, 92, { tl: 26, tr: 26, bl: 2, br: 2 });
    facadeDetail.lineStyle(3, 0x8d6342, 0.9);
    facadeDetail.strokeRoundedRect(x - 24, groundY - 92, 54, 92, { tl: 26, tr: 26, bl: 2, br: 2 });
    facadeDetail.fillStyle(0xfbbf24, 0.28);
    facadeDetail.fillRoundedRect(x - 18, groundY - 86, 42, 84, { tl: 20, tr: 20, bl: 2, br: 2 });

    // Hanging wooden curio emblem & glowing shard signboard on right eaves
    facadeDetail.lineStyle(2, 0x6d4c33, 0.95);
    facadeDetail.lineBetween(x + 42, groundY - 122, x + 76, groundY - 122);
    facadeDetail.lineBetween(x + 62, groundY - 122, x + 62, groundY - 108);
    facadeDetail.fillStyle(0x28363a, 1);
    facadeDetail.fillRoundedRect(x + 46, groundY - 108, 32, 26, 5);
    facadeDetail.lineStyle(1.6, 0xfbbf24, 0.85);
    facadeDetail.strokeRoundedRect(x + 46, groundY - 108, 32, 26, 5);
    facadeDetail.fillStyle(0x67e8f9, 0.95);
    facadeDetail.fillTriangle(x + 62, groundY - 103, x + 56, groundY - 94, x + 68, groundY - 94);
    facadeDetail.fillTriangle(x + 62, groundY - 86, x + 56, groundY - 94, x + 68, groundY - 94);

    // Warm shop doorway lantern & halo
    const shopGlow = this.trackObj(
      this.scene.add
        .image(x + 3, groundY - 56, SHELTER_ASSET_KEYS.FX_SHEET, "fx_amber_orb")
        .setDisplaySize(165, 165)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0.24)
        .setDepth(2.35)
    );
    this.pulsingGlows.push({
      sprite: shopGlow,
      baseAlpha: 0.2,
      ampAlpha: 0.08,
      baseScale: shopGlow.scaleX,
      ampScale: shopGlow.scaleX * 0.08,
      phase: 1.1,
      speed: 1.7,
    });
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_lantern", x - 34, groundY - 2, 34, 44, 2.4, 0.96);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_moss_ledges", x, groundY - 120, 168, 44, 2.45, 0.85);
  }

  private createEchoNestShowcase(x: number, groundY: number): void {
    // Arched root-and-stone cradle directly behind the crystal
    const hearthDeck = this.getDeckFrac(SHELTER_ASSET_KEYS.HEARTH, "hearth_shrine", 0.96);
    this.trackObj(
      this.scene.add
        .image(x, groundY + 4, SHELTER_ASSET_KEYS.HEARTH, "hearth_shrine")
        .setOrigin(0.5, hearthDeck)
        .setDisplaySize(238, 200)
        .setTint(0x78b5b2)
        .setAlpha(0.92)
        .setDepth(1.25)
    );

    // Soft glowing cyan cradle halo
    const crystalGlow = this.trackObj(
      this.scene.add
        .image(x, groundY - 56, SHELTER_ASSET_KEYS.FX_SHEET, "fx_cyan_orb")
        .setDisplaySize(230, 200)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0.28)
        .setDepth(1.6)
    );
    this.echoNestCrystalGlow = crystalGlow;
    this.pulsingGlows.push({
      sprite: crystalGlow,
      baseAlpha: 0.22,
      ampAlpha: 0.1,
      baseScale: crystalGlow.scaleX,
      ampScale: crystalGlow.scaleX * 0.08,
      phase: 0.4,
      speed: 1.5,
    });

    // Twin framing curved root arches forming an original crescent Echo Nest
    const nestGfx = this.trackObj(this.scene.add.graphics().setDepth(1.7));
    nestGfx.lineStyle(9, 0x3b2a1e, 0.95);
    nestGfx.beginPath();
    nestGfx.arc(x, groundY - 12, 86, Math.PI * 1.06, Math.PI * 1.94, false);
    nestGfx.strokePath();
    nestGfx.lineStyle(3.5, 0x38bdf8, 0.62);
    nestGfx.beginPath();
    nestGfx.arc(x, groundY - 12, 81, Math.PI * 1.12, Math.PI * 1.88, false);
    nestGfx.strokePath();

    // Mossy stone basin & side crystal clusters
    nestGfx.fillStyle(0x1b2f34, 1);
    nestGfx.fillRoundedRect(x - 66, groundY - 18, 132, 20, 8);
    nestGfx.lineStyle(2, 0x5eead4, 0.65);
    nestGfx.strokeRoundedRect(x - 66, groundY - 18, 132, 20, 8);

    // Central radiant Cyan Echo Crystal (scaled up from crystal prop with cool teal tint)
    const crystal = this.trackObj(
      this.scene.add
        .image(x, groundY - 16, SHELTER_ASSET_KEYS.DECORATIONS, "dec_amber_crystal")
        .setOrigin(0.5, 1)
        .setDisplaySize(84, 92)
        .setTint(0x67e8f9)
        .setDepth(1.85)
    );
    this.echoNestCrystalSprite = crystal;

    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_cyan_fern", x - 92, groundY + 2, 74, 70, 2.1, 0.94);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_cyan_fern", x + 92, groundY + 2, 74, 70, 2.1, 0.94, true);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_shrooms_cyan", x - 68, groundY + 2, 46, 56, 2.2, 0.92);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_shrooms_cyan", x + 68, groundY + 2, 46, 56, 2.2, 0.92, true);

    // Quiet weathered wooden benches flanking Echo Nest courtyard
    for (const bx of [x - 210, x + 210]) {
      const bench = this.trackObj(this.scene.add.graphics().setDepth(2.1));
      bench.fillStyle(0x4a3120, 1);
      bench.fillRoundedRect(bx - 30, groundY - 22, 60, 7, 3);
      bench.fillStyle(0x352216, 1);
      bench.fillRect(bx - 22, groundY - 15, 6, 15);
      bench.fillRect(bx + 16, groundY - 15, 6, 15);
      bench.lineStyle(1.4, 0x8b6444, 0.8);
      bench.strokeRoundedRect(bx - 30, groundY - 22, 60, 7, 3);
    }
  }

  private createCaretakerChamberShowcase(npcX: number, npcY: number): void {
    // Vaulted chamber stone backdrop arch & warm bookshelves/relics on the left side
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.LANDMARKS, "lm_workshop_alcove", npcX - 178, npcY + 3, 195, 162, 0.85, 0.9);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_rooted_vase", npcX - 115, npcY + 2, 46, 58, 1.3, 0.92);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_rune_stone", npcX + 168, npcY + 2, 64, 70, 1.3, 0.9);

    // Twin woven purple Sanctuary banners flanking the Caretaker
    const bannerGfx = this.trackObj(this.scene.add.graphics().setDepth(1.2));
    for (const bx of [npcX - 138, npcX + 138]) {
      bannerGfx.fillStyle(0x3b2449, 0.94);
      bannerGfx.fillRect(bx - 20, npcY - 148, 40, 88);
      bannerGfx.fillTriangle(bx - 20, npcY - 60, bx + 20, npcY - 60, bx, npcY - 40);
      bannerGfx.lineStyle(2, 0xc4b5fd, 0.72);
      bannerGfx.strokeRect(bx - 20, npcY - 148, 40, 88);
      // Leaf crest emblem
      bannerGfx.lineStyle(2, 0xe9d5ff, 0.8);
      bannerGfx.lineBetween(bx, npcY - 134, bx, npcY - 82);
      bannerGfx.lineBetween(bx, npcY - 118, bx - 9, npcY - 126);
      bannerGfx.lineBetween(bx, npcY - 118, bx + 9, npcY - 126);
      bannerGfx.lineBetween(bx, npcY - 102, bx - 9, npcY - 110);
      bannerGfx.lineBetween(bx, npcY - 102, bx + 9, npcY - 110);
    }

    // Subtle warm candlelight pedestals flanking the Caretaker
    const candleGfx = this.trackObj(this.scene.add.graphics().setDepth(1.6));
    for (const cx of [npcX - 78, npcX + 78]) {
      candleGfx.fillStyle(0x28353a, 1);
      candleGfx.fillRoundedRect(cx - 8, npcY - 28, 16, 28, 4);
      candleGfx.fillStyle(0xfef3c7, 0.92);
      candleGfx.fillRect(cx - 3, npcY - 37, 6, 9);
      const flame = this.trackObj(
        this.scene.add
          .image(cx, npcY - 40, SHELTER_ASSET_KEYS.FX_SHEET, "fx_amber_orb")
          .setDisplaySize(54, 54)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(0.24)
          .setDepth(2.4)
      );
      this.pulsingGlows.push({
        sprite: flame,
        baseAlpha: 0.2,
        ampAlpha: 0.08,
        baseScale: flame.scaleX,
        ampScale: flame.scaleX * 0.1,
        phase: cx * 0.02,
        speed: 2.8,
      });
    }
  }

  private createTrainingGroundBanners(
    targets: Array<{ id: string; x: number; y: number; characterId?: "character_a" | "character_b" }>
  ): void {
    const list =
      targets.length > 0
        ? targets
        : [
            { id: "r2_training_ash", x: 1860, y: 760, characterId: "character_a" as const },
            { id: "r2_training_frost", x: 2040, y: 760, characterId: "character_b" as const },
          ];

    const bannerGfx = this.trackObj(this.scene.add.graphics().setDepth(1.4));
    for (const t of list) {
      const isAmber = t.characterId !== "character_b";
      const fill = isAmber ? 0x78350f : 0x164e63;
      const trim = isAmber ? 0xfbbf24 : 0x67e8f9;
      const bx = t.x;
      const topY = t.y - 165;

      // Crossbar post
      bannerGfx.fillStyle(0x3a261a, 1);
      bannerGfx.fillRect(bx - 24, topY - 4, 48, 6);
      // Pennant banner
      bannerGfx.fillStyle(fill, 0.92);
      bannerGfx.fillRect(bx - 18, topY + 2, 36, 70);
      bannerGfx.fillTriangle(bx - 18, topY + 72, bx + 18, topY + 72, bx, topY + 90);
      bannerGfx.lineStyle(2, trim, 0.85);
      bannerGfx.strokeRect(bx - 18, topY + 2, 36, 70);
      // Inner Kip crest icon
      bannerGfx.lineStyle(2, trim, 0.92);
      bannerGfx.strokeCircle(bx, topY + 34, 9);
      bannerGfx.fillStyle(trim, 0.85);
      bannerGfx.fillCircle(bx - 3, topY + 34, 2);
      bannerGfx.fillCircle(bx + 3, topY + 34, 2);
    }

    // Small decorative wooden crates beside training mat
    const propsX = list[0].x - 105;
    const propsY = list[0].y;
    const baseGfx = this.trackObj(this.scene.add.graphics().setDepth(2.1));
    baseGfx.fillStyle(0x472f1e, 1);
    baseGfx.fillRoundedRect(propsX - 18, propsY - 30, 32, 30, 4);
    baseGfx.lineStyle(1.8, 0x8d6342, 0.85);
    baseGfx.strokeRoundedRect(propsX - 18, propsY - 30, 32, 30, 4);
    baseGfx.lineBetween(propsX - 18, propsY - 30, propsX + 14, propsY);
  }

  private placeBottomLandmark(
    textureKey: string,
    frame: string,
    x: number,
    bottomY: number,
    displayWidth: number,
    displayHeight: number,
    depth: number,
    alpha = 1,
    flipX = false
  ): Phaser.GameObjects.Image {
    return this.trackObj(
      this.scene.add
        .image(x, bottomY, textureKey, frame)
        .setOrigin(0.5, 1)
        .setDisplaySize(displayWidth, displayHeight)
        .setFlipX(flipX)
        .setAlpha(alpha)
        .setDepth(depth)
    );
  }

  private createStructuralRootsAndVines(
    climbZones: Array<{ x: number; y: number; width: number; height: number }>,
    echoNestPos: { x: number; y: number },
    npcPos: { x: number; y: number }
  ): void {
    // Structural giant root columns visually supporting Caretaker Balcony, Cliffs & Resonance Terrace
    const supports = [
      { frame: "climb_fork_trunk", x: 255, y: 668, w: 145, h: 240, flip: false },
      { frame: "climb_stone_roots", x: 965, y: 668, w: 112, h: 265, flip: false },
      { frame: "climb_stone_roots", x: 1515, y: 668, w: 112, h: 265, flip: true },
      { frame: "climb_fork_trunk", x: 2295, y: 642, w: 138, h: 245, flip: true },
      { frame: "climb_trunk_thick", x: 2802, y: 655, w: 84, h: 255, flip: false },
      { frame: "climb_trunk_thick", x: 3245, y: 540, w: 88, h: 420, flip: true },
    ];
    for (const s of supports) {
      this.trackObj(
        this.scene.add
          .image(s.x, s.y, SHELTER_ASSET_KEYS.CLIMB_ROOTS, s.frame)
          .setOrigin(0.5, 0.5)
          .setDisplaySize(s.w, s.h)
          .setFlipX(s.flip)
          .setAlpha(0.86)
          .setDepth(1.2)
      );
    }

    // Framing giant root sweep overhead above Caretaker & Echo Nest
    this.trackObj(
      this.scene.add
        .image(npcPos.x - 320, 250, SHELTER_ASSET_KEYS.CLIMB_ROOTS, "climb_branch_horiz")
        .setOrigin(0.5, 0.5)
        .setDisplaySize(390, 128)
        .setAlpha(0.85)
        .setDepth(1.3)
    );
    this.trackObj(
      this.scene.add
        .image(echoNestPos.x + 320, 250, SHELTER_ASSET_KEYS.CLIMB_ROOTS, "climb_branch_horiz")
        .setOrigin(0.5, 0.5)
        .setDisplaySize(390, 128)
        .setFlipX(true)
        .setAlpha(0.85)
        .setDepth(1.3)
    );

    // Every walkable climbZone gets lush painted Sanctuary climbing roots/vines tucked cleanly flush with top ledge!
    for (let i = 0; i < climbZones.length; i += 1) {
      const cz = climbZones[i];
      const vineCx = cz.x + cz.width / 2;
      const vineTop = cz.y + 8;
      const vineHeight = Math.max(80, cz.height);

      this.trackObj(
        this.scene.add
          .image(vineCx, vineTop, SHELTER_ASSET_KEYS.CLIMB_ROOTS, "climb_vine_twisted")
          .setOrigin(0.5, 0)
          .setDisplaySize(50, vineHeight)
          .setFlipX(i % 2 === 1)
          .setDepth(2.75)
      );

      this.trackObj(
        this.scene.add
          .image(vineCx + (i % 2 === 0 ? 6 : -6), vineTop + 4, SHELTER_ASSET_KEYS.CLIMB_ROOTS, "climb_rope_vine")
          .setOrigin(0.5, 0)
          .setDisplaySize(28, vineHeight - 6)
          .setAlpha(0.92)
          .setDepth(2.78)
      );
    }
  }

  private createPlatformAndTerrainArtwork(
    worldWidth: number,
    blocks: StoneBlockSpec[],
    waterZones: Array<{ x: number; y: number; width: number; height: number }>
  ): void {
    const terrainBack = this.trackObj(this.scene.add.graphics().setDepth(2));

    // Upper cavern ceiling root roof spanning the full expanded Sanctuary
    terrainBack.fillStyle(0x091114, 1);
    terrainBack.fillRect(0, 0, worldWidth, 102);
    terrainBack.lineStyle(2, 0x1e3035, 0.6);
    terrainBack.lineBetween(0, 101, worldWidth, 101);

    // Continuous deep cavern earth bedrock below the entire ground & pools (eliminates chunky block cutouts)
    terrainBack.fillStyle(0x070e11, 1);
    terrainBack.fillRect(0, 868, worldWidth, 260);

    for (let hx = 130; hx < worldWidth - 60; hx += 260) {
      this.trackObj(
        this.scene.add
          .image(hx, 96, SHELTER_ASSET_KEYS.CLIMB_ROOTS, "climb_branch_horiz")
          .setOrigin(0.5, 0.5)
          .setDisplaySize(320, 98)
          .setFlipX(Math.floor(hx / 260) % 2 === 1)
          .setAlpha(0.76)
          .setDepth(2.2)
      );
    }

    for (const b of blocks) {
      // 1. Tall outer perimeter walls & natural interior Sanctuary cliffs/vault walls (width <= 80 && height >= 90)
      if (b.width <= 80 && b.height >= 90) {
        terrainBack.fillStyle(0x131e21, 1);
        terrainBack.fillRect(b.left, b.top, b.width, b.height);
        const isRightEdge = b.left > worldWidth - 200;
        const segmentStep = 118;
        const count = Math.max(1, Math.ceil(b.height / segmentStep));
        for (let i = 0; i < count; i += 1) {
          const segY = b.top + i * segmentStep;
          const remainingH = Math.min(144, b.top + b.height - segY + 10);
          this.trackObj(
            this.scene.add
              .image(b.left + b.width / 2, segY, SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_pillar_wall")
              .setOrigin(0.5, 0)
              .setDisplaySize(b.width + 14, remainingH)
              .setFlipX(isRightEdge)
              .setDepth(2.6)
          );
        }
        if (b.mossyTop) {
          const capDeck = this.getDeckFrac(SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_moss_small", 0.115);
          this.trackObj(
            this.scene.add
              .image(b.left + b.width / 2, b.top, SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_moss_small")
              .setOrigin(0.5, capDeck)
              .setDisplaySize(b.width + 18, 56)
              .setDepth(2.95)
          );
        }
        continue;
      }

      // 2. Swim-out cistern stone steps (`width <= 56 && top >= 800 && height < 120`)
      if (b.width <= 56 && b.top >= 800 && b.height < 120) {
        terrainBack.fillStyle(0x111c20, 1);
        terrainBack.fillRect(b.left, b.top, b.width, b.height);
        const deckFrac = this.getDeckFrac(SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_stone_steps", 0.097);
        this.trackObj(
          this.scene.add
            .image(b.left + b.width / 2, b.top, SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_stone_steps")
            .setOrigin(0.5, deckFrac)
            .setDisplaySize(b.width + 12, 48)
            .setFlipX(b.left < 1500)
            .setDepth(2.9)
        );
        continue;
      }

      // 3. Deep ground & sub-floor slabs (`height >= 60`)
      if (b.height >= 60) {
        terrainBack.fillStyle(0x0b1214, 1);
        terrainBack.fillRect(b.left, b.top + 18, b.width, Math.max(12, b.height - 18));

        if (b.width >= 260 && b.height >= 200) {
          for (let sx = b.left + 95; sx < b.left + b.width - 40; sx += 188) {
            this.trackObj(
              this.scene.add
                .image(sx, b.top + 74, SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_pillar_wall")
                .setOrigin(0.5, 0)
                .setDisplaySize(236, Math.min(268, b.height - 74))
                .setTint(0x232f33)
                .setAlpha(0.22)
                .setDepth(2.15)
            );
          }
        }

        terrainBack.lineStyle(4, 0x1c1814, 0.72);
        for (let rx = b.left + 44; rx < b.left + b.width - 60; rx += 165) {
          terrainBack.beginPath();
          terrainBack.moveTo(rx, b.top + 38);
          terrainBack.lineTo(rx + 36, b.top + Math.min(b.height - 16, 130));
          terrainBack.strokePath();
        }

        this.dressHorizontalPlatformSurface(b);
        continue;
      }

      // 4. Elevated balconies, arched bridges, steps & vault ceiling
      this.dressHorizontalPlatformSurface(b);
    }

    // Reflective water pools & shimmering surfaces for both Sanctuary waterfalls
    for (const wz of waterZones) {
      this.trackObj(
        this.scene.add
          .rectangle(
            wz.x + wz.width / 2,
            wz.y + wz.height / 2 + 4,
            wz.width,
            wz.height - 4,
            0x0a3b4f,
            0.38
          )
          .setDepth(4.2)
      );

      const surface = this.trackObj(this.scene.add.graphics().setDepth(4.4));
      this.waterSurfaces.push(surface);
      surface.fillStyle(0x5eead4, 0.2);
      surface.fillEllipse(wz.x + wz.width / 2, wz.y + 4, wz.width - 12, 9);
    }
  }

  private dressHorizontalPlatformSurface(b: StoneBlockSpec): void {
    // Pool bottom slabs
    if (b.top >= 850) {
      const deckFrac = this.getDeckFrac(SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_moss_med", 0.126);
      this.trackObj(
        this.scene.add
          .image(b.left + b.width / 2, b.top, SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_moss_med")
          .setOrigin(0.5, deckFrac)
          .setDisplaySize(b.width + 12, 68)
          .setDepth(2.7)
      );
      return;
    }

    // Arched stone bridges across waterfall pools (top === 752)
    if (b.top === 752) {
      const deckFrac = this.getDeckFrac(SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_moss_long", 0.14);
      this.trackObj(
        this.scene.add
          .image(b.left + b.width / 2, b.top, SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_moss_long")
          .setOrigin(0.5, deckFrac)
          .setDisplaySize(b.width + 24, 52)
          .setDepth(3.05)
      );
      return;
    }

    // Short stepping stones & cascade ledges (width <= 156)
    if (b.width <= 156) {
      const frame = b.top === 648 || b.top === 632 || b.top === 498 ? "plat_moss_small" : "plat_broken_stair";
      const deckFrac = this.getDeckFrac(SHELTER_ASSET_KEYS.PLATFORM_TILES, frame, 0.115);
      this.trackObj(
        this.scene.add
          .image(b.left + b.width / 2, b.top, SHELTER_ASSET_KEYS.PLATFORM_TILES, frame)
          .setOrigin(0.5, deckFrac)
          .setDisplaySize(b.width + 18, 66)
          .setDepth(3)
      );
      return;
    }

    // Canopy branch above Caretaker (top === 385)
    if (b.top === 385 && b.width < 320) {
      const deckFrac = this.getDeckFrac(SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_root_branch", 0.12);
      this.trackObj(
        this.scene.add
          .image(b.left + b.width / 2, b.top, SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_root_branch")
          .setOrigin(0.5, deckFrac)
          .setDisplaySize(b.width + 18, 86)
          .setDepth(3)
      );
      return;
    }

    // Wide floors, Caretaker balcony, Resonance terrace & Vault ceiling
    const wideSequence = ["plat_moss_long", "plat_moss_med", "plat_moss_long"];
    let cursorX = b.left;
    let idx = 0;
    const endX = b.left + b.width;
    const tileH = b.height >= 120 ? 114 : 88;

    while (cursorX < endX - 6) {
      const remaining = endX - cursorX;
      let frame = wideSequence[idx % wideSequence.length];
      let targetW = frame === "plat_moss_long" ? 390 : 285;
      let isFinalCap = false;

      if (remaining <= 290) {
        frame = "plat_moss_med";
        targetW = Math.max(84, remaining + 12);
        isFinalCap = true;
      }

      const deckFrac = this.getDeckFrac(SHELTER_ASSET_KEYS.PLATFORM_TILES, frame, 0.14);
      this.trackObj(
        this.scene.add
          .image(cursorX - 4, b.top, SHELTER_ASSET_KEYS.PLATFORM_TILES, frame)
          .setOrigin(0, deckFrac)
          .setDisplaySize(targetW, tileH)
          .setDepth(2.85 + (idx % 2) * 0.03)
      );

      if (isFinalCap) {
        break;
      }
      cursorX += Math.max(48, targetW - 20);
      idx += 1;
    }
  }

  private createShelterDecorations(
    worldWidth: number,
    waterZones: Array<{ x: number; y: number; width: number; height: number }>,
    echoNestPos: { x: number; y: number },
    npcPos: { x: number; y: number },
    trainingTargets: Array<{ id: string; x: number; y: number }>
  ): void {
    // Ground-level Sanctuary pillars, statue relics & flora matched to multi-elevation floors
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_broken_pillar", 1745, 759, 88, 200, 1.4, 0.88);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_broken_pillar", 2905, 764, 88, 200, 1.4, 0.88, true);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_statue_head", 2295, 759, 124, 84, 1.8, 0.9);

    // Carved Rune Stones & rooted vases near entrance, Echo Nest, Caretaker stairs, and East exit
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_rune_stone", 435, 783, 72, 76, 2.2, 0.92);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_rune_stone", 2960, 763, 72, 76, 2.2, 0.92);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_rooted_vase", 252, 562, 50, 62, 2.2, 0.9);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_rooted_vase", 990, 808, 52, 64, 2.2, 0.9);

    // Warm Amber crystals beside Dormitory shelf & Overgrowth overlook
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_amber_crystal", 390, 562, 54, 58, 2.4, 0.92);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_amber_crystal", 2915, 367, 52, 56, 2.4, 0.92);

    // Bioluminescent cyan ferns along both water basins, cliffs & eastern exit
    const w0 = waterZones[0] ?? { x: 592, y: 802, width: 258 };
    const w1 = waterZones[1] ?? { x: 2410, y: 802, width: 350 };
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_cyan_fern", 495, 783, 74, 70, 3.1, 0.92);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_cyan_fern", w0.x + w0.width + 24, 808, 74, 70, 3.1, 0.92, true);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_cyan_fern", w1.x - 18, 758, 76, 72, 3.1, 0.92);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_cyan_fern", 3175, 763, 78, 74, 3.1, 0.92, true);

    // Amber & cyan mushrooms
    for (const m of [
      { frame: "dec_shrooms_amber", x: 195, y: 783, w: 50, h: 62 },
      { frame: "dec_shrooms_amber", x: 1655, y: 758, w: 50, h: 62 },
      { frame: "dec_shrooms_amber", x: (trainingTargets[0]?.x ?? 1940) - 95, y: 758, w: 48, h: 58 },
      { frame: "dec_shrooms_cyan", x: 645, y: 562, w: 46, h: 56 },
      { frame: "dec_shrooms_cyan", x: 2860, y: 763, w: 50, h: 62 },
      { frame: "dec_shrooms_cyan", x: 2775, y: 367, w: 44, h: 56 },
    ]) {
      this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, m.frame, m.x, m.y, m.w, m.h, 3.1, 0.92);
    }

    // Lush moss floor tufts aligned accurately with each terrace/floor elevation
    for (const floorTuft of [
      { x: 210, y: 786 },
      { x: 435, y: 786 },
      { x: 960, y: 811 },
      { x: 1140, y: 811 },
      { x: 1410, y: 811 },
      { x: 1785, y: 761 },
      { x: 2030, y: 761 },
      { x: 2295, y: 761 },
      { x: 2980, y: 766 },
      { x: 3180, y: 766 },
    ]) {
      this.placeBottomLandmark(
        SHELTER_ASSET_KEYS.DECORATIONS,
        "dec_moss_floor",
        floorTuft.x,
        floorTuft.y,
        165,
        46,
        3.15,
        0.84
      );
    }
    for (const ledge of [
      { x: 345, y: 564, w: 120 },
      { x: 685, y: 564, w: 126 },
      { x: npcPos.x - 165, y: npcPos.y + 4, w: 132 },
      { x: npcPos.x + 165, y: npcPos.y + 4, w: 132 },
      { x: 2350, y: 524, w: 126 },
      { x: 2525, y: 524, w: 145 },
      { x: 2845, y: 369, w: 135 },
    ]) {
      this.placeBottomLandmark(
        SHELTER_ASSET_KEYS.DECORATIONS,
        "dec_moss_ledges",
        ledge.x,
        ledge.y,
        ledge.w,
        56,
        3.15,
        0.84
      );
    }

    // Hanging ceiling vines kept completely outside playable corridors
    for (let hx = 240; hx < worldWidth - 140; hx += 480) {
      this.trackObj(
        this.scene.add
          .image(hx, 98, SHELTER_ASSET_KEYS.DECORATIONS, "dec_hanging_vines")
          .setOrigin(0.5, 0)
          .setDisplaySize(134, 118)
          .setAlpha(0.84)
          .setDepth(2.3)
      );
    }

    // Soft glow motes cluster behind Echo Nest
    this.placeBottomLandmark(
      SHELTER_ASSET_KEYS.DECORATIONS,
      "dec_glow_motes_cluster",
      echoNestPos.x,
      echoNestPos.y - 8,
      180,
      130,
      2.6,
      0.78
    );
  }

  private createHangingSanctuaryLanterns(
    npcPos: { x: number; y: number },
    echoNestPos: { x: number; y: number }
  ): void {
    const spots = [
      { x: 470, y: 570 },
      { x: npcPos.x - 210, y: 230 },
      { x: npcPos.x + 210, y: 230 },
      { x: echoNestPos.x - 365, y: 570 },
      { x: 1805, y: 570 },
      { x: 2225, y: 570 },
    ];
    for (let i = 0; i < spots.length; i += 1) {
      const s = spots[i];
      const glow = this.trackObj(
        this.scene.add
          .image(s.x, s.y + 92, SHELTER_ASSET_KEYS.FX_SHEET, "fx_amber_orb")
          .setDisplaySize(175, 175)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(0.14)
          .setDepth(3.6)
      );

      const rig = this.trackObj(this.scene.add.container(s.x, s.y).setDepth(4.5));
      const chain = this.scene.add.graphics();
      chain.lineStyle(2.2, 0x3b2c20, 0.95);
      chain.lineBetween(0, 0, 0, 32);

      const lanternSprite = this.scene.add
        .image(0, 28, SHELTER_ASSET_KEYS.DECORATIONS, "dec_lantern")
        .setOrigin(0.5, 0)
        .setDisplaySize(46, 58);

      rig.add([chain, lanternSprite]);
      this.lanternRigs.push({ container: rig, glow, phaseOffset: i * 1.1 });
    }
  }

  private createCaretakerNpc(x: number, y: number): void {
    const rig = this.trackObj(this.scene.add.container(x, y).setDepth(5.8));
    rig.setData("baseY", y);
    this.caretakerRig = rig;

    const gfx = this.scene.add.graphics();
    gfx.fillStyle(0x1f2b30, 1);
    gfx.fillRoundedRect(-24, -52, 48, 52, 14);
    gfx.fillStyle(0x28353b, 0.96);
    gfx.fillTriangle(-24, -18, 0, -68, 24, -18);
    gfx.lineStyle(1.4, 0xd8b4fe, 0.34);
    gfx.strokeTriangle(-24, -18, 0, -68, 24, -18);

    gfx.fillStyle(0x0c1415, 1);
    gfx.fillEllipse(4, -56, 18, 22);
    const eyeGlowL = this.scene.add.circle(-1, -56, 2.2, 0xfef3c7, 0.92);
    const eyeGlowR = this.scene.add.circle(7, -56, 2.2, 0xfef3c7, 0.92);
    gfx.lineStyle(3, 0x453020, 0.95);
    gfx.lineBetween(18, 0, 22, -74);
    const staffGlow = this.scene.add.circle(22, -76, 6, 0xf59e0b, 0.88);
    this.caretakerStaffGlow = staffGlow;

    rig.add([gfx, eyeGlowL, eyeGlowR, staffGlow]);
  }

  private createAmbientShelterEffects(
    worldWidth: number,
    waterZones: Array<{ x: number; y: number; width: number; height: number }>,
    echoNestPos: { x: number; y: number },
    npcPos: { x: number; y: number }
  ): void {
    // 1. Warm amber light orbs around Awakening door, Caretaker chamber, Training & Main exit
    const amberOrbs = [
      { x: 145, y: 690, size: 225, alpha: 0.18, speed: 1.5 },
      { x: npcPos.x, y: npcPos.y - 60, size: 260, alpha: 0.16, speed: 1.3 },
      { x: 1940, y: 685, size: 175, alpha: 0.12, speed: 1.6 },
      { x: 3090, y: 295, size: 195, alpha: 0.17, speed: 1.55 },
      { x: 3295, y: 675, size: 210, alpha: 0.16, speed: 1.4 },
    ];
    for (const o of amberOrbs) {
      const sprite = this.trackObj(
        this.scene.add
          .image(o.x, o.y, SHELTER_ASSET_KEYS.FX_SHEET, "fx_amber_orb")
          .setDisplaySize(o.size, o.size)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(o.alpha)
          .setDepth(4.1)
      );
      this.pulsingGlows.push({
        sprite,
        baseAlpha: o.alpha * 0.78,
        ampAlpha: o.alpha * 0.3,
        baseScale: sprite.scaleX,
        ampScale: sprite.scaleX * 0.06,
        phase: Math.random() * Math.PI * 2,
        speed: o.speed,
      });
    }

    // 2. Cyan sanctuary water / Echo Nest / Overgrowth orbs
    const w0 = waterZones[0] ?? { x: 592, y: 802, width: 258, height: 83 };
    const w1 = waterZones[1] ?? { x: 2410, y: 802, width: 350, height: 83 };
    const cyanOrbs = [
      { x: w0.x + w0.width * 0.5, y: w0.y + 8, size: 190, alpha: 0.14, speed: 1.4 },
      { x: echoNestPos.x, y: echoNestPos.y - 34, size: 215, alpha: 0.16, speed: 1.3 },
      { x: w1.x + w1.width * 0.5, y: w1.y + 8, size: 195, alpha: 0.14, speed: 1.45 },
      { x: 2835, y: 310, size: 165, alpha: 0.12, speed: 1.6 },
    ];
    for (const c of cyanOrbs) {
      const sprite = this.trackObj(
        this.scene.add
          .image(c.x, c.y, SHELTER_ASSET_KEYS.FX_SHEET, "fx_cyan_orb")
          .setDisplaySize(c.size, c.size)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(c.alpha)
          .setDepth(4.1)
      );
      this.pulsingGlows.push({
        sprite,
        baseAlpha: c.alpha * 0.8,
        ampAlpha: c.alpha * 0.28,
        baseScale: sprite.scaleX,
        ampScale: sprite.scaleX * 0.05,
        phase: Math.random() * Math.PI * 2,
        speed: c.speed,
      });
    }

    // 3. Water stream, ripple & splash highlights on both waterfall pools
    for (const wz of [w0, w1]) {
      const cx = wz.x + wz.width * 0.48;
      const cy = wz.y + 8;

      const stream = this.trackObj(
        this.scene.add
          .image(cx, cy - 72, SHELTER_ASSET_KEYS.FX_SHEET, "fx_water_stream")
          .setDisplaySize(48, 150)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(0.32)
          .setDepth(4.3)
      );
      this.pulsingGlows.push({
        sprite: stream,
        baseAlpha: 0.24,
        ampAlpha: 0.14,
        baseScale: stream.scaleX,
        ampScale: stream.scaleX * 0.03,
        phase: cx * 0.01,
        speed: 2.6,
      });

      const ripple = this.trackObj(
        this.scene.add
          .image(cx, cy + 6, SHELTER_ASSET_KEYS.FX_SHEET, "fx_water_ripple")
          .setDisplaySize(130, 44)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(0.36)
          .setDepth(4.5)
      );
      this.pulsingGlows.push({
        sprite: ripple,
        baseAlpha: 0.26,
        ampAlpha: 0.16,
        baseScale: ripple.scaleX,
        ampScale: ripple.scaleX * 0.08,
        phase: 0.2,
        speed: 1.9,
      });

      const splash = this.trackObj(
        this.scene.add
          .image(cx, cy - 4, SHELTER_ASSET_KEYS.FX_SHEET, "fx_splash")
          .setDisplaySize(82, 42)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(0.34)
          .setDepth(4.55)
      );
      this.pulsingGlows.push({
        sprite: splash,
        baseAlpha: 0.22,
        ampAlpha: 0.2,
        baseScale: splash.scaleX,
        ampScale: splash.scaleX * 0.07,
        phase: 1.4,
        speed: 3.1,
      });
    }

    // 4. Gentle drifting Sanctuary spores, wisps & leaves across the full 3200px hub
    const driftSpots = [
      { frame: "fx_amber_spores", x: 185, y: 690, w: 86, h: 86, vy: -7, minY: 440, resetY: 745, alpha: 0.3 },
      { frame: "fx_cyan_spores", x: echoNestPos.x - 45, y: 710, w: 94, h: 90, vy: -8, minY: 460, resetY: 745, alpha: 0.34 },
      { frame: "fx_cyan_spores", x: echoNestPos.x + 55, y: 720, w: 88, h: 84, vy: -6.5, minY: 470, resetY: 745, alpha: 0.3 },
      { frame: "fx_amber_spores", x: npcPos.x, y: npcPos.y - 30, w: 92, h: 90, vy: -6, minY: 260, resetY: npcPos.y - 10, alpha: 0.32 },
      { frame: "fx_wisp", x: 660, y: 675, w: 72, h: 108, vy: -5.5, minY: 410, resetY: 735, alpha: 0.22 },
      { frame: "fx_dust", x: 2010, y: 645, w: 120, h: 105, vy: -3.2, minY: 380, resetY: 740, alpha: 0.16 },
      { frame: "fx_cyan_spores", x: 2525, y: 455, w: 90, h: 88, vy: -7.5, minY: 225, resetY: 500, alpha: 0.28 },
      { frame: "fx_amber_spores", x: 3090, y: 305, w: 88, h: 86, vy: -7.5, minY: 160, resetY: 345, alpha: 0.28 },
      { frame: "fx_amber_spores", x: 3260, y: 705, w: 88, h: 86, vy: -7.5, minY: 440, resetY: 745, alpha: 0.26 },
      { frame: "fx_leaves", x: 2850, y: 205, w: 68, h: 94, vy: 11, minY: 745, resetY: 150, alpha: 0.42 },
    ];
    for (const d of driftSpots) {
      if (d.x > worldWidth - 40) continue;
      const sprite = this.trackObj(
        this.scene.add
          .image(d.x, d.y, SHELTER_ASSET_KEYS.FX_SHEET, d.frame)
          .setDisplaySize(d.w, d.h)
          .setBlendMode(d.frame === "fx_leaves" ? Phaser.BlendModes.NORMAL : Phaser.BlendModes.ADD)
          .setAlpha(d.alpha)
          .setDepth(6.2)
      );
      this.driftingFx.push({
        sprite,
        baseX: d.x,
        baseY: d.y,
        vx: 0,
        vy: d.vy,
        phase: Math.random() * Math.PI * 2,
        speed: 1.15,
        baseAlpha: d.alpha * 0.65,
        ampAlpha: d.alpha * 0.35,
        minY: d.minY,
        resetY: d.resetY,
        bobX: 12,
      });
    }
  }

  private createForegroundEdgeFraming(worldWidth: number): void {
    this.trackObj(
      this.scene.add
        .image(-12, 0, SHELTER_ASSET_KEYS.FG_ROOTS)
        .setOrigin(0, 0)
        .setCrop(0, 0, 820, 560)
        .setDisplaySize(320, 220)
        .setScrollFactor(0.08, 0.08)
        .setAlpha(0.7)
        .setDepth(12)
    );

    const viewWidth = Math.max(1280, this.scene.scale.width || 1280);
    this.trackObj(
      this.scene.add
        .image(viewWidth + 16, 0, SHELTER_ASSET_KEYS.FG_ROOTS)
        .setOrigin(1, 0)
        .setCrop(2060, 0, 830, 560)
        .setDisplaySize(320, 220)
        .setScrollFactor(0.08, 0.08)
        .setAlpha(0.7)
        .setDepth(12)
    );

    this.trackObj(
      this.scene.add
        .image(-14, 0, SHELTER_ASSET_KEYS.FG_ROOTS)
        .setOrigin(0, 0)
        .setCrop(0, 0, 760, 1185)
        .setDisplaySize(420, 725)
        .setScrollFactor(0.95, 0.96)
        .setAlpha(0.76)
        .setDepth(12)
    );

    this.trackObj(
      this.scene.add
        .image(worldWidth + 16, 0, SHELTER_ASSET_KEYS.FG_ROOTS)
        .setOrigin(1, 0)
        .setCrop(2040, 0, 850, 740)
        .setDisplaySize(470, 420)
        .setScrollFactor(0.95, 0.96)
        .setAlpha(0.76)
        .setDepth(12)
    );
  }

  private buildMinimalFallback(
    worldWidth: number,
    worldHeight: number,
    blocks: StoneBlockSpec[],
    climbZones: Array<{ x: number; y: number; width: number; height: number }>,
    npcPos: { x: number; y: number }
  ): void {
    const g = this.trackObj(this.scene.add.graphics().setDepth(-20));
    g.fillStyle(0x091317, 1);
    g.fillRect(0, 0, worldWidth, worldHeight);
    g.fillStyle(0x182529, 1);
    for (const b of blocks) {
      g.fillRect(b.left, b.top, b.width, b.height);
    }
    for (const climbVine of climbZones) {
      g.fillStyle(0x3f2d21, 1);
      g.fillRect(climbVine.x + climbVine.width / 2 - 4, climbVine.y, 8, climbVine.height);
    }
    this.createCaretakerNpc(npcPos.x, npcPos.y);
  }
}
