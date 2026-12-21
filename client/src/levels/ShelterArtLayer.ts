import Phaser from "phaser";
import { AWAKENING_ASSET_KEYS } from "./AwakeningAssetManifest";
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

type SwayingSprite = {
  sprite: Phaser.GameObjects.Image;
  baseAngle: number;
  ampDeg: number;
  phase: number;
  speed: number;
};

type WaterfallStreamAnim = {
  backVeil: Phaser.GameObjects.TileSprite | null;
  mainStream: Phaser.GameObjects.TileSprite | null;
  tendrilL: Phaser.GameObjects.TileSprite | null;
  tendrilR: Phaser.GameObjects.TileSprite | null;
  foamStream: Phaser.GameObjects.TileSprite | null;
};

type PoolSurfaceAnim = {
  sprite: Phaser.GameObjects.TileSprite;
  x: number;
  width: number;
};

type MistRibbon = {
  sprite: Phaser.GameObjects.Image;
  minX: number;
  span: number;
  speed: number;
  phase: number;
  baseAlpha: number;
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

const SH_BG_FAR_SEAMLESS_KEY = "shelter-bg-far-seamless-v2";
const SH_BG_MID_SEAMLESS_KEY = "shelter-bg-mid-seamless-v2";
const SH_CANOPY_FEATHERED_KEY = "shelter-canopy-feathered-v2";
const SH_CLIMB_ARCH_CLEAN_KEY = "shelter-climb-arch-clean-v2";
const SH_CLIMB_TRUNK_CLEAN_KEY = "shelter-climb-trunk-clean-v2";
const SH_CLIMB_FORK_CLEAN_KEY = "shelter-climb-fork-clean-v2";
const SH_CLIMB_BRANCH_CLEAN_KEY = "shelter-climb-branch-clean-v2";
const SH_WATER_BACK_KEY = "shelter-water-back-v2";
const SH_WATER_CORE_KEY = "shelter-water-core-v2";
const SH_WATER_FOAM_KEY = "shelter-water-foam-v2";
const SH_WATER_MIST_KEY = "shelter-water-mist-v2";
const SH_LIGHT_SHAFT_KEY = "shelter-light-shaft-v2";

/**
 * Hand-painted atmospheric visual environment for Stage 2: THE ROOTBOUND SANCTUARY (`room_02`).
 *
 * Features:
 * - Seamless multi-layer parallax cavern backdrop (zero right-edge steps or exposed seams)
 * - Colossal Central Tree with embedded Echo veins, lanterns, and ceiling integration
 * - Hand-painted Echo Nest shrine & hushed empty Upper Shrine alcove ready for future character arrival
 * - Ancient Root Courtyard (replacing the old training ground) with reflection basin, roots, runes & statues
 * - Integrated rock-and-root waterfalls with animated water cascades, pool ripples, and cool mist
 * - Custom Rootbound Curios dwelling exterior grown into living roots on the eastern upper terrace
 */
export class ShelterArtLayer {
  private readonly ownedObjects: Phaser.GameObjects.GameObject[] = [];
  private readonly ownedTweens: Phaser.Tweens.Tween[] = [];
  private readonly driftingFx: DriftingFx[] = [];
  private readonly pulsingGlows: PulsingGlow[] = [];
  private readonly swayingSprites: SwayingSprite[] = [];
  private readonly waterfalls: WaterfallStreamAnim[] = [];
  private readonly poolSurfaces: PoolSurfaceAnim[] = [];
  private readonly mistRibbons: MistRibbon[] = [];
  private readonly shrineEchoVeins: Phaser.GameObjects.Graphics[] = [];

  private assetsReady = false;
  private readonly trackedBackdropRoles: Array<{
    role: string;
    obj: Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle | Phaser.GameObjects.TileSprite;
  }> = [];

  private readonly lanternRigs: Array<{
    container: Phaser.GameObjects.Container;
    glow: Phaser.GameObjects.Image;
    phaseOffset: number;
  }> = [];
  private echoNestCrystalGlow: Phaser.GameObjects.Image | null = null;
  private echoNestCrystalSprite: Phaser.GameObjects.Image | null = null;
  private sanctuaryBrazierGlow: Phaser.GameObjects.Image | null = null;
  private corruptedKipContainer: Phaser.GameObjects.Container | null = null;
  private corruptedKipSprite: Phaser.GameObjects.Image | null = null;
  private corruptedKipShadow: Phaser.GameObjects.Graphics | null = null;
  private corruptedKipTailAura: Phaser.GameObjects.Image | null = null;
  private corruptedKipEyes: Phaser.GameObjects.Graphics | null = null;
  private corruptedKipCloakFlank: Phaser.GameObjects.Graphics | null = null;
  private corruptedKipX = 1235;
  private corruptedKipY = 535;
  private corruptedKipFacing = -1; // -1 = faces left (resting 3/4 view), +1 = faces right
  private corruptedKipVisualFacing = -1;
  private corruptedKipDialogueMs = 0;
  private corruptedKipShiftTimer = 3.2;
  private corruptedKipShiftPulse = 0;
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
    this.swayingSprites.length = 0;
    this.waterfalls.length = 0;
    this.poolSurfaces.length = 0;
    this.mistRibbons.length = 0;
    this.shrineEchoVeins.length = 0;
    this.lanternRigs.length = 0;
    this.echoNestCrystalGlow = null;
    this.echoNestCrystalSprite = null;
    this.sanctuaryBrazierGlow = null;
    this.corruptedKipContainer = null;
    this.corruptedKipSprite = null;
    this.corruptedKipShadow = null;
    this.corruptedKipTailAura = null;
    this.corruptedKipEyes = null;
    this.corruptedKipCloakFlank = null;
    this.corruptedKipFacing = -1;
    this.corruptedKipVisualFacing = -1;
    this.corruptedKipDialogueMs = 0;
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
    const echoNestPos = options?.checkpointPos ?? { x: 1190, y: 805 };

    const assetsReady = prepareShelterTextures(this.scene);
    this.assetsReady = assetsReady;
    if (!assetsReady) {
      this.buildMinimalFallback(worldWidth, worldHeight, blocks, allClimbs);
      return;
    }

    this.ensureDerivedTextures();
    this.ensureSoftRadialGlowTexture();
    this.createParallaxBackdrop(worldWidth, worldHeight);
    this.createSanctuaryLightShafts(npcPos, echoNestPos);
    this.createCentralTreeAndRoots(worldWidth, allClimbs, echoNestPos, npcPos);
    this.createSanctuaryLandmarks(allWaters, echoNestPos, npcPos);
    this.createPlatformAndTerrainArtwork(worldWidth, worldHeight, blocks, allWaters);
    this.createIntegratedWaterfallsAndPools(allWaters);
    this.createAncientRootCourtyard(echoNestPos);
    this.createShelterDecorations(worldWidth, allWaters, echoNestPos, npcPos);
    this.createHangingSanctuaryLanterns(npcPos, echoNestPos);
    this.createAmbientShelterEffects(worldWidth, allWaters, echoNestPos, npcPos);
    this.createForegroundEdgeFraming(worldWidth, worldHeight);
    this.bakeStaticGraphicsToRenderTextures(worldWidth, worldHeight);
  }

  /**
   * Bakes static Phaser.Graphics objects into GPU RenderTextures once at room build time
   * so WebGL never re-runs earcut polygon triangulation (`batchFillPath`) every frame.
   */
  private bakeStaticGraphicsToRenderTextures(worldWidth: number, worldHeight: number): void {
    const veinSet = new Set<Phaser.GameObjects.Graphics>(this.shrineEchoVeins);
    const buckets = new Map<number, Phaser.GameObjects.Graphics[]>();
    const remaining: Phaser.GameObjects.GameObject[] = [];

    for (const obj of this.ownedObjects) {
      if (obj instanceof Phaser.GameObjects.Graphics && !veinSet.has(obj)) {
        const d = Math.round(obj.depth * 100) / 100;
        let list = buckets.get(d);
        if (!list) {
          list = [];
          buckets.set(d, list);
        }
        list.push(obj);
      } else {
        remaining.push(obj);
      }
    }

    if (buckets.size === 0) return;

    this.ownedObjects.length = 0;
    this.ownedObjects.push(...remaining);

    for (const [depth, gfxList] of buckets.entries()) {
      const rt = this.scene.add
        .renderTexture(0, 0, worldWidth, worldHeight)
        .setOrigin(0, 0)
        .setDepth(depth);
      for (const gfx of gfxList) {
        rt.draw(gfx);
        gfx.destroy();
      }
      this.ownedObjects.push(rt);
    }
  }

  /** Plays an attentive turn, cloak acknowledge incline, and crimson Echo shimmer during interaction. */
  playCaretakerReaction(listenerX?: number): void {
    if (typeof listenerX === "number") {
      this.corruptedKipFacing = listenerX >= this.corruptedKipX + 4 ? 1 : -1;
    }
    this.corruptedKipDialogueMs = 3600;
    this.corruptedKipShiftPulse = 1;

    if (this.sanctuaryBrazierGlow) {
      this.trackTween(
        this.scene.tweens.add({
          targets: this.sanctuaryBrazierGlow,
          scale: this.sanctuaryBrazierGlow.scaleX * 1.48,
          alpha: 0.44,
          duration: 300,
          yoyo: true,
          ease: "Sine.easeOut",
        })
      );
    }
    if (this.corruptedKipTailAura) {
      this.trackTween(
        this.scene.tweens.add({
          targets: this.corruptedKipTailAura,
          scale: 0.96,
          alpha: 0.62,
          duration: 320,
          yoyo: true,
          ease: "Sine.easeOut",
        })
      );
    }
    if (this.corruptedKipContainer) {
      const originY = this.corruptedKipY;
      this.trackTween(
        this.scene.tweens.add({
          targets: this.corruptedKipContainer,
          y: originY - 3,
          duration: 210,
          yoyo: true,
          ease: "Sine.easeInOut",
        })
      );
    }
  }

  /** Pulses the Echo Nest crystal and root aura cleanly when resting or healing. */
  playEchoNestPulse(): void {
    if (this.echoNestCrystalGlow) {
      this.trackTween(
        this.scene.tweens.add({
          targets: this.echoNestCrystalGlow,
          scale: this.echoNestCrystalGlow.scaleX * 1.45,
          alpha: 0.5,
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

  update(
    deltaMs: number,
    localFocus?: { x: number; y: number } | null,
    partnerFocus?: { x: number; y: number } | null
  ): void {
    const dt = Math.min(deltaMs, 50) / 1000;
    this.animPhase += dt * 1.65;

    const cam = this.scene.cameras.main;
    const viewL = cam.scrollX - 280;
    const viewR = cam.scrollX + cam.width + 280;

    for (const wf of this.waterfalls) {
      const refX = wf.mainStream?.x ?? wf.backVeil?.x ?? 0;
      if (refX < viewL || refX > viewR) continue;
      if (wf.backVeil) wf.backVeil.tilePositionY -= 68 * dt;
      if (wf.mainStream) wf.mainStream.tilePositionY -= 165 * dt;
      if (wf.tendrilL) wf.tendrilL.tilePositionY -= 132 * dt;
      if (wf.tendrilR) wf.tendrilR.tilePositionY -= 146 * dt;
      if (wf.foamStream) wf.foamStream.tilePositionY -= 195 * dt;
    }

    for (const pool of this.poolSurfaces) {
      if (pool.x + pool.width < viewL || pool.x > viewR) continue;
      pool.sprite.tilePositionX -= 22 * dt;
    }

    for (const m of this.mistRibbons) {
      m.sprite.x = m.minX + ((m.sprite.x - m.minX + m.speed * dt + m.span) % m.span);
      if (m.sprite.x < viewL || m.sprite.x > viewR) continue;
      m.sprite.setAlpha(m.baseAlpha * (0.8 + 0.2 * Math.sin(this.animPhase * 0.7 + m.phase)));
    }

    for (let i = 0; i < this.shrineEchoVeins.length; i += 1) {
      this.shrineEchoVeins[i].setAlpha(0.32 + 0.14 * Math.sin(this.animPhase * 1.2 + i * 0.85));
    }

    this.updateLivingCorruptedKip(dt, localFocus, partnerFocus);

    for (const sw of this.swayingSprites) {
      if (sw.sprite.x < viewL || sw.sprite.x > viewR) continue;
      sw.sprite.setAngle(
        sw.baseAngle + Math.sin(this.animPhase * sw.speed + sw.phase) * sw.ampDeg
      );
    }

    for (const l of this.lanternRigs) {
      if (l.container.x < viewL || l.container.x > viewR) continue;
      l.container.setAngle(Math.sin(this.animPhase * 0.72 + l.phaseOffset) * 2.1);
      l.glow.setAlpha(0.14 + 0.04 * Math.sin(this.animPhase * 2.2 + l.phaseOffset));
      l.glow.setScale(0.95 + 0.05 * Math.sin(this.animPhase * 1.8 + l.phaseOffset));
    }

    for (const p of this.pulsingGlows) {
      p.phase += dt * p.speed;
      if (p.sprite.x < viewL || p.sprite.x > viewR) continue;
      const s = 0.5 + 0.5 * Math.sin(p.phase);
      p.sprite.setAlpha(p.baseAlpha + p.ampAlpha * s);
      p.sprite.setScale(p.baseScale + p.ampScale * s);
    }

    for (const d of this.driftingFx) {
      d.phase += dt * d.speed;
      d.baseX += d.vx * dt;
      d.sprite.y += d.vy * dt;
      if (d.vy < 0 && d.sprite.y < d.minY) {
        d.sprite.y = d.resetY;
      } else if (d.vy > 0 && d.sprite.y > d.minY) {
        d.sprite.y = d.resetY;
      }
      if (d.baseX < viewL || d.baseX > viewR) continue;
      d.sprite.x = d.baseX + (d.bobX ?? 0) * Math.sin(d.phase * 0.75);
      d.sprite.setAlpha(d.baseAlpha + d.ampAlpha * (0.5 + 0.5 * Math.sin(d.phase)));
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

  private placeBottomLandmark(
    textureKey: string,
    frame: string | undefined,
    x: number,
    bottomY: number,
    displayWidth: number,
    displayHeight: number,
    depth: number,
    alpha = 1,
    flipX = false,
    tint = 0xffffff
  ): Phaser.GameObjects.Image {
    return this.trackObj(
      this.scene.add
        .image(x, bottomY, textureKey, frame)
        .setOrigin(0.5, 1)
        .setDisplaySize(displayWidth, displayHeight)
        .setTint(tint)
        .setFlipX(flipX)
        .setAlpha(alpha)
        .setDepth(depth)
    );
  }

  /**
   * Builds seamless mirror-crossfaded parallax textures, feathered ceiling foliage,
   * luminance-scrubbed structural roots, and vertical cascade streams so zero sprite box seams appear.
   */
  private ensureDerivedTextures(): void {
    if (typeof document === "undefined") {
      return;
    }

    const buildMirrorSeamlessBackdrop = (
      outKey: string,
      srcKey: string,
      srcCropW: number,
      srcCropH: number,
      targetH: number,
      featherArch = false
    ) => {
      if (this.scene.textures.exists(outKey) || !this.scene.textures.exists(srcKey)) {
        return;
      }
      const tex = this.scene.textures.get(srcKey);
      const src = tex.getSourceImage() as HTMLImageElement | HTMLCanvasElement | undefined;
      if (!src) return;

      const panelW = 1920;
      const overlap = 260;
      const spanW = panelW * 2 - overlap * 2;
      const canvas = document.createElement("canvas");
      canvas.width = spanW;
      canvas.height = targetH;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.drawImage(src, 0, 0, srcCropW, srcCropH, 0, 0, panelW, targetH);

      const mirror = document.createElement("canvas");
      mirror.width = panelW;
      mirror.height = targetH;
      const mctx = mirror.getContext("2d");
      if (mctx) {
        mctx.translate(panelW, 0);
        mctx.scale(-1, 1);
        mctx.drawImage(src, 0, 0, srcCropW, srcCropH, 0, 0, panelW, targetH);
        mctx.setTransform(1, 0, 0, 1, 0, 0);
        mctx.globalCompositeOperation = "destination-in";
        const mask = mctx.createLinearGradient(0, 0, panelW, 0);
        mask.addColorStop(0, "rgba(0,0,0,0)");
        mask.addColorStop(overlap / panelW, "rgba(0,0,0,1)");
        mask.addColorStop(1 - overlap / panelW, "rgba(0,0,0,1)");
        mask.addColorStop(1, "rgba(0,0,0,0)");
        mctx.fillStyle = mask;
        mctx.fillRect(0, 0, panelW, targetH);
        ctx.drawImage(mirror, panelW - overlap * 2, 0);
      }

      if (featherArch) {
        ctx.globalCompositeOperation = "destination-out";
        for (const cx of [spanW * 0.25, spanW * 0.75]) {
          const arch = ctx.createRadialGradient(cx, targetH * 0.45, 110, cx, targetH * 0.45, 520);
          arch.addColorStop(0, "rgba(0,0,0,0.88)");
          arch.addColorStop(0.58, "rgba(0,0,0,0.48)");
          arch.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = arch;
          ctx.fillRect(cx - 520, 0, 1040, targetH * 0.92);
        }
        const botFade = ctx.createLinearGradient(0, targetH * 0.78, 0, targetH);
        botFade.addColorStop(0, "rgba(0,0,0,0)");
        botFade.addColorStop(1, "rgba(0,0,0,0.92)");
        ctx.fillStyle = botFade;
        ctx.fillRect(0, targetH * 0.78, spanW, targetH * 0.22);
      }

      this.scene.textures.addCanvas(outKey, canvas);
    };

    buildMirrorSeamlessBackdrop(SH_BG_FAR_SEAMLESS_KEY, SHELTER_ASSET_KEYS.BG_FAR, 2890, 1185, 920, false);
    buildMirrorSeamlessBackdrop(SH_BG_MID_SEAMLESS_KEY, SHELTER_ASSET_KEYS.BG_MID, 2890, 1185, 900, true);

    if (
      !this.scene.textures.exists(SH_CANOPY_FEATHERED_KEY) &&
      this.scene.textures.exists(AWAKENING_ASSET_KEYS.TEMPLE_PACK)
    ) {
      const tpTex = this.scene.textures.get(AWAKENING_ASSET_KEYS.TEMPLE_PACK);
      const tpSrc = tpTex.getSourceImage() as HTMLImageElement | HTMLCanvasElement | undefined;
      if (tpSrc) {
        const cw = 620;
        const ch = 440;
        const c = document.createElement("canvas");
        c.width = cw;
        c.height = ch;
        const ctx = c.getContext("2d");
        if (ctx) {
          ctx.drawImage(tpSrc, 0, 0, cw, ch, 0, 0, cw, ch);
          ctx.globalCompositeOperation = "destination-in";
          const hg = ctx.createLinearGradient(0, 0, cw, 0);
          hg.addColorStop(0, "rgba(0,0,0,0)");
          hg.addColorStop(0.18, "rgba(0,0,0,0.95)");
          hg.addColorStop(0.82, "rgba(0,0,0,0.95)");
          hg.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = hg;
          ctx.fillRect(0, 0, cw, ch);
          this.scene.textures.addCanvas(SH_CANOPY_FEATHERED_KEY, c);
        }
      }
    }

    if (this.scene.textures.exists(SHELTER_ASSET_KEYS.CLIMB_ROOTS)) {
      const crTex = this.scene.textures.get(SHELTER_ASSET_KEYS.CLIMB_ROOTS);
      const crSrc = crTex.getSourceImage() as HTMLImageElement | HTMLCanvasElement | undefined;
      const buildCleanClimb = (
        outKey: string,
        frameName: string,
        padL: number,
        padR: number,
        padT: number,
        padB: number,
        lumCut = 26
      ) => {
        if (!crSrc || this.scene.textures.exists(outKey)) return;
        const spec = this.frameLookup.get(`${SHELTER_ASSET_KEYS.CLIMB_ROOTS}:${frameName}`);
        if (!spec) return;
        const c = document.createElement("canvas");
        c.width = spec.w;
        c.height = spec.h;
        const ctx = c.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(crSrc, spec.x, spec.y, spec.w, spec.h, 0, 0, spec.w, spec.h);
        const imgData = ctx.getImageData(0, 0, spec.w, spec.h);
        const d = imgData.data;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] === 0) continue;
          const lum = Math.max(d[i], d[i + 1], d[i + 2]);
          if (lum < lumCut) {
            d[i + 3] = 0;
          } else if (lum < lumCut + 18 && d[i + 3] < 248) {
            d[i + 3] = Math.round(d[i + 3] * ((lum - lumCut) / 18));
          }
        }
        ctx.putImageData(imgData, 0, 0);

        ctx.globalCompositeOperation = "destination-in";
        const hg = ctx.createLinearGradient(0, 0, spec.w, 0);
        hg.addColorStop(0, "rgba(0,0,0,0)");
        hg.addColorStop(padL, "rgba(0,0,0,1)");
        hg.addColorStop(1 - padR, "rgba(0,0,0,1)");
        hg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = hg;
        ctx.fillRect(0, 0, spec.w, spec.h);

        const vg = ctx.createLinearGradient(0, 0, 0, spec.h);
        vg.addColorStop(0, "rgba(0,0,0,0)");
        vg.addColorStop(padT, "rgba(0,0,0,1)");
        vg.addColorStop(1 - padB, "rgba(0,0,0,1)");
        vg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = vg;
        ctx.fillRect(0, 0, spec.w, spec.h);
        this.scene.textures.addCanvas(outKey, c);
      };

      buildCleanClimb(SH_CLIMB_ARCH_CLEAN_KEY, "climb_arch_root", 0.2, 0.14, 0.14, 0.08, 28);
      buildCleanClimb(SH_CLIMB_TRUNK_CLEAN_KEY, "climb_trunk_thick", 0.16, 0.16, 0.12, 0.14, 28);
      buildCleanClimb(SH_CLIMB_FORK_CLEAN_KEY, "climb_fork_trunk", 0.16, 0.16, 0.12, 0.06, 26);
      buildCleanClimb(SH_CLIMB_BRANCH_CLEAN_KEY, "climb_branch_horiz", 0.16, 0.16, 0.06, 0.06, 24);
    }

    if (!this.scene.textures.exists(SH_WATER_BACK_KEY)) {
      const makeStream = (
        key: string,
        w: number,
        h: number,
        bands: Array<[number, number, string]>
      ) => {
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        const ctx = c.getContext("2d");
        if (!ctx) return;
        for (const [bx, bw, col] of bands) {
          const g = ctx.createLinearGradient(bx - bw, 0, bx + bw, 0);
          g.addColorStop(0, "rgba(180, 245, 245, 0)");
          g.addColorStop(0.5, col);
          g.addColorStop(1, "rgba(180, 245, 245, 0)");
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, w, h);
        }
        for (let y = 0; y < h; y += 32) {
          const sx = ((y * 7) % 14) - 7;
          ctx.fillStyle = "rgba(224, 252, 254, 0.16)";
          ctx.fillRect(w * 0.35 + sx, y, 3, 18);
          ctx.fillStyle = "rgba(165, 243, 252, 0.12)";
          ctx.fillRect(w * 0.62 - sx, y + 10, 2.5, 14);
        }
        this.scene.textures.addCanvas(key, c);
      };
      makeStream(SH_WATER_BACK_KEY, 96, 256, [
        [48, 44, "rgba(94, 195, 204, 0.34)"],
      ]);
      makeStream(SH_WATER_CORE_KEY, 96, 256, [
        [34, 22, "rgba(164, 238, 240, 0.48)"],
        [58, 24, "rgba(195, 248, 250, 0.56)"],
      ]);
      makeStream(SH_WATER_FOAM_KEY, 80, 256, [
        [40, 18, "rgba(235, 253, 255, 0.52)"],
      ]);
    }

    if (!this.scene.textures.exists(SH_WATER_MIST_KEY)) {
      const c = document.createElement("canvas");
      c.width = 420;
      c.height = 88;
      const ctx = c.getContext("2d");
      if (ctx) {
        const puffs: Array<[number, number, number, number, number]> = [
          [120, 50, 96, 30, 0.46],
          [215, 44, 118, 34, 0.58],
          [310, 52, 92, 28, 0.44],
        ];
        for (const [cx, cy, rx, ry, a] of puffs) {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.scale(1, ry / rx);
          const g = ctx.createRadialGradient(0, 0, rx * 0.12, 0, 0, rx);
          g.addColorStop(0, `rgba(176, 232, 230, ${a})`);
          g.addColorStop(0.55, `rgba(128, 204, 204, ${(a * 0.48).toFixed(2)})`);
          g.addColorStop(1, "rgba(128, 204, 204, 0)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(0, 0, rx, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.globalCompositeOperation = "destination-in";
        const hg = ctx.createLinearGradient(0, 0, 420, 0);
        hg.addColorStop(0, "rgba(0,0,0,0)");
        hg.addColorStop(0.22, "rgba(0,0,0,1)");
        hg.addColorStop(0.78, "rgba(0,0,0,1)");
        hg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = hg;
        ctx.fillRect(0, 0, 420, 88);
        this.scene.textures.addCanvas(SH_WATER_MIST_KEY, c);
      }
    }

    if (!this.scene.textures.exists(SH_LIGHT_SHAFT_KEY)) {
      const c = document.createElement("canvas");
      c.width = 240;
      c.height = 640;
      const ctx = c.getContext("2d");
      if (ctx) {
        const vg = ctx.createLinearGradient(0, 0, 0, 640);
        vg.addColorStop(0, "rgba(255,255,255,0)");
        vg.addColorStop(0.14, "rgba(255,255,255,0.68)");
        vg.addColorStop(0.65, "rgba(255,255,255,0.28)");
        vg.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = vg;
        ctx.fillRect(0, 0, 240, 640);
        ctx.globalCompositeOperation = "destination-in";
        const hg = ctx.createLinearGradient(0, 0, 240, 0);
        hg.addColorStop(0, "rgba(0,0,0,0)");
        hg.addColorStop(0.5, "rgba(0,0,0,1)");
        hg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = hg;
        ctx.fillRect(0, 0, 240, 640);
        this.scene.textures.addCanvas(SH_LIGHT_SHAFT_KEY, c);
      }
    }
  }

  private createParallaxBackdrop(worldWidth: number, worldHeight: number): void {
    const abyss = this.trackObj(
      this.scene.add
        .rectangle(worldWidth / 2, worldHeight / 2, worldWidth, worldHeight, 0x050c0f, 1)
        .setDepth(-30)
    );
    this.trackedBackdropRoles.push({ role: "abyss_rect", obj: abyss });

    // Seamless full-breadth distant sanctuary forest & viaducts (zero far-right cutout seam)
    const farKey = this.scene.textures.exists(SH_BG_FAR_SEAMLESS_KEY)
      ? SH_BG_FAR_SEAMLESS_KEY
      : SHELTER_ASSET_KEYS.BG_FAR;
    const farTile = this.trackObj(
      this.scene.add
        .tileSprite(0, 12, worldWidth, 940, farKey)
        .setOrigin(0, 0)
        .setTileScale(0.95, 0.95)
        .setScrollFactor(0.18, 0.24)
        .setAlpha(0.98)
        .setDepth(-24)
    );
    this.trackedBackdropRoles.push({ role: "bg_far_seamless", obj: farTile });

    // Seamless middle-distance ruined arches & giant tree roots across full breadth
    const midKey = this.scene.textures.exists(SH_BG_MID_SEAMLESS_KEY)
      ? SH_BG_MID_SEAMLESS_KEY
      : SHELTER_ASSET_KEYS.BG_MID;
    const midTile = this.trackObj(
      this.scene.add
        .tileSprite(0, 74, worldWidth, 900, midKey)
        .setOrigin(0, 0)
        .setTileScale(0.98, 0.98)
        .setScrollFactor(0.38, 0.48)
        .setAlpha(0.9)
        .setDepth(-18)
    );
    this.trackedBackdropRoles.push({ role: "bg_mid_seamless", obj: midTile });

    // Vaulted central Sanctuary hearth hall framing the Shrine & Echo Nest
    const safeKey = this.scene.textures.exists(SHELTER_ASSET_KEYS.SAFE_ROOM_SOFT)
      ? SHELTER_ASSET_KEYS.SAFE_ROOM_SOFT
      : SHELTER_ASSET_KEYS.SAFE_ROOM;
    const safeRoom = this.trackObj(
      this.scene.add
        .image(1235, 498, safeKey)
        .setOrigin(0.5, 0.5)
        .setDisplaySize(1840, 810)
        .setScrollFactor(0.84, 0.92)
        .setAlpha(0.96)
        .setDepth(-12)
    );
    if (safeKey === SHELTER_ASSET_KEYS.SAFE_ROOM) {
      safeRoom.setCrop(180, 0, 2660, 1185);
    }
    this.trackedBackdropRoles.push({ role: "safe_room", obj: safeRoom });

    // Deep lower atmospheric blue-teal fog fading toward cavern floor
    const mistGfx = this.trackObj(this.scene.add.graphics().setDepth(-8));
    mistGfx.fillGradientStyle(0x0b2d34, 0x0b2d34, 0x040d11, 0x040d11, 0, 0, 0.52, 0.52);
    mistGfx.fillRect(0, worldHeight - 480, worldWidth, 480);
  }

  private createSanctuaryLightShafts(
    npcPos: { x: number; y: number },
    echoNestPos: { x: number; y: number }
  ): void {
    if (!this.scene.textures.exists(SH_LIGHT_SHAFT_KEY)) return;

    const shafts = [
      { x: 350, y: 20, w: 190, h: 740, angle: -12, alpha: 0.16, tint: 0x99f6e4 },
      { x: npcPos.x - 20, y: 18, w: 250, h: 790, angle: -6, alpha: 0.18, tint: 0xfef3c7 },
      { x: echoNestPos.x + 25, y: 22, w: 220, h: 800, angle: 7, alpha: 0.15, tint: 0x99f6e4 },
      { x: 1960, y: 16, w: 230, h: 750, angle: -11, alpha: 0.18, tint: 0xa5f3fc },
      { x: 2525, y: 18, w: 210, h: 740, angle: -8, alpha: 0.15, tint: 0x99f6e4 },
      { x: 3060, y: 16, w: 200, h: 730, angle: -13, alpha: 0.16, tint: 0xfde68a },
    ];
    for (const s of shafts) {
      const ray = this.trackObj(
        this.scene.add
          .image(s.x, s.y, SH_LIGHT_SHAFT_KEY)
          .setOrigin(0.5, 0)
          .setDisplaySize(s.w, s.h)
          .setAngle(s.angle)
          .setTint(s.tint)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(s.alpha)
          .setDepth(-4)
      );
      this.pulsingGlows.push({
        sprite: ray,
        baseAlpha: s.alpha * 0.78,
        ampAlpha: s.alpha * 0.25,
        baseScale: ray.scaleX,
        ampScale: ray.scaleX * 0.03,
        phase: s.x * 0.008,
        speed: 0.75,
      });
    }
  }

  /**
   * Builds the colossal Central Sanctuary Tree rising continuously from deep floor roots
   * through both Sanctuary Shrine tiers into the cavern ceiling, extending structural roots
   * across the West Waterfall bank and the Eastern Root Courtyard with embedded glowing Echo veins.
   */
  private createCentralTreeAndRoots(
    worldWidth: number,
    climbZones: Array<{ x: number; y: number; width: number; height: number }>,
    echoNestPos: { x: number; y: number },
    npcPos: { x: number; y: number }
  ): void {
    const archKey = this.scene.textures.exists(SH_CLIMB_ARCH_CLEAN_KEY)
      ? SH_CLIMB_ARCH_CLEAN_KEY
      : SHELTER_ASSET_KEYS.CLIMB_ROOTS;
    const archFrame = archKey === SH_CLIMB_ARCH_CLEAN_KEY ? undefined : "climb_arch_root";

    const trunkKey = this.scene.textures.exists(SH_CLIMB_TRUNK_CLEAN_KEY)
      ? SH_CLIMB_TRUNK_CLEAN_KEY
      : SHELTER_ASSET_KEYS.CLIMB_ROOTS;
    const trunkFrame = trunkKey === SH_CLIMB_TRUNK_CLEAN_KEY ? undefined : "climb_trunk_thick";

    const forkKey = this.scene.textures.exists(SH_CLIMB_FORK_CLEAN_KEY)
      ? SH_CLIMB_FORK_CLEAN_KEY
      : SHELTER_ASSET_KEYS.CLIMB_ROOTS;
    const forkFrame = forkKey === SH_CLIMB_FORK_CLEAN_KEY ? undefined : "climb_fork_trunk";

    const branchKey = this.scene.textures.exists(SH_CLIMB_BRANCH_CLEAN_KEY)
      ? SH_CLIMB_BRANCH_CLEAN_KEY
      : SHELTER_ASSET_KEYS.CLIMB_ROOTS;
    const branchFrame = branchKey === SH_CLIMB_BRANCH_CLEAN_KEY ? undefined : "climb_branch_horiz";

    // 1. Massive twin Central Tree heartwood columns rising continuously into ceiling canopy
    for (const core of [
      { key: trunkKey, frame: trunkFrame, x: 965, bottomY: 816, w: 235, h: 830, flip: false, depth: 0.72, tint: 0xd0d8cf },
      { key: trunkKey, frame: trunkFrame, x: 1515, bottomY: 816, w: 235, h: 830, flip: true, depth: 0.72, tint: 0xd0d8cf },
      { key: archKey, frame: archFrame, x: 890, bottomY: 820, w: 360, h: 640, flip: true, depth: 0.78, tint: 0xc2d0c4 },
      { key: archKey, frame: archFrame, x: 1595, bottomY: 820, w: 370, h: 640, flip: false, depth: 0.78, tint: 0xc2d0c4 },
      // Far upper canopy root crown arch spanning smoothly above the shrine alcove
      { key: branchKey, frame: branchFrame, x: 1030, bottomY: 270, w: 460, h: 195, flip: false, depth: 0.82, tint: 0xc4cec5 },
      { key: branchKey, frame: branchFrame, x: 1440, bottomY: 270, w: 460, h: 195, flip: true, depth: 0.82, tint: 0xc4cec5 },
      // Grounded eastern & western root flares tucking smoothly behind cliff & platform masonry
      { key: forkKey, frame: forkFrame, x: 1680, bottomY: 762, w: 195, h: 245, flip: false, depth: 0.94, tint: 0xbccac0 },
      { key: forkKey, frame: forkFrame, x: 830, bottomY: 810, w: 185, h: 245, flip: true, depth: 0.94, tint: 0xbccac0 },
      // Complete Western Sanctuary Tree rising cleanly behind Awakening ledge (y=560) into upper-left canopy
      { key: trunkKey, frame: trunkFrame, x: 274, bottomY: 786, w: 146, h: 770, flip: false, depth: 0.7, tint: 0xc2d0c4 },
      { key: archKey, frame: archFrame, x: 355, bottomY: 620, w: 360, h: 615, flip: true, depth: 0.72, tint: 0xb8c8bc },
      { key: branchKey, frame: branchFrame, x: 460, bottomY: 235, w: 470, h: 190, flip: false, depth: 0.76, tint: 0xb6c7bb },
      { key: branchKey, frame: branchFrame, x: 760, bottomY: 215, w: 440, h: 185, flip: true, depth: 0.76, tint: 0xbacbbd },
    ]) {
      this.placeBottomLandmark(
        core.key,
        core.frame,
        core.x,
        core.bottomY,
        core.w,
        core.h,
        core.depth,
        0.92,
        core.flip,
        core.tint
      );
    }

    // 2. Grounded structural root & masonry piers supporting elevated walkways and Shop Terrace
    const supports = [
      // Grounded root flare at Western Tree base (tucked cleanly under y=560 platform behind full trunk)
      { key: forkKey, frame: forkFrame, x: 274, bottomY: 786, w: 150, h: 222, flip: false, depth: 0.86 },
      { key: SHELTER_ASSET_KEYS.CLIMB_ROOTS, frame: "climb_stone_roots", x: 965, bottomY: 810, w: 112, h: 280, flip: false, depth: 1.24 },
      { key: SHELTER_ASSET_KEYS.CLIMB_ROOTS, frame: "climb_stone_roots", x: 1515, bottomY: 810, w: 112, h: 280, flip: true, depth: 1.24 },
      // Tucked beneath y=520 Resonance Terrace stone slab so top never pokes out cut
      { key: forkKey, frame: forkFrame, x: 2315, bottomY: 762, w: 146, h: 234, flip: true, depth: 1.02 },
      { key: SHELTER_ASSET_KEYS.CLIMB_ROOTS, frame: "climb_stone_roots", x: 2796, bottomY: 764, w: 94, h: 245, flip: false, depth: 1.18 },
      // Complete Eastern Sanctuary Tree sitting strictly BEHIND exit portal (depth 0.84 < portal 2.65)
      { key: trunkKey, frame: trunkFrame, x: 3226, bottomY: 766, w: 114, h: 745, flip: true, depth: 0.84 },
    ];
    for (const s of supports) {
      this.placeBottomLandmark(s.key, s.frame, s.x, s.bottomY, s.w, s.h, s.depth, 0.9, s.flip, 0xcad6cb);
    }

    // Additional weathered fluted stone columns bracing the Shop Terrace & courtyard ledges
    if (this.scene.textures.exists(AWAKENING_ASSET_KEYS.TEMPLE_PACK)) {
      const pillars = [
        { x: 416, bottomY: 784, w: 66, h: 98, depth: 1.16 }, // 360, 690 shelf support
        { x: 1795, bottomY: 760, w: 72, h: 114, depth: 1.16 }, // 1755, 650 shelf support
        { x: 2890, bottomY: 526, w: 76, h: 164, depth: 1.12 }, // braces Shop Terrace (2745..3210) -> y=520
        { x: 3062, bottomY: 636, w: 74, h: 118, depth: 1.08 }, // braces post-puzzle vault ledge (3025, 524) -> (2905, 632)
        { x: 3145, bottomY: 764, w: 86, h: 400, depth: 1.04 }, // right pier under Shop Terrace -> y=760
        { x: 2995, bottomY: 764, w: 78, h: 136, depth: 1.12 }, // braces 2905, 632 descent ledge -> y=760
      ];
      for (const p of pillars) {
        this.placeBottomLandmark(
          AWAKENING_ASSET_KEYS.TEMPLE_PACK,
          "awk_fluted_pillar",
          p.x,
          p.bottomY,
          p.w,
          p.h,
          p.depth,
          0.94,
          false,
          0xb4c8bd
        );
      }
    }

    // 3. Restrained bioluminescent cyan Echo veins tracing the Central Tree & root arteries
    const veinGfx = this.trackObj(this.scene.add.graphics().setDepth(1.36));
    this.shrineEchoVeins.push(veinGfx);
    const traceVein = (pts: Array<[number, number]>, coreW = 1.6) => {
      veinGfx.lineStyle(coreW * 3.2, 0x0d9488, 0.24);
      veinGfx.beginPath();
      veinGfx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i += 1) veinGfx.lineTo(pts[i][0], pts[i][1]);
      veinGfx.strokePath();

      veinGfx.lineStyle(coreW, 0x67e8f9, 0.65);
      veinGfx.beginPath();
      veinGfx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i += 1) veinGfx.lineTo(pts[i][0], pts[i][1]);
      veinGfx.strokePath();
    };
    traceVein([[952, 165], [964, 345], [948, 540], [978, 700], [1085, 795]], 1.8);
    traceVein([[1528, 175], [1512, 360], [1535, 550], [1485, 715], [1310, 798]], 1.8);
    traceVein([[1615, 650], [1710, 735], [1865, 756], [1985, 756]], 1.4);
    traceVein([[npcPos.x - 120, npcPos.y - 2], [npcPos.x, npcPos.y - 2], [npcPos.x + 120, npcPos.y - 2]], 1.3);

    // Subtle echoing floor ring around the Echo Nest shrine flagstones
    const nestVeins = this.trackObj(this.scene.add.graphics().setDepth(2.92));
    this.shrineEchoVeins.push(nestVeins);
    nestVeins.lineStyle(1.8, 0x5eead4, 0.45);
    nestVeins.strokeEllipse(echoNestPos.x, echoNestPos.y + 4, 240, 22);

    // 4. Extended natural Sanctuary vines anchored all the way from ceiling canopy through climb zones
    this.createExtendedCeilingAndClimbVines(climbZones);

    // Remove unused width warning cleanly while keeping horizontal framing ready
    void worldWidth;
  }

  /**
   * Builds non-stretched climbable vine strands plus organic ceiling-anchored runner vines,
   * curved olive/moss tendrils, and subtle foliage tufts so every climb vine visually originates
   * from the overhead cavern canopy rather than floating mid-air.
   */
  private createExtendedCeilingAndClimbVines(
    climbZones: Array<{ x: number; y: number; width: number; height: number }>
  ): void {
    const drawCurvedVineStrand = (
      startX: number,
      startY: number,
      endY: number,
      amp: number,
      depth: number,
      alpha: number,
      thickness: number
    ) => {
      const g = this.trackObj(this.scene.add.graphics().setDepth(depth).setAlpha(alpha));
      const span = Math.max(40, endY - startY);
      const steps = Math.max(8, Math.round(span / 26));

      // Rooted dark mossy bark strand
      g.lineStyle(thickness + 1.5, 0x1d2b19, 0.9);
      g.beginPath();
      for (let s = 0; s <= steps; s += 1) {
        const frac = s / steps;
        const px = startX + Math.sin(frac * Math.PI * 2.4 + startX * 0.02) * amp;
        const py = startY + frac * span;
        if (s === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.strokePath();

      // Inner mossy olive highlight + small organic leaf sprigs & side tendrils
      g.lineStyle(Math.max(1.4, thickness * 0.55), 0x4b6b38, 0.85);
      g.beginPath();
      for (let s = 0; s <= steps; s += 1) {
        const frac = s / steps;
        const px = startX - 0.8 + Math.sin(frac * Math.PI * 2.4 + startX * 0.02) * amp;
        const py = startY + frac * span;
        if (s === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.strokePath();

      for (let s = 1; s < steps; s += 2) {
        const frac = s / steps;
        const px = startX + Math.sin(frac * Math.PI * 2.4 + startX * 0.02) * amp;
        const py = startY + frac * span;
        const dir = s % 4 === 1 ? 1 : -1;
        g.fillStyle(s % 3 === 0 ? 0x5c7f43 : 0x3b592c, 0.88);
        g.fillEllipse(px + dir * 7, py + 2, 10, 4.5);
        g.fillEllipse(px + dir * 11, py + 6, 7, 3.5);
        if (s % 4 === 1) {
          g.lineStyle(1.4, 0x2e4523, 0.82);
          g.beginPath();
          g.moveTo(px, py);
          g.lineTo(px + dir * 13, py + 15);
          g.lineTo(px + dir * 9, py + 28);
          g.strokePath();
        }
      }
    };

    // Place climbable vine core inside each climb zone + extend upper anchor vine straight to canopy ceiling
    for (let i = 0; i < climbZones.length; i += 1) {
      const cz = climbZones[i];
      const vineCx = cz.x + cz.width / 2;
      const vineTop = cz.y + 4;
      const vineBottom = vineTop + Math.max(80, cz.height);
      const canopyAttachY = 26 + (i % 3) * 10;

      // Soft dark forest shadow behind full ceiling-to-ground vine so it reads distinctly as climbable
      const haloGfx = this.trackObj(this.scene.add.graphics().setDepth(2.71));
      haloGfx.lineStyle(22, 0x050d09, 0.44);
      haloGfx.lineBetween(vineCx, canopyAttachY, vineCx, vineBottom);

      // Continuous overhead canopy anchor segments from cavern ceiling roots down to climbable top
      if (vineTop > 68) {
        let uy = canopyAttachY;
        let uIdx = 0;
        while (uy < vineTop + 14) {
          const uH = Math.min(148, vineTop + 18 - uy);
          const uShift = Math.sin(uIdx * 1.45 + i * 0.9) * 4.5;
          this.trackObj(
            this.scene.add
              .image(vineCx + uShift, uy, SHELTER_ASSET_KEYS.CLIMB_ROOTS, "climb_vine_twisted")
              .setOrigin(0.5, 0)
              .setDisplaySize(38, uH)
              .setFlipX((i + uIdx) % 2 === 1)
              .setTint(0x88ae74)
              .setAlpha(0.92)
              .setDepth(2.72)
          );
          this.trackObj(
            this.scene.add
              .image(vineCx - uShift * 0.5, uy, SHELTER_ASSET_KEYS.CLIMB_ROOTS, "climb_rope_vine")
              .setOrigin(0.5, 0)
              .setDisplaySize(22, uH)
              .setFlipX((i + uIdx) % 2 === 0)
              .setTint(0x9bc483)
              .setAlpha(0.9)
              .setDepth(2.75)
          );
          uy += 126;
          uIdx += 1;
        }
      }

      // Climbable vine core over playable span (segmented non-stretched bark & twisted moss stems)
      const segStep = 136;
      let cursorY = vineTop;
      let segIdx = 0;
      while (cursorY < vineBottom - 6) {
        const segH = Math.min(156, vineBottom - cursorY + 8);
        const swayOffset = Math.sin(segIdx * 1.4 + i) * 3;
        this.trackObj(
          this.scene.add
            .image(vineCx + swayOffset, cursorY, SHELTER_ASSET_KEYS.CLIMB_ROOTS, "climb_vine_twisted")
            .setOrigin(0.5, 0)
            .setDisplaySize(44, segH)
            .setFlipX((i + segIdx) % 2 === 1)
            .setTint(0x92b87c)
            .setDepth(2.74)
        );
        this.trackObj(
          this.scene.add
            .image(vineCx - swayOffset * 0.6, cursorY, SHELTER_ASSET_KEYS.CLIMB_ROOTS, "climb_rope_vine")
            .setOrigin(0.5, 0)
            .setDisplaySize(24, segH)
            .setFlipX(segIdx % 2 === 1)
            .setTint(0xa7cf8d)
            .setAlpha(0.94)
            .setDepth(2.78)
        );
        cursorY += segStep;
        segIdx += 1;
      }

      // Rich intertwined muted olive/sage stems, woody nodes, and leaves running full ceiling-to-ground span
      const vineOverlayGfx = this.trackObj(this.scene.add.graphics().setDepth(2.81));
      const fullSpan = Math.max(80, vineBottom - canopyAttachY);
      const pts = Math.max(12, Math.round(fullSpan / 22));

      for (const strand of [
        { phase: 0.0, amp: 6.5, width: 3.6, color: 0x2b451f, alpha: 0.92 },
        { phase: 2.1, amp: -5.5, width: 2.4, color: 0x58803c, alpha: 0.88 },
        { phase: 1.05, amp: 4.0, width: 1.5, color: 0x7da659, alpha: 0.78 },
      ]) {
        vineOverlayGfx.lineStyle(strand.width, strand.color, strand.alpha);
        vineOverlayGfx.beginPath();
        for (let s = 0; s <= pts; s += 1) {
          const frac = s / pts;
          const px = vineCx + Math.sin(frac * Math.PI * 3.8 + i * 1.3 + strand.phase) * strand.amp;
          const py = canopyAttachY + frac * fullSpan;
          if (s === 0) vineOverlayGfx.moveTo(px, py);
          else vineOverlayGfx.lineTo(px, py);
        }
        vineOverlayGfx.strokePath();
      }

      for (let s = 1; s < pts; s += 2) {
        const frac = s / pts;
        const px = vineCx + Math.sin(frac * Math.PI * 3.8 + i * 1.3) * 6;
        const py = canopyAttachY + frac * fullSpan;
        const dir = s % 4 === 1 ? 1 : -1;
        // Organic growth node + olive/sage leaves
        vineOverlayGfx.fillStyle(0x3a2e20, 0.9);
        vineOverlayGfx.fillCircle(px, py, 3.2);
        vineOverlayGfx.fillStyle(s % 3 === 0 ? 0x6f984b : 0x4b7031, 0.94);
        vineOverlayGfx.fillEllipse(px + dir * 9, py - 1, 13, 5.5);
        vineOverlayGfx.fillEllipse(px + dir * 13, py + 5, 9, 4.2);
        if (s % 4 === 1) {
          vineOverlayGfx.lineStyle(1.4, 0x3b5929, 0.84);
          vineOverlayGfx.beginPath();
          vineOverlayGfx.moveTo(px, py);
          vineOverlayGfx.lineTo(px + dir * 14, py + 14);
          vineOverlayGfx.lineTo(px + dir * 10, py + 25);
          vineOverlayGfx.strokePath();
        }
      }

      // Convincing root & leaf ceiling attachment knot
      const topFoliage = this.trackObj(
        this.scene.add
          .image(vineCx, 26, SHELTER_ASSET_KEYS.DECORATIONS, "dec_hanging_vines")
          .setOrigin(0.5, 0)
          .setDisplaySize(128, 152)
          .setFlipX(i % 2 === 1)
          .setTint(0x88aa78)
          .setAlpha(0.95)
          .setDepth(2.82)
      );
      this.swayingSprites.push({
        sprite: topFoliage,
        baseAngle: 0,
        ampDeg: 1.6,
        phase: i * 1.3,
        speed: 0.78,
      });
    }

    // Irregular decorative hanging cavern vines descending from upper canopy foliage (varied lengths & curves)
    const canopyVines = [
      { x: 355, startY: 48, endY: 360, amp: 8, w: 88, h: 195, flip: false, tint: 0x7b9674 },
      { x: 642, startY: 42, endY: 410, amp: -9, w: 96, h: 215, flip: true, tint: 0x859f7d },
      { x: 1125, startY: 40, endY: 285, amp: 7, w: 92, h: 165, flip: false, tint: 0x789272 },
      { x: 1365, startY: 44, endY: 295, amp: -7, w: 88, h: 170, flip: true, tint: 0x829b7a },
      { x: 1845, startY: 46, endY: 420, amp: 10, w: 104, h: 220, flip: false, tint: 0x7a9574 },
      { x: 2070, startY: 44, endY: 375, amp: -8, w: 94, h: 205, flip: true, tint: 0x86a07e },
      { x: 2475, startY: 46, endY: 345, amp: 8, w: 96, h: 188, flip: false, tint: 0x7d9776 },
      { x: 2930, startY: 44, endY: 255, amp: -6, w: 86, h: 155, flip: true, tint: 0x839c7a },
    ];
    for (let idx = 0; idx < canopyVines.length; idx += 1) {
      const cv = canopyVines[idx];
      drawCurvedVineStrand(cv.x, cv.startY, cv.endY, cv.amp, 1.38, 0.86, 3.1);
      const frond = this.trackObj(
        this.scene.add
          .image(cv.x, cv.startY + 6, SHELTER_ASSET_KEYS.DECORATIONS, "dec_hanging_vines")
          .setOrigin(0.5, 0)
          .setDisplaySize(cv.w, cv.h)
          .setFlipX(cv.flip)
          .setTint(cv.tint)
          .setAlpha(0.84)
          .setDepth(1.42)
      );
      this.swayingSprites.push({
        sprite: frond,
        baseAngle: 0,
        ampDeg: 1.9,
        phase: idx * 0.95,
        speed: 0.68 + (idx % 3) * 0.1,
      });
    }
  }

  private createSanctuaryLandmarks(
    waterZones: Array<{ x: number; y: number; width: number; height: number }>,
    echoNestPos: { x: number; y: number },
    npcPos: { x: number; y: number }
  ): void {
    // 1. Two-way Awakening Return Archway (x = 135, floor y = 780) & dormant upper alcove (y = 560)
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.LANDMARKS, "lm_portal_arch", 135, 784, 232, 210, 0.9, 0.98);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.LANDMARKS, "lm_sleeping_alcove", 285, 562, 152, 122, 0.75, 0.88);

    // 2. Mossy Stone Viaduct Bridge behind the preserved West Cistern Pool ONLY (right water pool removed)
    const w0 = waterZones[0] ?? { x: 592, y: 802, width: 258, height: 83 };
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.LANDMARKS, "lm_stone_bridge", w0.x + 128, 882, 295, 174, 2.55, 0.92, false, 0xb8cac0);

    // 3. The Central Shrine (Echo Nest `x = 1190, y = 805` + Upper Shrine Alcove `x = 1235, y = 535`)
    this.createEchoNestShowcase(echoNestPos.x, echoNestPos.y);
    this.createUpperShrineAlcove(npcPos.x, npcPos.y);

    // 4. Upper-Right Echo Resonance Terrace Colonnade & Post-Puzzle Vault Passage Arch (`x = 2948, y = 520`)
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.LANDMARKS, "lm_knight_statue", 2325, 522, 144, 150, 0.88, 0.88, false, 0x99b3a8);
    // Soften statue cutout shoulders organically with flanking mossy ledge, vines, and crystal flora
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_moss_ledges", 2270, 524, 96, 36, 3.06, 0.92, false, 0x94afa3);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_hanging_vines", 2262, 466, 62, 118, 0.95, 0.82, false, 0x8ea89b);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.LANDMARKS, "lm_sacred_arch", 2525, 522, 260, 215, 0.68, 0.78);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.LANDMARKS, "lm_sleeping_alcove", 2860, 522, 152, 128, 0.78, 0.9);
    // Open stone vault passage arch leading out from behind `r2_resonance_gate` toward exit descent ledges
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.LANDMARKS, "lm_sacred_arch", 2952, 522, 152, 134, 0.92, 0.92, true, 0xa8c2b7);

    // 5. Canopy & Shop Terrace (top = 365): Overgrowth Shortcut Arch + Redesigned Rootbound Curios Exterior
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.LANDMARKS, "lm_sacred_arch", 2835, 367, 178, 160, 0.9, 0.95, true);
    this.createSanctuaryShopExterior(3090, 365);

    // 6. Far-Right Open Main Route Exit Archway -> Next Area (`room_03`, floor y = 760)
    // Depth 2.65 keeps the portal arch unmistakably IN FRONT of the tree trunk & roots behind it (depth 0.84)
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.LANDMARKS, "lm_portal_arch", 3295, 764, 232, 210, 2.65, 0.98, true);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_stone_steps", 3295, 764, 186, 26, 2.7, 0.94, true, 0xa2bbb2);
  }

  /**
   * Central Echo Nest Shrine (`1190, 805`): replaces flat vector crescent/benches with
   * hand-painted `hearth_shrine`, carved rune stone dais, and bioluminescent shrine flora.
   */
  private createEchoNestShowcase(x: number, groundY: number): void {
    const hearthDeck = this.getDeckFrac(SHELTER_ASSET_KEYS.HEARTH, "hearth_shrine", 0.96);
    this.placeBottomLandmark(
      SHELTER_ASSET_KEYS.HEARTH,
      "hearth_shrine",
      x,
      groundY + 12,
      270,
      226,
      1.25,
      0.95,
      false,
      0x8ec8c4
    );
    void hearthDeck;

    // Carved ancient stone plinth cradling the Echo Crystal (zero vector roundedRect bars)
    if (this.scene.textures.exists(AWAKENING_ASSET_KEYS.TEMPLE_PACK)) {
      this.placeBottomLandmark(
        AWAKENING_ASSET_KEYS.TEMPLE_PACK,
        "awk_moon_pedestal",
        x,
        groundY + 2,
        132,
        64,
        1.75,
        0.95,
        false,
        0xa7cbc9
      );
    } else {
      this.placeBottomLandmark(
        SHELTER_ASSET_KEYS.PLATFORM_TILES,
        "plat_stone_steps",
        x,
        groundY + 2,
        128,
        52,
        1.75,
        0.94
      );
    }

    const crystalGlow = this.trackObj(
      this.scene.add
        .image(x, groundY - 58, SHELTER_ASSET_KEYS.FX_SHEET, "fx_cyan_orb")
        .setDisplaySize(240, 200)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0.28)
        .setDepth(1.65)
    );
    this.echoNestCrystalGlow = crystalGlow;
    this.pulsingGlows.push({
      sprite: crystalGlow,
      baseAlpha: 0.22,
      ampAlpha: 0.1,
      baseScale: crystalGlow.scaleX,
      ampScale: crystalGlow.scaleX * 0.08,
      phase: 0.4,
      speed: 1.45,
    });

    const crystal = this.placeBottomLandmark(
      SHELTER_ASSET_KEYS.DECORATIONS,
      "dec_amber_crystal",
      x,
      groundY - 22,
      82,
      90,
      1.88,
      0.98,
      false,
      0x67e8f9
    );
    this.echoNestCrystalSprite = crystal;

    // Restrained storytelling: weathered rune inscriptions, ferns & mushrooms flanking the shrine
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_rune_stone", x - 165, groundY + 4, 62, 68, 1.45, 0.9, false, 0xb8cdc2);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_rune_stone", x + 165, groundY + 4, 62, 68, 1.45, 0.9, true, 0xb8cdc2);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_rooted_vase", x - 118, groundY + 4, 48, 58, 1.9, 0.92);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_cyan_fern", x - 88, groundY + 2, 74, 70, 2.1, 0.94);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_cyan_fern", x + 88, groundY + 2, 74, 70, 2.1, 0.94, true);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_shrooms_cyan", x - 64, groundY + 2, 46, 56, 2.2, 0.92);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_shrooms_cyan", x + 64, groundY + 2, 46, 56, 2.2, 0.92, true);
  }

  /**
   * Prepares the upper vaulted Shrine Alcove (`1235, 535`) cleanly without placing any generic
   * placeholder NPC or flat purple banners, preserving the open dais ready for the Mysterious Character.
   */
  private createUpperShrineAlcove(npcX: number, npcY: number): void {
    // Layered ancient stonework & sacred archway framing the central waiting spot cleanly
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.LANDMARKS, "lm_sacred_arch", npcX, npcY + 4, 215, 195, 0.82, 0.9, false, 0xb9ccc2);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.LANDMARKS, "lm_workshop_alcove", npcX - 178, npcY + 3, 185, 152, 0.78, 0.86, false, 0xb6c6bc);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_rune_stone", npcX + 168, npcY + 3, 66, 72, 1.3, 0.92, true, 0xbcd0c5);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_rooted_vase", npcX - 115, npcY + 3, 46, 58, 1.3, 0.92);

    // Subtle carved stone dais floor steps ready for future character placement
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_stone_steps", npcX, npcY + 4, 118, 34, 1.45, 0.9, false, 0x99b6b0);

    // Quiet warm stone sconces flanking the empty focal shrine space (`npcX ± 92`)
    for (const cx of [npcX - 92, npcX + 92]) {
      this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_lantern", cx, npcY + 2, 32, 42, 1.65, 0.92);
      const glow = this.trackObj(
        this.scene.add
          .image(cx, npcY - 18, SHELTER_ASSET_KEYS.FX_SHEET, "fx_amber_orb")
          .setDisplaySize(76, 76)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(0.18)
          .setDepth(2.35)
      );
      this.pulsingGlows.push({
        sprite: glow,
        baseAlpha: 0.14,
        ampAlpha: 0.06,
        baseScale: glow.scaleX,
        ampScale: glow.scaleX * 0.08,
        phase: cx * 0.02,
        speed: 2.3,
      });
    }

    const shrineFocusGlow = this.trackObj(
      this.scene.add
        .image(npcX, npcY - 46, SHELTER_ASSET_KEYS.FX_SHEET, "fx_cyan_orb")
        .setDisplaySize(175, 135)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0.15)
        .setDepth(1.5)
    );
    this.sanctuaryBrazierGlow = shrineFocusGlow;
    this.pulsingGlows.push({
      sprite: shrineFocusGlow,
      baseAlpha: 0.12,
      ampAlpha: 0.05,
      baseScale: shrineFocusGlow.scaleX,
      ampScale: shrineFocusGlow.scaleX * 0.05,
      phase: 0.8,
      speed: 1.35,
    });

    // 5. Restore THE CORRUPTED KIP — THE VEILED STALKER standing on the central shrine dais
    this.placeCorruptedKipInShrine(npcX, npcY);
  }

  /**
   * Places The Corrupted Kip using the clean extracted 3/4 reference sprite
   * anchored onto the central shrine step with ground shadow, warm/shadow shrine integration,
   * glowing concealed hood eyes, and subtle pulsing crimson Echo ember wisps.
   */
  private placeCorruptedKipInShrine(npcX: number, npcY: number): void {
    this.corruptedKipX = npcX;
    this.corruptedKipY = npcY;

    const auraKey = "sh-corrupted-crimson-aura";
    if (!this.scene.textures.exists(auraKey)) {
      const c = document.createElement("canvas");
      c.width = 96;
      c.height = 96;
      const ctx = c.getContext("2d");
      if (ctx) {
        const g = ctx.createRadialGradient(48, 48, 2, 48, 48, 46);
        g.addColorStop(0.0, "rgba(239, 68, 68, 0.88)");
        g.addColorStop(0.32, "rgba(190, 18, 60, 0.45)");
        g.addColorStop(0.68, "rgba(136, 19, 55, 0.14)");
        g.addColorStop(1.0, "rgba(136, 19, 55, 0.0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 96, 96);
        this.scene.textures.addCanvas(auraKey, c);
      }
    }

    // Soft dark obsidian contact shadow anchoring feet squarely onto stone step
    const groundShadow = this.trackObj(this.scene.add.graphics().setDepth(2.38));
    groundShadow.fillStyle(0x040709, 0.7);
    groundShadow.fillEllipse(npcX, npcY - 1, 68, 13);
    groundShadow.fillStyle(0x4c0519, 0.24);
    groundShadow.fillEllipse(npcX + 10, npcY - 1, 52, 10);
    this.corruptedKipShadow = groundShadow;

    // Subtle crimson Echo ember aura behind the tail tip (zero hard circular halo)
    if (this.scene.textures.exists(auraKey)) {
      this.corruptedKipTailAura = this.trackObj(
        this.scene.add
          .image(npcX + 26, npcY - 18, auraKey)
          .setScale(0.68)
          .setAlpha(0.34)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(2.39)
      );
    }

    const container = this.trackObj(
      this.scene.add.container(npcX, npcY).setDepth(2.44)
    );
    this.corruptedKipContainer = container;

    // Layered dark veil shadow tendrils behind cloak body so idle posture shifts look alive
    const cloakFlank = this.scene.add.graphics();
    cloakFlank.fillStyle(0x111216, 0.65);
    cloakFlank.fillTriangle(-24, -4, -14, -44, 0, -6);
    cloakFlank.fillTriangle(24, -4, 14, -44, 2, -6);
    this.corruptedKipCloakFlank = cloakFlank;
    container.add(cloakFlank);

    if (this.scene.textures.exists(SHELTER_ASSET_KEYS.CORRUPTED_KIP)) {
      // Scaled to ~96px so torso & hood match Ash-Kip / Frost-Kip visible character height
      const sprite = this.scene.add
        .image(0, 2, SHELTER_ASSET_KEYS.CORRUPTED_KIP)
        .setOrigin(0.5, 0.96)
        .setDisplaySize(96, 96)
        .setTint(0xe3dad4);
      this.corruptedKipSprite = sprite;
      container.add(sprite);

      // Sharp glowing pinpoint eyes nested inside concealed dark hood void
      const eyes = this.scene.add.graphics();
      eyes.fillStyle(0xfef3c7, 0.95);
      eyes.fillCircle(-11.5, -55, 1.65);
      eyes.fillCircle(0.8, -55, 1.65);
      eyes.fillStyle(0xf87171, 0.35);
      eyes.fillCircle(-11.5, -55, 3.1);
      eyes.fillCircle(0.8, -55, 3.1);
      this.corruptedKipEyes = eyes;
      container.add(eyes);
    }

    // Restrained crimson-ash motes drifting upward from his veiled cloak & ember tail
    if (this.scene.textures.exists(SHELTER_ASSET_KEYS.FX_SHEET)) {
      for (let i = 0; i < 4; i += 1) {
        const mx = npcX + (i === 0 ? 22 : i === 1 ? -18 : i === 2 ? 10 : -8);
        const my = npcY - 14 - i * 16;
        const mote = this.trackObj(
          this.scene.add
            .image(mx, my, SHELTER_ASSET_KEYS.FX_SHEET, "fx_amber_spores")
            .setDisplaySize(14, 14)
            .setTint(0xf43f5e)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setAlpha(0.32)
            .setDepth(2.46)
        );
        this.driftingFx.push({
          sprite: mote,
          baseX: mx,
          baseY: my,
          vx: 0,
          vy: -6.5 - i * 1.2,
          phase: i * 1.7,
          speed: 1.5,
          baseAlpha: 0.16,
          ampAlpha: 0.22,
          minY: npcY - 94,
          resetY: npcY - 10,
          bobX: 5,
        });
      }
    }
  }

  private updateLivingCorruptedKip(
    dt: number,
    localFocus?: { x: number; y: number } | null,
    partnerFocus?: { x: number; y: number } | null
  ): void {
    if (!this.corruptedKipContainer) return;

    if (this.corruptedKipDialogueMs > 0) {
      this.corruptedKipDialogueMs = Math.max(0, this.corruptedKipDialogueMs - dt * 1000);
    } else {
      // Turn subtly toward nearest approaching Ash-Kip or Frost-Kip within 240px on same tier
      let closestDist = 240;
      let targetFacing = -1; // resting gaze slightly left (3/4 view)
      for (const p of [localFocus, partnerFocus]) {
        if (!p) continue;
        if (Math.abs(p.y - this.corruptedKipY) > 135) continue;
        const d = Math.abs(p.x - this.corruptedKipX);
        if (d < closestDist) {
          closestDist = d;
          if (Math.abs(p.x - this.corruptedKipX) > 18) {
            targetFacing = p.x > this.corruptedKipX ? 1 : -1;
          }
        }
      }
      this.corruptedKipFacing = targetFacing;
    }

    // Smooth non-snapping turn toward targetFacing
    const facingDelta = this.corruptedKipFacing - this.corruptedKipVisualFacing;
    if (Math.abs(facingDelta) > 0.01) {
      this.corruptedKipVisualFacing += Math.sign(facingDelta) * Math.min(Math.abs(facingDelta), dt * 4.5);
    } else {
      this.corruptedKipVisualFacing = this.corruptedKipFacing;
    }
    const dirSign = this.corruptedKipVisualFacing >= 0 ? 1 : -1;
    // Sprite native art faces 3/4 left (-1); flip horizontally when facing right (+1)
    const mirrorFlip = this.corruptedKipVisualFacing > 0;

    // Gentle living idle breathing & periodic subtle shroud adjustment
    this.corruptedKipShiftTimer -= dt;
    if (this.corruptedKipShiftTimer <= 0) {
      this.corruptedKipShiftTimer = 4.6 + Math.random() * 2.4;
      this.corruptedKipShiftPulse = 1;
    }
    this.corruptedKipShiftPulse = Math.max(0, this.corruptedKipShiftPulse - dt * 0.9);
    const breath = Math.sin(this.animPhase * 0.95);
    const shiftTilt = Math.sin(this.corruptedKipShiftPulse * Math.PI) * 1.6 * -dirSign;
    const interactTilt = this.corruptedKipDialogueMs > 0 ? 2.4 * dirSign : 0;

    if (!this.scene.tweens.isTweening(this.corruptedKipContainer)) {
      this.corruptedKipContainer.setAngle(
        Math.sin(this.animPhase * 0.6) * 0.8 + shiftTilt + interactTilt
      );
    }

    const baseScale = this.corruptedKipSprite
      ? 96 / 256
      : 1;
    if (this.corruptedKipSprite) {
      this.corruptedKipSprite.setFlipX(mirrorFlip);
      const turnNarrow = Math.max(0.45, Math.abs(this.corruptedKipVisualFacing));
      const breathX = 1 - 0.012 * breath;
      const breathY = 1 + 0.018 * breath - (this.corruptedKipDialogueMs > 0 ? 0.01 : 0);
      this.corruptedKipSprite.setScale(baseScale * turnNarrow * breathX, baseScale * breathY);
    }

    if (this.corruptedKipCloakFlank) {
      this.corruptedKipCloakFlank.setScale(dirSign * -1, 1 + 0.025 * Math.sin(this.animPhase * 1.1));
      this.corruptedKipCloakFlank.setRotation(Math.sin(this.animPhase * 0.75) * 0.035);
    }

    if (this.corruptedKipEyes) {
      this.corruptedKipEyes.setScale(mirrorFlip ? -1 : 1, 1);
      this.corruptedKipEyes.y = -breath * 1.2 + (this.corruptedKipDialogueMs > 0 ? 1 : 0);
      const eyeAlert = this.corruptedKipDialogueMs > 0 ? 1 : 0.72 + 0.28 * Math.sin(this.animPhase * 1.1);
      this.corruptedKipEyes.setAlpha(eyeAlert);
    }

    if (this.corruptedKipShadow) {
      this.corruptedKipShadow.setAlpha(0.88 + 0.12 * breath);
      this.corruptedKipShadow.x = mirrorFlip ? 3 : -3;
    }

    if (this.corruptedKipTailAura && !this.scene.tweens.isTweening(this.corruptedKipTailAura)) {
      const tailOffsetX = mirrorFlip ? -26 : 26;
      this.corruptedKipTailAura.x = this.corruptedKipX + tailOffsetX;
      const emberPulse = 0.5 + 0.5 * Math.sin(this.animPhase * 1.5);
      const interactBoost = this.corruptedKipDialogueMs > 0 ? 0.14 : 0;
      this.corruptedKipTailAura.setAlpha(0.24 + 0.16 * emberPulse + interactBoost);
      this.corruptedKipTailAura.setScale(0.62 + 0.12 * emberPulse);
    }
  }

  /**
   * Builds the Ancient Root Courtyard (`x = 1613..2410, y = 755`), completely replacing the
   * old training-ground visuals with natural stone pathways, glowing reflection basin,
   * root arches, weathered guardian statues, and subtle bioluminescent flora.
   */
  private createAncientRootCourtyard(echoNestPos: { x: number; y: number }): void {
    const floorY = 755;

    // 1. Weathered Kip Guardian Statue & Rune Stele emerging behind courtyard roots (`x ~ 1835` & `2135`)
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.LANDMARKS, "lm_knight_statue", 1825, floorY + 4, 154, 160, 0.88, 0.92, false, 0xa8c0b4);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_broken_pillar", 1715, floorY + 4, 84, 196, 1.15, 0.9, false, 0xbad0c2);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_rune_stone", 2145, floorY + 4, 68, 74, 1.45, 0.92, false, 0xb2c9bd);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_statue_head", 2265, floorY + 5, 122, 82, 1.85, 0.92, true, 0xb5cbbd);

    // 2. Massive living Courtyard Archway Tree & root buttresses rising cleanly into ceiling canopy (no half-cut tree tops!)
    const archKey = this.scene.textures.exists(SH_CLIMB_ARCH_CLEAN_KEY)
      ? SH_CLIMB_ARCH_CLEAN_KEY
      : SHELTER_ASSET_KEYS.CLIMB_ROOTS;
    const archFrame = archKey === SH_CLIMB_ARCH_CLEAN_KEY ? undefined : "climb_arch_root";
    const trunkKey = this.scene.textures.exists(SH_CLIMB_TRUNK_CLEAN_KEY)
      ? SH_CLIMB_TRUNK_CLEAN_KEY
      : SHELTER_ASSET_KEYS.CLIMB_ROOTS;
    const trunkFrame = trunkKey === SH_CLIMB_TRUNK_CLEAN_KEY ? undefined : "climb_trunk_thick";
    const forkKey = this.scene.textures.exists(SH_CLIMB_FORK_CLEAN_KEY)
      ? SH_CLIMB_FORK_CLEAN_KEY
      : SHELTER_ASSET_KEYS.CLIMB_ROOTS;
    const forkFrame = forkKey === SH_CLIMB_FORK_CLEAN_KEY ? undefined : "climb_fork_trunk";

    this.placeBottomLandmark(archKey, archFrame, 1945, floorY + 12, 310, 415, 0.7, 0.82, false, 0x9eb2a2);
    // Tucked under 1755, 650 shelf stone deck (`top = 651`) cleanly instead of floating above open floor
    this.placeBottomLandmark(forkKey, forkFrame, 1795, floorY + 6, 128, 108, 0.92, 0.88, true, 0xb2c2b4);
    // Full living Sanctuary Tree at x=2190 rising continuously from floorY behind y=520 terrace into cavern ceiling
    this.placeBottomLandmark(trunkKey, trunkFrame, 2190, floorY + 6, 148, 760, 0.72, 0.92, false, 0xb8cabd);
    this.placeBottomLandmark(archKey, archFrame, 2145, 555, 320, 560, 0.74, 0.88, true, 0xa8baa9);
    this.placeBottomLandmark(forkKey, forkFrame, 2190, floorY + 6, 156, 220, 0.82, 0.88, false, 0xa8baa9);

    // 3. Natural stepped flagstone path & shallow glowing Sanctuary Reflection Pool (`x = 1885..2095`)
    const poolCenterX = 1990;
    const poolGfx = this.trackObj(this.scene.add.graphics().setDepth(2.96));
    poolGfx.fillStyle(0x0b3f4e, 0.65);
    poolGfx.fillEllipse(poolCenterX, floorY + 2, 186, 14);
    poolGfx.lineStyle(2, 0x5eead4, 0.55);
    poolGfx.strokeEllipse(poolCenterX, floorY + 2, 178, 10);

    // Stone basin curb stones framing the shallow reflection pool smoothly into the floor
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_stone_steps", poolCenterX - 96, floorY + 4, 64, 24, 3.02, 0.94, false, 0x9db8b0);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_stone_steps", poolCenterX + 96, floorY + 4, 64, 24, 3.02, 0.94, true, 0x9db8b0);

    if (this.scene.textures.exists(AWAKENING_ASSET_KEYS.TEMPLE_PACK)) {
      this.placeBottomLandmark(AWAKENING_ASSET_KEYS.TEMPLE_PACK, "awk_crystal_flora", 1875, floorY + 4, 92, 82, 3.08, 0.94, false, 0xcdfbf6);
      this.placeBottomLandmark(AWAKENING_ASSET_KEYS.TEMPLE_PACK, "awk_crystal_flora", 2105, floorY + 4, 88, 78, 3.08, 0.94, true, 0xcdfbf6);
      this.placeBottomLandmark(AWAKENING_ASSET_KEYS.TEMPLE_PACK, "awk_crystal_flora", 2525, floorY + 4, 86, 76, 3.08, 0.94, false, 0xa8e6df);
    }

    // 4. Eastern Root Grotto (`x = 2410..2760, y = 755`): natural underground extension replacing removed water pit
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.LANDMARKS, "lm_sleeping_alcove", 2595, floorY + 4, 170, 142, 0.85, 0.9, false, 0xa4bbb0);
    this.placeBottomLandmark(archKey, archFrame, 2635, floorY + 8, 250, 220, 0.96, 0.86, true, 0x9eb2a2);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_rune_stone", 2465, floorY + 4, 68, 74, 2.2, 0.92, true, 0xb2c9bd);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_broken_pillar", 2705, floorY + 4, 78, 185, 1.35, 0.9, false, 0xb2c8bc);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_cyan_fern", 2545, floorY + 4, 74, 70, 3.1, 0.92, false);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_shrooms_amber", 2645, floorY + 4, 48, 60, 3.1, 0.92, true);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_shrooms_cyan", 2415, floorY + 4, 48, 58, 3.1, 0.92);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_moss_floor", 2480, floorY + 6, 175, 48, 3.15, 0.88);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_moss_floor", 2665, floorY + 6, 170, 46, 3.15, 0.88, true);

    const poolRipple = this.trackObj(
      this.scene.add
        .image(poolCenterX, floorY + 1, SHELTER_ASSET_KEYS.FX_SHEET, "fx_water_ripple")
        .setDisplaySize(148, 30)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0.32)
        .setDepth(3.05)
    );
    this.pulsingGlows.push({
      sprite: poolRipple,
      baseAlpha: 0.24,
      ampAlpha: 0.14,
      baseScale: poolRipple.scaleX,
      ampScale: poolRipple.scaleX * 0.06,
      phase: 0.6,
      speed: 1.5,
    });

    const poolAura = this.trackObj(
      this.scene.add
        .image(poolCenterX, floorY - 24, SHELTER_ASSET_KEYS.FX_SHEET, "fx_cyan_orb")
        .setDisplaySize(210, 130)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0.16)
        .setDepth(3.1)
    );
    this.pulsingGlows.push({
      sprite: poolAura,
      baseAlpha: 0.13,
      ampAlpha: 0.05,
      baseScale: poolAura.scaleX,
      ampScale: poolAura.scaleX * 0.05,
      phase: 1.2,
      speed: 1.25,
    });

    void echoNestPos;
  }

  /**
   * Renders the redesigned Rootbound Curios merchant dwelling built directly into living roots
   * and weathered limestone on the eastern upper terrace (`shop_entrance` at `3090, 365`).
   */
  private createSanctuaryShopExterior(doorwayX: number, groundY: number): void {
    // Ground contact shadow + mossy stone foundation plinth
    const shadow = this.trackObj(this.scene.add.graphics().setDepth(1.08));
    shadow.fillStyle(0x050c0e, 0.56);
    shadow.fillEllipse(doorwayX - 28, groundY + 4, 330, 20);

    // Living tree roots wrapping around the dwelling and rising into upper cavern canopy
    const forkKey = this.scene.textures.exists(SH_CLIMB_FORK_CLEAN_KEY)
      ? SH_CLIMB_FORK_CLEAN_KEY
      : SHELTER_ASSET_KEYS.CLIMB_ROOTS;
    const forkFrame = forkKey === SH_CLIMB_FORK_CLEAN_KEY ? undefined : "climb_fork_trunk";
    this.placeBottomLandmark(forkKey, forkFrame, doorwayX + 108, groundY + 12, 135, 250, 1.06, 0.88, true, 0xb6c4b5);

    if (this.scene.textures.exists(SHELTER_ASSET_KEYS.SHOP_EXTERIOR)) {
      // Doorway arch inside `shelter_shop_exterior.png` sits at ~61.5% across the sprite width;
      // align the doorway cleanly onto `doorwayX = 3090` (`offset = -0.115 * 320 ≈ -36`).
      const buildingW = 324;
      const buildingH = 221;
      const spriteCenterX = doorwayX - 36;
      this.placeBottomLandmark(
        SHELTER_ASSET_KEYS.SHOP_EXTERIOR,
        undefined,
        spriteCenterX,
        groundY + 7,
        buildingW,
        buildingH,
        1.32,
        0.98
      );
    } else {
      this.placeBottomLandmark(SHELTER_ASSET_KEYS.LANDMARKS, "lm_workshop_alcove", doorwayX, groundY + 3, 210, 164, 1.3, 0.95);
    }

    // Natural wooden walkway plank step leading onto doorway + flanking moss & crystals
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_stone_steps", doorwayX, groundY + 4, 88, 28, 3.05, 0.94, false, 0xa8b5a6);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_moss_floor", doorwayX - 95, groundY + 6, 130, 36, 3.12, 0.88);

    // Welcoming warm amber doorway hearth halo contrasting with cool cyan Sanctuary fog
    const radialKey = this.scene.textures.exists("sh-shelter-soft-radial")
      ? "sh-shelter-soft-radial"
      : SHELTER_ASSET_KEYS.FX_SHEET;
    const warmDoorGlow = this.trackObj(
      this.scene.add
        .image(doorwayX, groundY - 46, radialKey, radialKey === "sh-shelter-soft-radial" ? undefined : "fx_amber_orb")
        .setDisplaySize(210, 185)
        .setTint(0xfbbf24)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0.24)
        .setDepth(2.38)
    );
    this.pulsingGlows.push({
      sprite: warmDoorGlow,
      baseAlpha: 0.2,
      ampAlpha: 0.08,
      baseScale: warmDoorGlow.scaleX,
      ampScale: warmDoorGlow.scaleX * 0.07,
      phase: 1.1,
      speed: 1.75,
    });

    const warmWindowGlow = this.trackObj(
      this.scene.add
        .image(doorwayX - 108, groundY - 66, radialKey, radialKey === "sh-shelter-soft-radial" ? undefined : "fx_amber_orb")
        .setDisplaySize(135, 125)
        .setTint(0xfbbf24)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0.16)
        .setDepth(2.36)
    );
    this.pulsingGlows.push({
      sprite: warmWindowGlow,
      baseAlpha: 0.13,
      ampAlpha: 0.05,
      baseScale: warmWindowGlow.scaleX,
      ampScale: warmWindowGlow.scaleX * 0.06,
      phase: 2.4,
      speed: 1.5,
    });
  }

  private createPlatformAndTerrainArtwork(
    worldWidth: number,
    worldHeight: number,
    blocks: StoneBlockSpec[],
    waterZones: Array<{ x: number; y: number; width: number; height: number }>
  ): void {
    const terrainBack = this.trackObj(this.scene.add.graphics().setDepth(2));

    // Irregular dark subterranean cavern rock ceiling + feathered foliage (replaces flat straight ceiling bar!)
    terrainBack.fillStyle(0x070f12, 1);
    terrainBack.beginPath();
    terrainBack.moveTo(0, 0);
    terrainBack.lineTo(worldWidth, 0);
    terrainBack.lineTo(worldWidth, 72);
    for (let cx = worldWidth; cx >= 0; cx -= 120) {
      const drop = 56 + Math.sin(cx * 0.011) * 18 + ((cx * 13) % 14);
      terrainBack.lineTo(cx, drop);
    }
    terrainBack.closePath();
    terrainBack.fillPath();

    // Lush hanging ceiling foliage clusters blending naturally across top canopy
    const canopyKey = this.scene.textures.exists(SH_CANOPY_FEATHERED_KEY)
      ? SH_CANOPY_FEATHERED_KEY
      : AWAKENING_ASSET_KEYS.TEMPLE_PACK;
    const canopyFrame = canopyKey === SH_CANOPY_FEATHERED_KEY ? undefined : "awk_leafy_ceiling";
    if (this.scene.textures.exists(canopyKey)) {
      for (let i = 0; i < 10; i += 1) {
        const cx = 180 + i * 335;
        this.trackObj(
          this.scene.add
            .image(cx, -24, canopyKey, canopyFrame)
            .setOrigin(0.5, 0)
            .setDisplaySize(440, 210)
            .setFlipX(i % 2 === 1)
            .setTint(i % 2 === 0 ? 0x8ea993 : 0x849e89)
            .setAlpha(0.92)
            .setDepth(2.42)
        );
      }
    }

    // Deep bedrock gradient filling bottom subterranean zone cleanly down to `worldHeight`
    terrainBack.fillGradientStyle(0x0b1417, 0x0b1417, 0x04080a, 0x04080a, 1, 1, 1, 1);
    terrainBack.fillRect(0, 868, worldWidth, worldHeight - 868);

    for (const b of blocks) {
      // 0. Sealed Shop Shortcut Bulkhead (`x = 3202..3350, top = 0..395`) closing unintended right-of-shop skip
      if (b.left >= 3190 && b.top === 0 && b.width > 80 && b.height >= 340) {
        this.drawShopShortcutBulkhead(b);
        continue;
      }

      // 1. Tall outer perimeter walls & interior Sanctuary retaining cliffs (`width <= 80 && height >= 90`)
      // Rendered as continuous weathered ancient ashlar stone piers (eliminates stacked rectangle seams)
      if (b.width <= 80 && b.height >= 90) {
        this.drawContinuousMasonryPier(terrainBack, b);
        if (b.mossyTop) {
          const capDeck = this.getDeckFrac(SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_moss_small", 0.115);
          this.trackObj(
            this.scene.add
              .image(b.left + b.width / 2, b.top, SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_moss_small")
              .setOrigin(0.5, capDeck)
              .setDisplaySize(b.width + 20, 58)
              .setDepth(2.96)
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

      // 3. Deep ground & sub-floor slabs (`height >= 60`): full chiseled ashlar stone retaining masonry!
      if (b.height >= 60) {
        const isPoolBottom = b.top >= 860;
        terrainBack.fillStyle(isPoolBottom ? 0x0b1c22 : 0x0d1517, 1);
        terrainBack.fillRect(b.left, b.top + 18, b.width, Math.max(12, b.height - 18));

        if (!isPoolBottom) {
          this.drawAshlarFoundationCourses(
            terrainBack,
            b.left,
            b.top + 22,
            b.width,
            Math.max(40, b.height - 22)
          );
        }

        // Subtle subterranean root tendrils woven downward into retaining masonry
        terrainBack.lineStyle(3.5, 0x261d16, 0.72);
        for (let rx = b.left + 58; rx < b.left + b.width - 50; rx += 185) {
          terrainBack.beginPath();
          terrainBack.moveTo(rx, b.top + 32);
          terrainBack.lineTo(rx + 26, b.top + Math.min(b.height - 18, 128));
          terrainBack.strokePath();
        }

        this.dressHorizontalPlatformSurface(b);
        continue;
      }

      // 4. Elevated balconies, arches & step ledges
      this.dressHorizontalPlatformSurface(b);
    }

    // Reserve parameter cleanly; waterfall & water rendering happens in createIntegratedWaterfallsAndPools
    void waterZones;
  }

  private ensureSoftRadialGlowTexture(): void {
    const key = "sh-shelter-soft-radial";
    if (this.scene.textures.exists(key)) return;
    const size = 256;
    const tex = this.scene.textures.createCanvas(key, size, size);
    if (!tex) return;
    const ctx = tex.getContext();
    const c = size * 0.5;
    const g = ctx.createRadialGradient(c, c, 0, c, c, c);
    g.addColorStop(0.0, "rgba(255, 255, 255, 0.92)");
    g.addColorStop(0.28, "rgba(255, 255, 255, 0.42)");
    g.addColorStop(0.58, "rgba(255, 255, 255, 0.12)");
    g.addColorStop(0.84, "rgba(255, 255, 255, 0.02)");
    g.addColorStop(1.0, "rgba(255, 255, 255, 0.0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    tex.refresh();
  }

  private drawShopShortcutBulkhead(b: StoneBlockSpec): void {
    // Solid continuous mossy stone wall sealing top=0..395 to the right of Shop Terrace
    this.drawContinuousMasonryPier(
      this.trackObj(this.scene.add.graphics().setDepth(2.58)),
      b
    );

    // Dense intertwined ancient roots fusing the barrier cleanly into the Shop roof eaves, ceiling & perimeter wall
    const rootSpanX = b.left + b.width * 0.45;
    this.placeBottomLandmark(
      SHELTER_ASSET_KEYS.CLIMB_ROOTS,
      "climb_stone_roots",
      rootSpanX,
      b.top + b.height + 6,
      b.width + 24,
      b.height - 60,
      2.68,
      0.95,
      true,
      0xa9b8aa
    );
    this.placeBottomLandmark(
      SHELTER_ASSET_KEYS.DECORATIONS,
      "dec_moss_ledges",
      b.left + b.width * 0.5,
      b.top + b.height + 8,
      b.width + 18,
      44,
      2.98,
      0.92,
      true,
      0x8ca99a
    );
  }

  private drawContinuousMasonryPier(
    _backGfx: Phaser.GameObjects.Graphics,
    b: StoneBlockSpec
  ): void {
    // Slender interior support walls (like x=2942 under Shop Terrace) read cleaner as carved fluted columns
    if (b.width <= 40 && this.scene.textures.exists(AWAKENING_ASSET_KEYS.TEMPLE_PACK)) {
      this.placeBottomLandmark(
        AWAKENING_ASSET_KEYS.TEMPLE_PACK,
        "awk_fluted_pillar",
        b.left + b.width * 0.5,
        b.top + b.height + 2,
        b.width + 24,
        b.height + 10,
        2.62,
        0.95,
        false,
        0xadc1b6
      );
      return;
    }

    const gfx = this.trackObj(this.scene.add.graphics().setDepth(2.6));
    const seedBase = Math.round(b.left * 3 + b.top);
    const left = b.left - 3;
    const width = b.width + 6;
    const top = b.top;
    const height = b.height;

    // Continuous mossy basalt mortar core connecting into adjacent floor masonry & bedrock
    gfx.fillStyle(0x182322, 1);
    gfx.fillRect(left, top, width, height);

    const palette = [0x41524b, 0x364641, 0x475850, 0x303f3b];
    let cy = top + 4;
    let row = 0;

    while (cy < top + height - 4) {
      const hash = Math.abs((seedBase * 17 + row * 53) % 100);
      const rowH = Math.min(32 + (hash % 15), top + height - cy);
      if (rowH < 8) break;

      const fade = Math.max(0.28, 1 - Math.max(0, cy - 820) / 380);
      const splitIntoTwo = width >= 54 && (row + (seedBase % 2)) % 2 === 1;
      const cols = splitIntoTwo ? 2 : 1;
      let cx = left;

      for (let c = 0; c < cols; c += 1) {
        const splitOffset = splitIntoTwo ? ((hash % 14) - 7) : 0;
        const bw =
          cols === 1
            ? width - 2
            : c === 0
              ? Math.round(width * 0.52 + splitOffset) - 2
              : left + width - (cx + 1);
        const edgeJitterL = ((row + c) % 3) - 1;
        const edgeJitterR = ((row * 3 + c) % 3) - 1;
        const bx = cx + 1 + edgeJitterL;
        const rw = Math.max(10, bw + edgeJitterR);
        const tone = palette[(row + c + (seedBase % 4)) % palette.length];

        gfx.fillStyle(tone, 0.96 * fade);
        gfx.fillRoundedRect(bx, cy + 1, rw, rowH - 2, 3);

        // Soft upper chiselled stone bevel + shadow edge
        gfx.lineStyle(1.4, 0x738e82, 0.45 * fade);
        gfx.lineBetween(bx + 3, cy + 2, bx + rw - 3, cy + 2);
        gfx.lineStyle(1.5, 0x0d1516, 0.65 * fade);
        gfx.lineBetween(bx + 2, cy + rowH - 2, bx + rw - 2, cy + rowH - 2);

        // Occasional weathered hairline fracture & moss tuft nestled in mortar joint
        if ((row + c) % 3 === 0) {
          gfx.lineStyle(1.1, 0x0c1415, 0.56 * fade);
          gfx.beginPath();
          gfx.moveTo(bx + rw * 0.35, cy + 2);
          gfx.lineTo(bx + rw * 0.44, cy + rowH * 0.55);
          gfx.lineTo(bx + rw * 0.38, cy + rowH - 3);
          gfx.strokePath();
        }
        if ((row * 5 + c) % 4 === 0 && cy < 870) {
          gfx.fillStyle(0x4d7c0f, 0.5 * fade);
          gfx.fillEllipse(bx + rw * 0.5, cy + 2, Math.min(28, rw * 0.68), 6);
        }

        cx += bw + 2;
      }

      cy += rowH;
      row += 1;
    }

    // Creeping vertical root veins binding the masonry column to nearby floor stones
    gfx.lineStyle(3.2, 0x2d2118, 0.8);
    for (let rIdx = 0; rIdx < 2; rIdx += 1) {
      const rx = left + width * (rIdx === 0 ? 0.25 : 0.75);
      gfx.beginPath();
      gfx.moveTo(rx, top + 12);
      for (let vy = top + 40; vy < Math.min(top + height - 20, top + 340); vy += 44) {
        const vx = rx + Math.sin(vy * 0.03 + seedBase + rIdx) * 6;
        gfx.lineTo(vx, vy);
      }
      gfx.strokePath();
    }
  }

  private drawAshlarFoundationCourses(
    gfx: Phaser.GameObjects.Graphics,
    left: number,
    top: number,
    width: number,
    height: number
  ): void {
    const rowH = 38;
    const rows = Math.ceil(height / rowH);
    const palette = [0x1c2627, 0x172022, 0x1f2a2a, 0x141d1e];
    for (let r = 0; r < rows; r += 1) {
      const ry = top + r * rowH;
      const rh = Math.min(rowH - 2, top + height - ry);
      if (rh <= 3) break;
      const fade = Math.max(0.22, 1 - r * 0.14);
      const stagger = r % 2 === 0 ? 0 : -40;
      let bx = left + stagger;
      let col = 0;
      while (bx < left + width) {
        const bw = 78 + ((r * 23 + col * 31) % 30);
        const clipL = Math.max(left, bx);
        const clipR = Math.min(left + width, bx + bw - 2);
        if (clipR - clipL > 4) {
          gfx.fillStyle(palette[(r + col) % palette.length], 0.94 * fade);
          gfx.fillRoundedRect(clipL, ry, clipR - clipL, rh, 3);
          gfx.lineStyle(1, 0x3b5253, 0.28 * fade);
          gfx.lineBetween(clipL + 2, ry + 1, clipR - 2, ry + 1);
          if ((r + col) % 4 === 0 && r < 2) {
            gfx.fillStyle(0x4d7c0f, 0.32 * fade);
            gfx.fillRect(clipL + 6, ry, Math.min(20, clipR - clipL - 8), 4);
          }
        }
        bx += bw;
        col += 1;
      }
    }
  }

  private dressHorizontalPlatformSurface(b: StoneBlockSpec): void {
    if (b.top >= 850) {
      const deckFrac = this.getDeckFrac(SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_moss_med", 0.126);
      this.trackObj(
        this.scene.add
          .image(b.left + b.width / 2, b.top, SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_moss_med")
          .setOrigin(0.5, deckFrac)
          .setDisplaySize(b.width + 12, 68)
          .setTint(0x749ea4)
          .setDepth(2.7)
      );
      return;
    }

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

    if (b.width <= 190 && b.height < 60 && b.top !== 385) {
      const frame =
        b.top === 648 || b.top === 632 || b.top === 524 || b.top === 498
          ? "plat_moss_small"
          : "plat_broken_stair";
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

  /**
   * Builds recessed rock-and-root waterfall fissures, animated multi-layer cascading water,
   * shimmering reflective pool water, splashes, submerged flora, and drifting cool mist.
   */
  private createIntegratedWaterfallsAndPools(
    waterZones: Array<{ x: number; y: number; width: number; height: number }>
  ): void {
    const w0 = waterZones[0] ?? { x: 592, y: 802, width: 258, height: 83 };

    const cascadeConfigs = [
      // Only the preserved West Cistern cascade remains (east water feature cleanly removed per Pass 04)
      { wz: w0, fallX: 662, sourceY: 582, width: 58, hasMist: true },
    ];

    for (const cfg of cascadeConfigs) {
      const surfaceY = cfg.wz.y + 4;
      const fallH = Math.max(120, surfaceY - cfg.sourceY + 6);

      // Recessed stone-and-root spout gorge hiding the stream origin cleanly behind overhanging moss lip
      const fissureGfx = this.trackObj(this.scene.add.graphics().setDepth(2.4));
      fissureGfx.fillStyle(0x051115, 0.95);
      fissureGfx.fillEllipse(cfg.fallX, cfg.sourceY + 6, cfg.width + 46, 46);
      fissureGfx.fillStyle(0x133640, 0.52);
      fissureGfx.fillEllipse(cfg.fallX, cfg.sourceY + 12, cfg.width + 20, 22);

      // Overhanging lip cap renders IN FRONT of stream top (depth 4.46..4.48 > stream 4.26..4.32)
      this.placeBottomLandmark(
        SHELTER_ASSET_KEYS.PLATFORM_TILES,
        "plat_stone_steps",
        cfg.fallX,
        cfg.sourceY + 10,
        cfg.width + 44,
        30,
        4.46,
        0.96,
        false,
        0x8ca9a2
      );
      this.placeBottomLandmark(
        SHELTER_ASSET_KEYS.DECORATIONS,
        "dec_moss_ledges",
        cfg.fallX,
        cfg.sourceY + 14,
        cfg.width + 52,
        34,
        4.48,
        0.92,
        false,
        0x8ca99a
      );

      // Animated multi-layer vertical silk water streams (continuous seamless TileSprites)
      const backVeil = this.scene.textures.exists(SH_WATER_BACK_KEY)
        ? this.trackObj(
            this.scene.add
              .tileSprite(cfg.fallX, cfg.sourceY + fallH / 2, cfg.width + 18, fallH, SH_WATER_BACK_KEY)
              .setTint(0x63b3ba)
              .setAlpha(0.42)
              .setDepth(2.38)
          )
        : null;

      const mainStream = this.scene.textures.exists(SH_WATER_CORE_KEY)
        ? this.trackObj(
            this.scene.add
              .tileSprite(cfg.fallX, cfg.sourceY + fallH / 2 + 4, cfg.width, fallH - 4, SH_WATER_CORE_KEY)
              .setTint(0x9be2e6)
              .setAlpha(0.68)
              .setDepth(4.26)
          )
        : null;

      const tendrilL = this.scene.textures.exists(SH_WATER_CORE_KEY)
        ? this.trackObj(
            this.scene.add
              .tileSprite(cfg.fallX - cfg.width * 0.28, cfg.sourceY + 26 + (fallH - 26) / 2, 24, fallH - 26, SH_WATER_CORE_KEY)
              .setTint(0x7ac8cc)
              .setAlpha(0.42)
              .setDepth(4.28)
          )
        : null;
      if (tendrilL) tendrilL.tilePositionY = 95;

      const tendrilR = this.scene.textures.exists(SH_WATER_CORE_KEY)
        ? this.trackObj(
            this.scene.add
              .tileSprite(cfg.fallX + cfg.width * 0.26, cfg.sourceY + 20 + (fallH - 20) / 2, 26, fallH - 20, SH_WATER_CORE_KEY)
              .setFlipX(true)
              .setTint(0x88d4d8)
              .setAlpha(0.44)
              .setDepth(4.28)
          )
        : null;
      if (tendrilR) tendrilR.tilePositionY = 180;

      const foamStream = this.scene.textures.exists(SH_WATER_FOAM_KEY)
        ? this.trackObj(
            this.scene.add
              .tileSprite(cfg.fallX, cfg.sourceY + 10 + (fallH - 10) / 2, cfg.width * 0.72, fallH - 10, SH_WATER_FOAM_KEY)
              .setTint(0xdcf6f8)
              .setAlpha(0.48)
              .setDepth(4.32)
          )
        : null;

      this.waterfalls.push({ backVeil, mainStream, tendrilL, tendrilR, foamStream });

      // Rich deep pool body + pre-baked scrolling surface wave TileSprite (zero per-frame Graphics redraws)
      const poolVol = this.trackObj(this.scene.add.graphics().setDepth(4.18));
      poolVol.fillGradientStyle(0x116b7b, 0x116b7b, 0x052832, 0x052832, 0.34, 0.34, 0.58, 0.58);
      poolVol.fillRect(cfg.wz.x + 2, surfaceY, cfg.wz.width - 4, cfg.wz.height - 4);

      this.ensurePoolWaveTexture();
      const waveSprite = this.trackObj(
        this.scene.add
          .tileSprite(cfg.wz.x + 4, surfaceY - 8, Math.max(16, cfg.wz.width - 8), 16, "sh-pool-wave-crest-v1")
          .setOrigin(0, 0)
          .setDepth(4.45)
      );
      this.poolSurfaces.push({
        sprite: waveSprite,
        x: cfg.wz.x,
        width: cfg.wz.width,
      });

      // Soft splash, ripples & cool pool mist skimming water surface
      const splash = this.trackObj(
        this.scene.add
          .image(cfg.fallX, surfaceY - 4, SHELTER_ASSET_KEYS.FX_SHEET, "fx_splash")
          .setDisplaySize(102, 46)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(0.42)
          .setDepth(4.56)
      );
      this.pulsingGlows.push({
        sprite: splash,
        baseAlpha: 0.28,
        ampAlpha: 0.16,
        baseScale: splash.scaleX,
        ampScale: splash.scaleX * 0.08,
        phase: cfg.fallX * 0.01,
        speed: 3.1,
      });

      const ripple = this.trackObj(
        this.scene.add
          .image(cfg.fallX + 12, surfaceY + 5, SHELTER_ASSET_KEYS.FX_SHEET, "fx_water_ripple")
          .setDisplaySize(165, 48)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(0.36)
          .setDepth(4.52)
      );
      this.pulsingGlows.push({
        sprite: ripple,
        baseAlpha: 0.24,
        ampAlpha: 0.14,
        baseScale: ripple.scaleX,
        ampScale: ripple.scaleX * 0.08,
        phase: 0.5,
        speed: 1.9,
      });

      if (cfg.hasMist && this.scene.textures.exists(SH_WATER_MIST_KEY)) {
        const mist = this.trackObj(
          this.scene.add
            .image(cfg.wz.x + cfg.wz.width * 0.45, surfaceY - 12, SH_WATER_MIST_KEY)
            .setDisplaySize(cfg.wz.width * 1.15, 70)
            .setAlpha(0.16)
            .setDepth(4.65)
        );
        this.mistRibbons.push({
          sprite: mist,
          minX: cfg.wz.x + 25,
          span: Math.max(120, cfg.wz.width - 50),
          speed: 12,
          phase: cfg.fallX * 0.02,
          baseAlpha: 0.16,
        });
      }

      // Submerged cyan flora & moss along wet pool edges
      if (this.scene.textures.exists(AWAKENING_ASSET_KEYS.TEMPLE_PACK)) {
        this.placeBottomLandmark(
          AWAKENING_ASSET_KEYS.TEMPLE_PACK,
          "awk_crystal_flora",
          cfg.wz.x + cfg.wz.width * 0.55,
          cfg.wz.y + cfg.wz.height - 2,
          76,
          68,
          3.2,
          0.78,
          cfg.fallX > 1500,
          0x7aeae2
        );
      }
      this.placeBottomLandmark(
        SHELTER_ASSET_KEYS.DECORATIONS,
        "dec_shrooms_cyan",
        cfg.wz.x + 42,
        cfg.wz.y + cfg.wz.height - 2,
        42,
        48,
        3.22,
        0.85,
        false,
        0x8ef7ee
      );
    }
  }

  private ensurePoolWaveTexture(): void {
    const key = "sh-pool-wave-crest-v1";
    if (this.scene.textures.exists(key)) return;
    const tex = this.scene.textures.createCanvas(key, 256, 16);
    if (!tex) return;
    const ctx = tex.getContext();
    ctx.clearRect(0, 0, 256, 16);
    const waveAt = (px: number) =>
      Math.sin((px / 256) * Math.PI * 4) * 2.1 + Math.cos((px / 256) * Math.PI * 8) * 1.0;

    ctx.strokeStyle = "rgba(45, 212, 191, 0.34)";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    for (let px = 0; px <= 256; px += 8) {
      const py = 8 + waveAt(px) + 1.5;
      if (px === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    ctx.strokeStyle = "rgba(165, 243, 252, 0.72)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let px = 0; px <= 256; px += 8) {
      const py = 8 + waveAt(px);
      if (px === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    tex.refresh();
  }

  private createShelterDecorations(
    worldWidth: number,
    waterZones: Array<{ x: number; y: number; width: number; height: number }>,
    echoNestPos: { x: number; y: number },
    npcPos: { x: number; y: number }
  ): void {
    // Pillars & weathered stone carvings matched carefully to elevation steps
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_broken_pillar", 2905, 764, 88, 200, 1.4, 0.88, true);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_rune_stone", 435, 783, 72, 76, 2.2, 0.92);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_rune_stone", 2960, 763, 72, 76, 2.2, 0.92);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_rooted_vase", 252, 562, 50, 62, 2.2, 0.9);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_rooted_vase", 990, 808, 52, 64, 2.2, 0.9);

    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_amber_crystal", 390, 562, 54, 58, 2.4, 0.92);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_amber_crystal", 2915, 367, 52, 56, 2.4, 0.92);

    const w0 = waterZones[0] ?? { x: 592, y: 802, width: 258 };
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_cyan_fern", 495, 783, 74, 70, 3.1, 0.92);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_cyan_fern", w0.x + w0.width + 24, 808, 74, 70, 3.1, 0.92, true);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_cyan_fern", 3175, 763, 78, 74, 3.1, 0.92, true);

    for (const m of [
      { frame: "dec_shrooms_amber", x: 195, y: 783, w: 50, h: 62 },
      { frame: "dec_shrooms_amber", x: 1655, y: 758, w: 50, h: 62 },
      { frame: "dec_shrooms_cyan", x: 1945, y: 758, w: 46, h: 56 },
      { frame: "dec_shrooms_cyan", x: 645, y: 562, w: 46, h: 56 },
      { frame: "dec_shrooms_cyan", x: 2860, y: 763, w: 50, h: 62 },
      { frame: "dec_shrooms_cyan", x: 2775, y: 367, w: 44, h: 56 },
    ]) {
      this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, m.frame, m.x, m.y, m.w, m.h, 3.1, 0.92);
    }

    for (const floorTuft of [
      { x: 210, y: 786 },
      { x: 435, y: 786 },
      { x: 960, y: 811 },
      { x: 1140, y: 811 },
      { x: 1410, y: 811 },
      { x: 1785, y: 761 },
      { x: 2110, y: 761 },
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

    // Swaying natural hanging ceiling vines across upper canopy arches
    for (let i = 0; i < 8; i += 1) {
      const hx = 220 + i * 425;
      const vine = this.trackObj(
        this.scene.add
          .image(hx, 84, SHELTER_ASSET_KEYS.DECORATIONS, "dec_hanging_vines")
          .setOrigin(0.5, 0)
          .setDisplaySize(134 + (i % 2) * 18, 114 + (i % 3) * 14)
          .setFlipX(i % 2 === 1)
          .setAlpha(0.84)
          .setDepth(2.46)
      );
      this.swayingSprites.push({
        sprite: vine,
        baseAngle: 0,
        ampDeg: 1.8,
        phase: i * 1.1,
        speed: 0.72,
      });
    }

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

    void worldWidth;
  }

  private createHangingSanctuaryLanterns(
    npcPos: { x: number; y: number },
    echoNestPos: { x: number; y: number }
  ): void {
    // Every hanging lantern attaches straight to an overhead stone platform underside or tree root bough
    const spots = [
      { x: 455, y: 586 },
      { x: npcPos.x - 210, y: 245 },
      { x: npcPos.x + 210, y: 245 },
      { x: echoNestPos.x - 365, y: 564 },
      { x: 1805, y: 668 },
      { x: 2345, y: 546 },
    ];
    const radialKey = this.scene.textures.exists("sh-shelter-soft-radial")
      ? "sh-shelter-soft-radial"
      : SHELTER_ASSET_KEYS.FX_SHEET;
    for (let i = 0; i < spots.length; i += 1) {
      const s = spots[i];
      const glow = this.trackObj(
        this.scene.add
          .image(s.x, s.y + 82, radialKey, radialKey === "sh-shelter-soft-radial" ? undefined : "fx_amber_orb")
          .setDisplaySize(195, 195)
          .setTint(0xfbbf24)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(0.16)
          .setDepth(3.6)
      );

      const rig = this.trackObj(this.scene.add.container(s.x, s.y).setDepth(4.5));
      const chain = this.scene.add.graphics();
      chain.lineStyle(2.2, 0x3b2c20, 0.95);
      chain.lineBetween(0, 0, 0, 28);

      const lanternSprite = this.scene.add
        .image(0, 24, SHELTER_ASSET_KEYS.DECORATIONS, "dec_lantern")
        .setOrigin(0.5, 0)
        .setDisplaySize(44, 56);

      rig.add([chain, lanternSprite]);
      this.lanternRigs.push({ container: rig, glow, phaseOffset: i * 1.1 });
    }
  }

  private createAmbientShelterEffects(
    worldWidth: number,
    waterZones: Array<{ x: number; y: number; width: number; height: number }>,
    echoNestPos: { x: number; y: number },
    npcPos: { x: number; y: number }
  ): void {
    const radialKey = this.scene.textures.exists("sh-shelter-soft-radial")
      ? "sh-shelter-soft-radial"
      : SHELTER_ASSET_KEYS.FX_SHEET;
    const amberOrbs = [
      { x: 145, y: 690, size: 240, alpha: 0.19, speed: 1.45 },
      { x: npcPos.x, y: npcPos.y - 60, size: 270, alpha: 0.16, speed: 1.3 },
      { x: 3090, y: 295, size: 225, alpha: 0.2, speed: 1.5 },
      { x: 3295, y: 675, size: 230, alpha: 0.18, speed: 1.4 },
    ];
    for (const o of amberOrbs) {
      const sprite = this.trackObj(
        this.scene.add
          .image(o.x, o.y, radialKey, radialKey === "sh-shelter-soft-radial" ? undefined : "fx_amber_orb")
          .setDisplaySize(o.size, o.size)
          .setTint(0xfbbf24)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(o.alpha)
          .setDepth(4.1)
      );
      this.pulsingGlows.push({
        sprite,
        baseAlpha: o.alpha * 0.78,
        ampAlpha: o.alpha * 0.28,
        baseScale: sprite.scaleX,
        ampScale: sprite.scaleX * 0.06,
        phase: Math.random() * Math.PI * 2,
        speed: o.speed,
      });
    }

    const w0 = waterZones[0] ?? { x: 592, y: 802, width: 258, height: 83 };
    const cyanOrbs = [
      { x: w0.x + w0.width * 0.5, y: w0.y + 8, size: 210, alpha: 0.16, speed: 1.4 },
      { x: echoNestPos.x, y: echoNestPos.y - 34, size: 235, alpha: 0.18, speed: 1.3 },
      { x: 1990, y: 715, size: 205, alpha: 0.16, speed: 1.4 },
      { x: 2580, y: 715, size: 195, alpha: 0.14, speed: 1.45 },
      { x: 2835, y: 310, size: 185, alpha: 0.14, speed: 1.6 },
    ];
    for (const c of cyanOrbs) {
      const sprite = this.trackObj(
        this.scene.add
          .image(c.x, c.y, radialKey, radialKey === "sh-shelter-soft-radial" ? undefined : "fx_cyan_orb")
          .setDisplaySize(c.size, c.size)
          .setTint(0x5eead4)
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

    const driftSpots = [
      { frame: "fx_amber_spores", x: 185, y: 690, w: 86, h: 86, vy: -7, minY: 440, resetY: 745, alpha: 0.3 },
      { frame: "fx_cyan_spores", x: echoNestPos.x - 45, y: 710, w: 94, h: 90, vy: -8, minY: 460, resetY: 745, alpha: 0.34 },
      { frame: "fx_cyan_spores", x: echoNestPos.x + 55, y: 720, w: 88, h: 84, vy: -6.5, minY: 470, resetY: 745, alpha: 0.3 },
      { frame: "fx_amber_spores", x: npcPos.x, y: npcPos.y - 30, w: 92, h: 90, vy: -6, minY: 260, resetY: npcPos.y - 10, alpha: 0.3 },
      { frame: "fx_wisp", x: 660, y: 675, w: 72, h: 108, vy: -5.5, minY: 410, resetY: 735, alpha: 0.22 },
      { frame: "fx_cyan_spores", x: 1880, y: 685, w: 96, h: 90, vy: -6.5, minY: 440, resetY: 740, alpha: 0.28 },
      { frame: "fx_dust", x: 2040, y: 645, w: 120, h: 105, vy: -3.2, minY: 380, resetY: 740, alpha: 0.16 },
      { frame: "fx_cyan_spores", x: 2525, y: 455, w: 90, h: 88, vy: -7.5, minY: 225, resetY: 500, alpha: 0.28 },
      { frame: "fx_amber_spores", x: 3090, y: 305, w: 88, h: 86, vy: -7.5, minY: 160, resetY: 345, alpha: 0.28 },
      { frame: "fx_amber_spores", x: 3260, y: 705, w: 88, h: 86, vy: -7.5, minY: 440, resetY: 745, alpha: 0.26 },
      { frame: "fx_leaves", x: 2850, y: 205, w: 68, h: 94, vy: 11, minY: 745, resetY: 150, alpha: 0.4 },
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

  private createForegroundEdgeFraming(worldWidth: number, worldHeight: number): void {
    this.trackObj(
      this.scene.add
        .image(-12, 0, SHELTER_ASSET_KEYS.FG_ROOTS)
        .setOrigin(0, 0)
        .setCrop(0, 0, 820, 560)
        .setDisplaySize(320, 220)
        .setScrollFactor(0.08, 0.08)
        .setAlpha(0.68)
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
        .setAlpha(0.68)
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

    void worldHeight;
  }

  private buildMinimalFallback(
    worldWidth: number,
    worldHeight: number,
    blocks: StoneBlockSpec[],
    climbZones: Array<{ x: number; y: number; width: number; height: number }>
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
  }
}
