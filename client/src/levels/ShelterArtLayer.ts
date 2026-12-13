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
  private readonly trackedBackdropRoles: Array<{ role: string; obj: Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle }> = [];

  private lanternContainer: Phaser.GameObjects.Container | null = null;
  private lanternGlow: Phaser.GameObjects.Image | null = null;
  private cisternWaterSurface: Phaser.GameObjects.Graphics | null = null;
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
    this.lanternContainer = null;
    this.lanternGlow = null;
    this.cisternWaterSurface = null;
    this.caretakerRig = null;
    this.caretakerStaffGlow = null;
  }

  build(
    worldWidth: number,
    worldHeight: number,
    blocks: StoneBlockSpec[],
    climbVine: { x: number; y: number; width: number; height: number } | undefined,
    npcPos: { x: number; y: number },
    waterZone?: { x: number; y: number; width: number; height: number }
  ): void {
    const assetsReady = prepareShelterTextures(this.scene);
    this.assetsReady = assetsReady;
    this.trackedBackdropRoles.length = 0;
    if (!assetsReady) {
      this.buildMinimalFallback(worldWidth, worldHeight, blocks, climbVine, npcPos);
      return;
    }

    this.createParallaxBackdrop(worldWidth, worldHeight);
    if (this.scene.textures.exists(SHELTER_ASSET_KEYS.LANDMARKS) || this.scene.textures.exists(SHELTER_ASSET_KEYS.HEARTH)) {
      this.createSanctuaryLandmarks(waterZone);
    }
    if (this.scene.textures.exists(SHELTER_ASSET_KEYS.CLIMB_ROOTS)) {
      this.createStructuralRootsAndVines(climbVine);
    }
    if (this.scene.textures.exists(SHELTER_ASSET_KEYS.PLATFORM_TILES)) {
      this.createPlatformAndTerrainArtwork(blocks, waterZone);
    }
    if (this.scene.textures.exists(SHELTER_ASSET_KEYS.DECORATIONS)) {
      this.createShelterDecorations(waterZone);
      this.createHangingHearthLantern(996, 442);
    }
    this.createCaretakerNpc(npcPos.x, npcPos.y);
    if (this.scene.textures.exists(SHELTER_ASSET_KEYS.FX_SHEET)) {
      this.createAmbientShelterEffects(worldWidth, waterZone);
    }
    if (this.scene.textures.exists(SHELTER_ASSET_KEYS.FG_ROOTS)) {
      this.createForegroundEdgeFraming();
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

  update(deltaMs: number): void {
    const dt = Math.min(deltaMs, 50) / 1000;
    this.animPhase += dt * 1.65;

    if (this.lanternContainer) {
      this.lanternContainer.setAngle(Math.sin(this.animPhase * 0.72) * 2.4);
    }
    if (this.lanternGlow) {
      this.lanternGlow.setAlpha(0.14 + 0.04 * Math.sin(this.animPhase * 2.4));
      this.lanternGlow.setScale(0.95 + 0.06 * Math.sin(this.animPhase * 2.0));
    }
    if (this.caretakerRig) {
      const baseY = this.caretakerRig.getData("baseY") as number;
      this.caretakerRig.y = baseY + Math.sin(this.animPhase * 0.9) * 1.1;
    }
    if (this.cisternWaterSurface) {
      this.cisternWaterSurface.y = Math.sin(this.animPhase * 1.45) * 1.1;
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
      const src = exists ? (this.scene.textures.get(sk).getSourceImage() as { width?: number; height?: number } | undefined) : undefined;
      softTextures[sk] = {
        exists,
        width: src?.width ?? 0,
        height: src?.height ?? 0,
      };
    }

    const backdropLayers: ShelterLayerDiagnostic[] = this.trackedBackdropRoles.map(({ role, obj }) => {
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
    });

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
    // Deep cavern anchor color prevents any edge gaps on wide/ultrawide screens.
    const abyss = this.trackObj(
      this.scene.add
        .rectangle(worldWidth / 2, worldHeight / 2, worldWidth, worldHeight, 0x071115, 1)
        .setDepth(-30)
    );
    this.trackedBackdropRoles.push({ role: "abyss_rect", obj: abyss });

    // 1. Far distant cavern forest & underground waterfall (`shelter_bg_far.png`, cropped to exclude watermark)
    const far = this.trackObj(
      this.scene.add
        .image(-70, -24, SHELTER_ASSET_KEYS.BG_FAR)
        .setOrigin(0, 0)
        .setCrop(0, 0, 2890, 1185)
        .setDisplaySize(2080, 960)
        .setScrollFactor(0.18, 0.42)
        .setAlpha(0.9)
        .setTint(0xa7cad1)
        .setDepth(-24)
    );
    this.trackedBackdropRoles.push({ role: "bg_far", obj: far });

    // Subtle atmospheric dusk veil over far valleys to preserve foreground figure-ground contrast
    const veil1 = this.trackObj(
      this.scene.add
        .rectangle(worldWidth / 2, worldHeight / 2, worldWidth, worldHeight, 0x0a171c, 0.12)
        .setDepth(-21)
    );
    this.trackedBackdropRoles.push({ role: "far_veil_rect", obj: veil1 });

    // 2. Midground ruined sandstone arches & guardian sanctums (runtime feathered center arch)
    const midKey = this.scene.textures.exists(SHELTER_ASSET_KEYS.BG_MID_SOFT)
      ? SHELTER_ASSET_KEYS.BG_MID_SOFT
      : SHELTER_ASSET_KEYS.BG_MID;
    const mid = this.trackObj(
      this.scene.add
        .image(-60, 12, midKey)
        .setOrigin(0, 0)
        .setDisplaySize(2200, 1020)
        .setScrollFactor(0.36, 0.72)
        .setAlpha(0.82)
        .setTint(0xaec6c8)
        .setDepth(-18)
    );
    if (midKey === SHELTER_ASSET_KEYS.BG_MID) {
      mid.setCrop(0, 0, 2890, 1185);
    }
    this.trackedBackdropRoles.push({ role: "bg_mid", obj: mid });

    // 3. Soft-feathered Sanctuary Hearth Hall chamber tucked behind the central rest zone (x ~ 620..1580)
    const safeKey = this.scene.textures.exists(SHELTER_ASSET_KEYS.SAFE_ROOM_SOFT)
      ? SHELTER_ASSET_KEYS.SAFE_ROOM_SOFT
      : SHELTER_ASSET_KEYS.SAFE_ROOM;
    const safeRoom = this.trackObj(
      this.scene.add
        .image(965, 455, safeKey)
        .setOrigin(0.5, 0.5)
        .setDisplaySize(1480, 760)
        .setScrollFactor(0.68, 0.9)
        .setAlpha(0.8)
        .setDepth(-13)
    );
    if (safeKey === SHELTER_ASSET_KEYS.SAFE_ROOM) {
      safeRoom.setCrop(180, 0, 2660, 1185);
    }
    this.trackedBackdropRoles.push({ role: "safe_room", obj: safeRoom });

    // Light depth mist separating background ruins from gameplay foreground terrain
    const veil2 = this.trackObj(
      this.scene.add
        .rectangle(worldWidth / 2, worldHeight * 0.62, worldWidth, worldHeight * 0.76, 0x09161b, 0.1)
        .setDepth(-9)
    );
    this.trackedBackdropRoles.push({ role: "depth_mist_rect", obj: veil2 });
  }

  private createSanctuaryLandmarks(waterZone?: {
    x: number;
    y: number;
    width: number;
    height: number;
  }): void {
    // Back portal (Awakening passage, x=110, floor y=760)
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.LANDMARKS, "lm_sacred_arch", 110, 764, 225, 200, 0.8, 0.94);

    // West sealed ancient gate lore alcove between Awakening door and drop shaft
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.LANDMARKS, "lm_sealed_door", 242, 762, 185, 175, 0.5, 0.76);

    // Old Dormitory sleeping alcove (upper-west platform y=540, kept soft behind crawl secret)
    this.placeBottomLandmark(
      SHELTER_ASSET_KEYS.LANDMARKS,
      "lm_sleeping_alcove",
      258,
      542,
      155,
      125,
      0.7,
      0.86
    );

    // Guardian Sanctuary Knight Statue standing watch left of the Hearth (x=768, floor y=760)
    this.placeBottomLandmark(
      SHELTER_ASSET_KEYS.LANDMARKS,
      "lm_knight_statue",
      768,
      762,
      188,
      188,
      0.9,
      0.92
    );

    // Sanctuary Hearth checkpoint shrine (`shelter_hearth.png`) at room_02_cp1 (x=920, y=760)
    const hearthDeck = this.getDeckFrac(SHELTER_ASSET_KEYS.HEARTH, "hearth_shrine", 0.96);
    this.trackObj(
      this.scene.add
        .image(920, 762, SHELTER_ASSET_KEYS.HEARTH, "hearth_shrine")
        .setOrigin(0.5, hearthDeck)
        .setDisplaySize(242, 220)
        .setDepth(1.4)
    );

    // Root Workshop alcove behind Caretaker / Training Dummy (x=1185, y=760)
    this.placeBottomLandmark(
      SHELTER_ASSET_KEYS.LANDMARKS,
      "lm_workshop_alcove",
      1182,
      762,
      205,
      166,
      0.85,
      0.92
    );

    // Ancient stone bridge & arch anchoring the eastern hall & Forgotten Passage exit
    this.placeBottomLandmark(
      SHELTER_ASSET_KEYS.LANDMARKS,
      "lm_stone_bridge",
      1820,
      762,
      245,
      154,
      0.65,
      0.82
    );

    // Forgotten Passage eastern doorway (`exit_portal`, x=2140, y=760)
    this.placeBottomLandmark(
      SHELTER_ASSET_KEYS.LANDMARKS,
      "lm_portal_arch",
      2140,
      764,
      225,
      202,
      0.9,
      0.96
    );

    // Overgrowth canopy balcony exit (`shelter_overgrowth_arch`, x=2230, balcony floor y=495)
    this.placeBottomLandmark(
      SHELTER_ASSET_KEYS.LANDMARKS,
      "lm_sacred_arch",
      2230,
      498,
      185,
      170,
      0.9,
      0.94,
      true
    );

    // Lower Cistern ambient trickle waterfall behind the pool
    const cisternCenterX = waterZone ? waterZone.x + waterZone.width / 2 : 548;
    const cisternBottomY = waterZone ? waterZone.y + waterZone.height + 12 : 856;
    this.placeBottomLandmark(
      SHELTER_ASSET_KEYS.DECORATIONS,
      "dec_waterfall_prop",
      cisternCenterX,
      cisternBottomY,
      138,
      195,
      0.6,
      0.78
    );

    // Subtle moisture waterfall framing Drop Shaft (`south_drop_shaft` at x=400) so it reads as a safe wet chute
    this.placeBottomLandmark(
      SHELTER_ASSET_KEYS.DECORATIONS,
      "dec_waterfall_prop",
      400,
      1058,
      112,
      215,
      0.55,
      0.66
    );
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

  private createStructuralRootsAndVines(climbVine?: {
    x: number;
    y: number;
    width: number;
    height: number;
  }): void {
    // Heavy carved root arches visually supporting Old Dormitory (y=540..760) & Overgrowth Balcony (y=495..760)
    this.trackObj(
      this.scene.add
        .image(164, 650, SHELTER_ASSET_KEYS.CLIMB_ROOTS, "climb_fork_trunk")
        .setOrigin(0.5, 0.5)
        .setDisplaySize(145, 240)
        .setAlpha(0.88)
        .setDepth(1.2)
    );

    this.trackObj(
      this.scene.add
        .image(780, 655, SHELTER_ASSET_KEYS.CLIMB_ROOTS, "climb_stone_roots")
        .setOrigin(0.5, 0.5)
        .setDisplaySize(130, 245)
        .setAlpha(0.9)
        .setDepth(1.2)
    );

    this.trackObj(
      this.scene.add
        .image(1105, 622, SHELTER_ASSET_KEYS.CLIMB_ROOTS, "climb_arch_root")
        .setOrigin(0.5, 0.5)
        .setDisplaySize(210, 305)
        .setAlpha(0.74)
        .setDepth(0.4)
    );

    this.trackObj(
      this.scene.add
        .image(1395, 602, SHELTER_ASSET_KEYS.CLIMB_ROOTS, "climb_trunk_thick")
        .setOrigin(0.5, 0.5)
        .setDisplaySize(95, 340)
        .setAlpha(0.76)
        .setDepth(0.4)
    );

    this.trackObj(
      this.scene.add
        .image(2085, 632, SHELTER_ASSET_KEYS.CLIMB_ROOTS, "climb_stone_roots")
        .setOrigin(0.5, 0.5)
        .setDisplaySize(138, 285)
        .setFlipX(true)
        .setAlpha(0.85)
        .setDepth(1.1)
    );

    // East Gate pillar root wrapping (x=1656, y=120..540)
    this.trackObj(
      this.scene.add
        .image(1656, 330, SHELTER_ASSET_KEYS.CLIMB_ROOTS, "climb_trunk_thick")
        .setOrigin(0.5, 0.5)
        .setDisplaySize(78, 435)
        .setAlpha(0.88)
        .setDepth(1.7)
    );

    // Primary climbable Sanctuary vine shaft (`climbZones[0]` = { x:640, y:508, width:42, height:252 })
    if (climbVine) {
      const vineCx = climbVine.x + climbVine.width / 2;
      const vineTop = climbVine.y - 8;
      const vineHeight = climbVine.height + 16;

      this.trackObj(
        this.scene.add
          .image(vineCx, vineTop, SHELTER_ASSET_KEYS.CLIMB_ROOTS, "climb_vine_twisted")
          .setOrigin(0.5, 0)
          .setDisplaySize(54, vineHeight)
          .setDepth(3.3)
      );

      this.trackObj(
        this.scene.add
          .image(vineCx + 8, vineTop + 4, SHELTER_ASSET_KEYS.CLIMB_ROOTS, "climb_rope_vine")
          .setOrigin(0.5, 0)
          .setDisplaySize(30, vineHeight - 6)
          .setAlpha(0.92)
          .setDepth(3.4)
      );
    }
  }

  private createPlatformAndTerrainArtwork(
    blocks: StoneBlockSpec[],
    waterZone?: { x: number; y: number; width: number; height: number }
  ): void {
    const terrainBack = this.trackObj(this.scene.add.graphics().setDepth(2));

    // Upper cavern ceiling root roof so upper screen boundary feels grounded
    terrainBack.fillStyle(0x0c1518, 1);
    terrainBack.fillRect(0, 0, 2400, 122);
    terrainBack.lineStyle(2, 0x1e3035, 0.6);
    terrainBack.lineBetween(0, 121, 2400, 121);

    for (let hx = 140; hx < 2360; hx += 360) {
      this.trackObj(
        this.scene.add
          .image(hx, 114, SHELTER_ASSET_KEYS.CLIMB_ROOTS, "climb_branch_horiz")
          .setOrigin(0.5, 0.5)
          .setDisplaySize(290, 96)
          .setFlipX((hx / 360) % 2 === 1)
          .setAlpha(0.75)
          .setDepth(2.2)
      );
    }

    for (const b of blocks) {
      // 1. Crawl duct lintel (x:330..416, y:420..504): strictly bounded so 36px crawl gap (y:504..540) never gets covered!
      if (b.left >= 325 && b.left <= 340 && b.top === 420 && b.height <= 90) {
        terrainBack.fillStyle(0x162225, 1);
        terrainBack.fillRect(b.left, b.top, b.width, b.height);
        this.trackObj(
          this.scene.add
            .image(b.left, b.top, SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_stone_steps")
            .setOrigin(0, 0)
            .setDisplaySize(b.width, b.height)
            .setDepth(2.8)
        );
        continue;
      }

      // 2. Tall side walls / vertical gate pillars (width <= 60 and height >= 160)
      if (b.width <= 60 && b.height >= 160) {
        terrainBack.fillStyle(0x0d1619, 1);
        terrainBack.fillRect(b.left, b.top, b.width, b.height);
        const isRightEdge = b.left > 2200;
        const segmentH = 148;
        const count = Math.max(1, Math.ceil(b.height / segmentH));
        for (let i = 0; i < count; i += 1) {
          const segY = b.top + i * segmentH;
          const remainingH = Math.min(segmentH + 14, b.top + b.height - segY + 8);
          this.trackObj(
            this.scene.add
              .image(
                b.left + b.width / 2,
                segY,
                SHELTER_ASSET_KEYS.PLATFORM_TILES,
                "plat_pillar_wall"
              )
              .setOrigin(0.5, 0)
              .setDisplaySize(b.width + 12, remainingH)
              .setFlipX(isRightEdge)
              .setDepth(2.6)
          );
        }
        continue;
      }

      // 3. Cistern narrow side lips (left 460/604, top 806)
      if (b.width <= 40 && b.height >= 200) {
        terrainBack.fillStyle(0x111c20, 1);
        terrainBack.fillRect(b.left, b.top, b.width, b.height);
        const deckFrac = this.getDeckFrac(SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_stone_steps", 0.097);
        this.trackObj(
          this.scene.add
            .image(b.left + b.width / 2, b.top, SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_stone_steps")
            .setOrigin(0.5, deckFrac)
            .setDisplaySize(b.width + 14, 58)
            .setFlipX(b.left > 550)
            .setDepth(2.9)
        );
        continue;
      }

      // 4. Deep ground & sub-floor slabs (height >= 60)
      if (b.height >= 60) {
        // Fill solid subterranean bedrock strictly below the top cap
        terrainBack.fillStyle(0x0b1215, 1);
        terrainBack.fillRect(b.left, b.top + 18, b.width, Math.max(12, b.height - 18));

        // Add subtle painted subterranean stone masonry strata underneath deep floors
        if (b.width >= 300 && b.height >= 200) {
          for (let sx = b.left + 120; sx < b.left + b.width + 60; sx += 236) {
            this.trackObj(
              this.scene.add
                .image(sx, b.top + 82, SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_pillar_wall")
                .setOrigin(0.5, 0)
                .setDisplaySize(256, Math.min(250, b.height - 82))
                .setTint(0x475c61)
                .setAlpha(0.24)
                .setDepth(2.15)
            );
          }
        }

        // Add subtle organic dark root veins into subterranean earth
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

      // 5. Elevated shelves, steps, and canopy bridges
      this.dressHorizontalPlatformSurface(b);
    }

    // Subtle translucent reflective water layer for the Lower Cistern (`waterZones[0]`)
    if (waterZone) {
      this.trackObj(
        this.scene.add
          .rectangle(
            waterZone.x + waterZone.width / 2,
            waterZone.y + waterZone.height / 2,
            waterZone.width,
            waterZone.height,
            0x0c4a6e,
            0.34
          )
          .setDepth(4.2)
      );

      const surface = this.trackObj(this.scene.add.graphics().setDepth(4.4));
      this.cisternWaterSurface = surface;
      surface.fillStyle(0x5eead4, 0.28);
      surface.fillRect(waterZone.x + 2, waterZone.y, waterZone.width - 4, 4);
      surface.lineStyle(1.5, 0x99f6e4, 0.65);
      surface.lineBetween(waterZone.x + 2, waterZone.y + 1, waterZone.x + waterZone.width - 2, waterZone.y + 1);
    }
  }

  /**
   * Aligns painted `shelter_platform_tiles.png` sprites onto a collider's top deck
   * using each frame's measured `deckOffsetFrac` so player feet rest flush on the painted stone.
   */
  private dressHorizontalPlatformSurface(b: StoneBlockSpec): void {
    // Drop shaft catch bed (`left: 340, top: 1055, width: 120`)
    if (b.left === 340 && b.top === 1055) {
      const deckFrac = this.getDeckFrac(SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_moss_small", 0.115);
      this.trackObj(
        this.scene.add
          .image(b.left + b.width / 2, b.top, SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_moss_small")
          .setOrigin(0.5, deckFrac)
          .setDisplaySize(b.width + 14, 72)
          .setDepth(2.9)
      );
      return;
    }

    // Cistern bottom bed (`left: 460, top: 852`)
    if (b.left === 460 && b.top === 852) {
      const deckFrac = this.getDeckFrac(SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_moss_small", 0.115);
      this.trackObj(
        this.scene.add
          .image(b.left + b.width / 2, b.top, SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_moss_small")
          .setOrigin(0.5, deckFrac)
          .setDisplaySize(b.width, 64)
          .setDepth(2.7)
      );
      return;
    }

    // Short stepping stones (`width <= 140`)
    if (b.width <= 140) {
      const frame = b.left > 1800 ? "plat_broken_stair" : "plat_moss_small";
      const deckFrac = this.getDeckFrac(SHELTER_ASSET_KEYS.PLATFORM_TILES, frame, 0.115);
      this.trackObj(
        this.scene.add
          .image(b.left + b.width / 2, b.top, SHELTER_ASSET_KEYS.PLATFORM_TILES, frame)
          .setOrigin(0.5, deckFrac)
          .setDisplaySize(b.width + 18, frame === "plat_broken_stair" ? 68 : 60)
          .setDepth(3)
      );
      return;
    }

    // Canopy & elevated branches (`top < 520`)
    if (b.top < 520 && b.width < 240) {
      const frame = b.left < 1200 ? "plat_root_branch" : "plat_thin_slab";
      const deckFrac = this.getDeckFrac(SHELTER_ASSET_KEYS.PLATFORM_TILES, frame, 0.12);
      this.trackObj(
        this.scene.add
          .image(b.left + b.width / 2, b.top, SHELTER_ASSET_KEYS.PLATFORM_TILES, frame)
          .setOrigin(0.5, deckFrac)
          .setDisplaySize(b.width + 18, 86)
          .setDepth(3)
      );
      return;
    }

    // Old Dormitory shelf (x=185..625): ends with crumbled stone edge at the climb shaft!
    if (b.left === 185 && b.top === 540) {
      const f1 = "plat_moss_med";
      const f2 = "plat_crumbled_right";
      this.trackObj(
        this.scene.add
          .image(182, b.top, SHELTER_ASSET_KEYS.PLATFORM_TILES, f1)
          .setOrigin(0, this.getDeckFrac(SHELTER_ASSET_KEYS.PLATFORM_TILES, f1, 0.126))
          .setDisplaySize(256, 86)
          .setDepth(2.9)
      );
      this.trackObj(
        this.scene.add
          .image(424, b.top, SHELTER_ASSET_KEYS.PLATFORM_TILES, f2)
          .setOrigin(0, this.getDeckFrac(SHELTER_ASSET_KEYS.PLATFORM_TILES, f2, 0.126))
          .setDisplaySize(208, 92)
          .setDepth(2.9)
      );
      return;
    }

    // Central climb balcony (`left: 697, top: 540, width: 225`)
    if (b.left === 697 && b.top === 540) {
      const frame = "plat_root_supported";
      this.trackObj(
        this.scene.add
          .image(b.left + b.width / 2, b.top, SHELTER_ASSET_KEYS.PLATFORM_TILES, frame)
          .setOrigin(0.5, this.getDeckFrac(SHELTER_ASSET_KEYS.PLATFORM_TILES, frame, 0.062))
          .setDisplaySize(b.width + 14, 108)
          .setDepth(2.9)
      );
      return;
    }

    // West entrance floor ending at Drop Shaft lip (`left: 0, top: 760, width: 340`)
    if (b.left === 0 && b.top === 760 && b.width === 340) {
      this.trackObj(
        this.scene.add
          .image(0, b.top, SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_moss_med")
          .setOrigin(0, this.getDeckFrac(SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_moss_med", 0.126))
          .setDisplaySize(218, 98)
          .setDepth(2.9)
      );
      this.trackObj(
        this.scene.add
          .image(198, b.top, SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_crumbled_right")
          .setOrigin(0, this.getDeckFrac(SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_crumbled_right", 0.126))
          .setDisplaySize(148, 102)
          .setDepth(2.95)
      );
      return;
    }

    // Wide floors & balconies (including `left: 635..2400, top: 760` and `left: 2040, top: 495`)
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

  private createShelterDecorations(waterZone?: {
    x: number;
    y: number;
    width: number;
    height: number;
  }): void {
    // Fallen Sanctuary statue head near East ruined bridge
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_statue_head", 1742, 764, 128, 86, 1.8, 0.9);

    // Cracked pillar remnant along eastern corridor
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_broken_pillar", 1978, 764, 92, 205, 1.4, 0.88);

    // Carved Rune Stone near Root Workshop & East Lever conduit (`1380, 760`)
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_rune_stone", 1372, 763, 74, 78, 2.2, 0.92);

    // Root-entwined vase in Old Dormitory & beside Hearth
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_rooted_vase", 196, 542, 54, 66, 2.2, 0.9);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_rooted_vase", 834, 762, 50, 62, 2.3, 0.9);

    // Warm Amber Crystal beside west shortcut & Hearth canopy
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_amber_crystal", 564, 542, 62, 64, 2.4, 0.94);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_amber_crystal", 1118, 484, 56, 58, 2.4, 0.9);

    // Bioluminescent cyan ferns (cistern, west landing, east step)
    const cyanLipX = waterZone ? waterZone.x - 12 : 458;
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_cyan_fern", cyanLipX, 763, 76, 72, 3.1, 0.9);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_cyan_fern", 698, 763, 70, 66, 3.1, 0.88);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_cyan_fern", 2065, 763, 78, 74, 3.1, 0.9, true);

    // Glowing mushroom clusters placed intentionally along stone transitions (never blocking prompts)
    const amberShrooms = [
      { x: 308, y: 763, w: 54, h: 66 },
      { x: 868, y: 763, w: 48, h: 58 },
      { x: 1412, y: 440, w: 46, h: 56 },
    ];
    for (const m of amberShrooms) {
      this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_shrooms_amber", m.x, m.y, m.w, m.h, 3.1, 0.92);
    }

    const cyanShrooms = [
      { x: 158, y: 652, w: 44, h: 56 },
      { x: 356, y: 1057, w: 48, h: 62 },
      { x: 1898, y: 763, w: 48, h: 60 },
      { x: 2292, y: 497, w: 46, h: 58 },
    ];
    for (const m of cyanShrooms) {
      this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_shrooms_cyan", m.x, m.y, m.w, m.h, 3.1, 0.92);
    }

    // Lush moss edge tufts hugging floors & platforms
    for (const mx of [220, 745, 995, 1340, 1785, 2110]) {
      this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_moss_floor", mx, 768, 175, 48, 3.15, 0.82);
    }
    for (const ledge of [
      { x: 795, y: 545, w: 112 },
      { x: 1095, y: 487, w: 108 },
      { x: 1395, y: 443, w: 112 },
      { x: 2155, y: 500, w: 130 },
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

    // Ceiling & underside hanging vines kept well clear of climb/crawl zones
    for (const hv of [
      { x: 280, y: 120, w: 125, h: 112 },
      { x: 870, y: 120, w: 135, h: 122 },
      { x: 1510, y: 120, w: 130, h: 116 },
      { x: 1920, y: 120, w: 138, h: 122 },
      { x: 2180, y: 525, w: 120, h: 98 },
    ]) {
      this.trackObj(
        this.scene.add
          .image(hv.x, hv.y, SHELTER_ASSET_KEYS.DECORATIONS, "dec_hanging_vines")
          .setOrigin(0.5, 0)
          .setDisplaySize(hv.w, hv.h)
          .setAlpha(0.84)
          .setDepth(2.3)
      );
    }

    // Subtle soft glow motes painted cluster behind Hearth
    this.placeBottomLandmark(
      SHELTER_ASSET_KEYS.DECORATIONS,
      "dec_glow_motes_cluster",
      955,
      748,
      165,
      120,
      2.6,
      0.72
    );
  }

  private createHangingHearthLantern(x: number, ceilingY: number): void {
    const aura = this.trackObj(
      this.scene.add
        .image(x, ceilingY + 135, SHELTER_ASSET_KEYS.FX_SHEET, "fx_amber_orb")
        .setDisplaySize(230, 230)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0.15)
        .setDepth(3.6)
    );
    this.lanternGlow = aura;

    const rig = this.trackObj(this.scene.add.container(x, ceilingY).setDepth(4.5));
    this.lanternContainer = rig;

    const chain = this.scene.add.graphics();
    chain.lineStyle(2.5, 0x3b2c20, 0.95);
    chain.lineBetween(0, 0, 0, 36);

    const lanternSprite = this.scene.add
      .image(0, 32, SHELTER_ASSET_KEYS.DECORATIONS, "dec_lantern")
      .setOrigin(0.5, 0)
      .setDisplaySize(54, 68);

    rig.add([chain, lanternSprite]);
  }

  private createCaretakerNpc(x: number, y: number): void {
    const rig = this.trackObj(this.scene.add.container(x, y).setDepth(7));
    rig.setData("baseY", y);
    this.caretakerRig = rig;

    const gfx = this.scene.add.graphics();
    gfx.fillStyle(0x192826, 0.98);
    gfx.fillPoints(
      [
        new Phaser.Geom.Point(-22, 0),
        new Phaser.Geom.Point(-18, -52),
        new Phaser.Geom.Point(-4, -76),
        new Phaser.Geom.Point(14, -64),
        new Phaser.Geom.Point(20, 0),
      ],
      true
    );
    gfx.lineStyle(1.8, 0x4b6357, 0.75);
    gfx.strokePoints(
      [
        new Phaser.Geom.Point(-22, 0),
        new Phaser.Geom.Point(-18, -52),
        new Phaser.Geom.Point(-4, -76),
        new Phaser.Geom.Point(14, -64),
        new Phaser.Geom.Point(20, 0),
      ],
      true
    );

    gfx.fillStyle(0x0c1415, 1);
    gfx.fillEllipse(4, -56, 18, 22);
    const eyeGlow = this.scene.add.circle(7, -56, 2.2, 0xfde68a, 0.9);
    gfx.lineStyle(3, 0x453020, 0.95);
    gfx.lineBetween(18, 0, 22, -74);
    const staffGlow = this.scene.add.circle(22, -76, 6, 0xf59e0b, 0.85);
    this.caretakerStaffGlow = staffGlow;

    rig.add([gfx, eyeGlow, staffGlow]);
  }

  private createAmbientShelterEffects(
    worldWidth: number,
    waterZone?: { x: number; y: number; width: number; height: number }
  ): void {
    // 1. Hearth & Workshop warm amber light orbs + gentle spore clouds
    const amberOrbs = [
      { x: 920, y: 690, size: 240, alpha: 0.16, speed: 1.4 },
      { x: 1185, y: 695, size: 190, alpha: 0.12, speed: 1.7 },
      { x: 564, y: 515, size: 108, alpha: 0.1, speed: 1.9 },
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

    // 2. Cyan sanctuary water / shaft orbs (`drop shaft`, `cistern`, `overgrowth balcony`)
    const cisternX = waterZone ? waterZone.x + waterZone.width / 2 : 548;
    const cisternY = waterZone ? waterZone.y + 8 : 790;
    const cyanOrbs = [
      { x: cisternX, y: cisternY, size: 175, alpha: 0.13, speed: 1.5 },
      { x: 400, y: 1005, size: 145, alpha: 0.12, speed: 1.3 },
      { x: 2230, y: 420, size: 165, alpha: 0.11, speed: 1.6 },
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

    // 3. Cistern water stream, ripples, and surface splash FX (`shelter_fx_sheet.png`)
    const stream = this.trackObj(
      this.scene.add
        .image(cisternX, cisternY - 68, SHELTER_ASSET_KEYS.FX_SHEET, "fx_water_stream")
        .setDisplaySize(44, 140)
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
      phase: 0.7,
      speed: 2.6,
    });

    const ripple = this.trackObj(
      this.scene.add
        .image(cisternX, cisternY + 6, SHELTER_ASSET_KEYS.FX_SHEET, "fx_water_ripple")
        .setDisplaySize(118, 42)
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
        .image(cisternX, cisternY - 4, SHELTER_ASSET_KEYS.FX_SHEET, "fx_splash")
        .setDisplaySize(76, 40)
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

    // 4. Lightweight drifting spores, sanctuary wisps, dust clouds & occasional leaves
    const driftSpots = [
      { frame: "fx_amber_spores", x: 910, y: 710, w: 96, h: 92, vy: -8, minY: 420, resetY: 742, alpha: 0.34 },
      { frame: "fx_amber_spores", x: 1185, y: 720, w: 86, h: 82, vy: -6.5, minY: 460, resetY: 742, alpha: 0.28 },
      { frame: "fx_cyan_spores", x: 545, y: 740, w: 84, h: 82, vy: -7, minY: 490, resetY: 750, alpha: 0.26 },
      { frame: "fx_cyan_spores", x: 2150, y: 715, w: 88, h: 86, vy: -7.5, minY: 440, resetY: 745, alpha: 0.26 },
      { frame: "fx_wisp", x: 760, y: 660, w: 72, h: 108, vy: -5.5, minY: 380, resetY: 735, alpha: 0.22 },
      { frame: "fx_dust", x: 1460, y: 610, w: 120, h: 105, vy: -3.2, minY: 360, resetY: 720, alpha: 0.16 },
      { frame: "fx_dust", x: 310, y: 645, w: 112, h: 98, vy: -3.0, minY: 410, resetY: 725, alpha: 0.16 },
      { frame: "fx_leaves", x: 1980, y: 240, w: 68, h: 94, vy: 11, minY: 745, resetY: 165, alpha: 0.42 },
    ];
    for (const d of driftSpots) {
      if (d.x > worldWidth - 60) continue;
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

  private createForegroundEdgeFraming(): void {
    // Subtle corner root framing slices only — never covers center gameplay, platforms, or players.
    this.trackObj(
      this.scene.add
        .image(-12, 0, SHELTER_ASSET_KEYS.FG_ROOTS)
        .setOrigin(0, 0)
        .setCrop(0, 0, 760, 1185)
        .setDisplaySize(465, 745)
        .setScrollFactor(0.94, 0.96)
        .setAlpha(0.76)
        .setDepth(12)
    );

    this.trackObj(
      this.scene.add
        .image(2415, 0, SHELTER_ASSET_KEYS.FG_ROOTS)
        .setOrigin(1, 0)
        .setCrop(2040, 0, 850, 740)
        .setDisplaySize(495, 435)
        .setScrollFactor(0.94, 0.96)
        .setAlpha(0.72)
        .setDepth(12)
    );
  }

  private buildMinimalFallback(
    worldWidth: number,
    worldHeight: number,
    blocks: StoneBlockSpec[],
    climbVine: { x: number; y: number; width: number; height: number } | undefined,
    npcPos: { x: number; y: number }
  ): void {
    const g = this.trackObj(this.scene.add.graphics().setDepth(-20));
    g.fillStyle(0x091317, 1);
    g.fillRect(0, 0, worldWidth, worldHeight);
    g.fillStyle(0x182529, 1);
    for (const b of blocks) {
      g.fillRect(b.left, b.top, b.width, b.height);
    }
    if (climbVine) {
      g.fillStyle(0x3f2d21, 1);
      g.fillRect(climbVine.x + climbVine.width / 2 - 4, climbVine.y, 8, climbVine.height);
    }
    this.createCaretakerNpc(npcPos.x, npcPos.y);
  }
}
