import Phaser from "phaser";
import {
  SHELTER_ASSET_KEYS,
  prepareShelterTextures,
} from "./ShelterAssetManifest";
import {
  HOLLOW_BLOOM_ASSET_KEYS,
  registerHollowBloomAtlasFrames,
} from "./HollowBloomAssetManifest";
import type { RectBounds, RoomBlueprint } from "./LevelTypes";
import type { StoneBlockSpec } from "./AwakeningArtLayer";

type LanternRig = {
  container: Phaser.GameObjects.Container;
  glow: Phaser.GameObjects.Arc;
  phaseOffset: number;
};

type PulsingGlow = {
  sprite: Phaser.GameObjects.GameObject & {
    setAlpha: (v: number) => unknown;
    setScale: (x: number, y?: number) => unknown;
  };
  baseAlpha: number;
  ampAlpha: number;
  baseScaleX: number;
  baseScaleY: number;
  ampScale: number;
  phase: number;
  speed: number;
};

type SwayingFlora = {
  sprite: Phaser.GameObjects.Image | Phaser.GameObjects.Container;
  baseAngle: number;
  ampAngle: number;
  phase: number;
  speed: number;
};

type SpinningGear = {
  sprite: Phaser.GameObjects.Image;
  speedDegPerSec: number;
};

type DriftingSpore = {
  sprite: Phaser.GameObjects.Arc;
  baseX: number;
  vy: number;
  phase: number;
  speed: number;
  baseAlpha: number;
  ampAlpha: number;
  minY: number;
  maxY: number;
  resetY: number;
  bobX: number;
};

const HB_WATER_FLOW_KEY = "hb-waterfall-flow-v2";
const HB_WATER_STREAK_KEY = "hb-waterfall-streak-v2";
const HB_WATER_SHIMMER_KEY = "hb-water-shimmer-v2";
const HB_VOLUMETRIC_RAY_KEY = "hb-volumetric-ray-v1";

export class HollowBloomArtLayer {
  private readonly scene: Phaser.Scene;
  private readonly createdObjects: Phaser.GameObjects.GameObject[] = [];
  private readonly staticGraphicsToBake: Phaser.GameObjects.Graphics[] = [];
  private readonly waterSurfaces: Array<{ sprite: Phaser.GameObjects.TileSprite; vx: number; baseY: number; x: number; width: number }> = [];
  private readonly waterfallFlows: Array<{ sprite: Phaser.GameObjects.TileSprite; vy: number; x: number }> = [];
  private readonly lanternRigs: LanternRig[] = [];
  private readonly pulsingGlows: PulsingGlow[] = [];
  private readonly swayingFlora: SwayingFlora[] = [];
  private readonly spinningGears: SpinningGear[] = [];
  private readonly driftingSpores: DriftingSpore[] = [];
  private arenaDomeGlow: Phaser.GameObjects.Ellipse | null = null;
  private arenaLotus: Phaser.GameObjects.Image | null = null;
  private arenaHeartGlow: Phaser.GameObjects.Arc | null = null;
  private arenaRuneRing: Phaser.GameObjects.Ellipse | null = null;
  private arenaCorruptMode: "dormant" | "active" | "purified" = "dormant";
  private arenaPhase: 1 | 2 | 3 = 1;
  private animPhase = 0;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  private track<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.createdObjects.push(obj);
    return obj;
  }

  build(blueprint: RoomBlueprint): void {
    const shelterReady = prepareShelterTextures(this.scene);
    const bloomReady = registerHollowBloomAtlasFrames(this.scene);
    this.ensureProceduralTextures();

    const { worldWidth, worldHeight, colliders, climbZones, waterZones, hazards } = blueprint;

    this.createParallaxBackdrop(worldWidth, worldHeight, shelterReady);
    this.createMonumentalFungalForest(worldWidth, worldHeight, bloomReady, shelterReady);
    this.createArchitecturalSupports(colliders, bloomReady);
    if (bloomReady && this.scene.textures.exists(HOLLOW_BLOOM_ASSET_KEYS.GREENHOUSE)) {
      this.createAncientGreenhouseCenterpiece(bloomReady);
    }
    this.createBloomwardenArenaDome(bloomReady, shelterReady);
    this.createWaterfallsAndPools(waterZones, shelterReady, bloomReady);
    this.createClimbableVinesAndBrackets(climbZones, colliders, bloomReady, shelterReady);
    this.createTerrainMasonry(colliders, bloomReady, shelterReady);
    this.createGardenLandmarksAndBanners(bloomReady, shelterReady);
    this.createThornHazards(hazards, bloomReady);
    this.createAmbientSporesPetalsAndLanterns(worldWidth, worldHeight, shelterReady);
    this.createForegroundFraming(worldWidth, worldHeight, shelterReady, bloomReady);
    this.bakeStaticGraphicsToRenderTextures(worldWidth, worldHeight);
  }

  update(deltaMs: number): void {
    const dt = Math.min(deltaMs, 50) / 1000;
    this.animPhase += dt * 1.4;

    const cam = this.scene.cameras.main;
    const viewL = cam.scrollX - 320;
    const viewR = cam.scrollX + cam.width + 320;

    for (const wf of this.waterfallFlows) {
      if (wf.x + 140 < viewL || wf.x - 140 > viewR) continue;
      wf.sprite.tilePositionY -= wf.vy * dt;
    }
    for (let i = 0; i < this.waterSurfaces.length; i += 1) {
      const ws = this.waterSurfaces[i];
      if (ws.x + ws.width < viewL || ws.x > viewR) continue;
      ws.sprite.tilePositionX += ws.vx * dt;
      ws.sprite.y = ws.baseY + Math.sin(this.animPhase * 1.35 + i * 1.4) * 1.2;
    }
    for (const l of this.lanternRigs) {
      if (l.container.x + 120 < viewL || l.container.x - 120 > viewR) continue;
      l.container.setAngle(Math.sin(this.animPhase * 0.78 + l.phaseOffset) * 2.1);
      l.glow.setAlpha(0.16 + 0.05 * Math.sin(this.animPhase * 2.0 + l.phaseOffset));
    }
    for (const sw of this.swayingFlora) {
      if (sw.sprite.x + 220 < viewL || sw.sprite.x - 220 > viewR) continue;
      sw.sprite.setAngle(sw.baseAngle + Math.sin(this.animPhase * sw.speed + sw.phase) * sw.ampAngle);
    }
    for (const g of this.spinningGears) {
      if (g.sprite.x + 180 < viewL || g.sprite.x - 180 > viewR) continue;
      g.sprite.angle += g.speedDegPerSec * dt;
    }
    for (const p of this.pulsingGlows) {
      p.phase += dt * p.speed;
      const px = (p.sprite as unknown as { x?: number }).x ?? 0;
      if (px + 340 < viewL || px - 340 > viewR) continue;
      const s = 0.5 + 0.5 * Math.sin(p.phase);
      p.sprite.setAlpha(p.baseAlpha + p.ampAlpha * s);
      p.sprite.setScale(
        p.baseScaleX * (1 + p.ampScale * s),
        p.baseScaleY * (1 + p.ampScale * s)
      );
    }
    for (const sp of this.driftingSpores) {
      sp.phase += dt * sp.speed;
      if (sp.baseX + 60 < viewL || sp.baseX - 60 > viewR) continue;
      sp.sprite.x = sp.baseX + sp.bobX * Math.sin(sp.phase * 0.85);
      sp.sprite.y += sp.vy * dt;
      sp.sprite.setAlpha(sp.baseAlpha + sp.ampAlpha * (0.5 + 0.5 * Math.sin(sp.phase)));
      if (sp.vy < 0 && sp.sprite.y < sp.minY) {
        sp.sprite.y = sp.resetY;
      } else if (sp.vy > 0 && sp.sprite.y > sp.maxY) {
        sp.sprite.y = sp.resetY;
      }
    }
  }

  private bakeStaticGraphicsToRenderTextures(worldWidth: number, worldHeight: number): void {
    if (this.staticGraphicsToBake.length === 0) return;
    const chunkW = 2048;
    const byDepth = new Map<number, Phaser.GameObjects.Graphics[]>();
    for (const g of this.staticGraphicsToBake) {
      const d = g.depth;
      let list = byDepth.get(d);
      if (!list) {
        list = [];
        byDepth.set(d, list);
      }
      list.push(g);
    }
    for (const [depth, list] of byDepth.entries()) {
      for (let cx = 0; cx < worldWidth; cx += chunkW) {
        const w = Math.min(chunkW, worldWidth - cx);
        const rt = this.track(
          this.scene.add.renderTexture(cx, 0, w, worldHeight).setOrigin(0, 0).setDepth(depth)
        );
        rt.beginDraw();
        for (const g of list) {
          rt.batchDraw(g, g.x - cx, g.y);
        }
        rt.endDraw();
      }
      for (const g of list) {
        g.destroy();
      }
    }
    this.staticGraphicsToBake.length = 0;
  }

  destroy(): void {
    for (const obj of this.createdObjects) {
      obj.destroy();
    }
    this.createdObjects.length = 0;
    this.staticGraphicsToBake.length = 0;
    this.waterSurfaces.length = 0;
    this.waterfallFlows.length = 0;
    this.lanternRigs.length = 0;
    this.pulsingGlows.length = 0;
    this.swayingFlora.length = 0;
    this.spinningGears.length = 0;
    this.driftingSpores.length = 0;
  }

  private ensureProceduralTextures(): void {
    if (!this.scene.textures.exists(HB_WATER_FLOW_KEY)) {
      const tex = this.scene.textures.createCanvas(HB_WATER_FLOW_KEY, 128, 256);
      if (tex) {
        const ctx = tex.getContext();
        const bg = ctx.createLinearGradient(0, 0, 128, 0);
        bg.addColorStop(0, "rgba(18, 95, 130, 0.02)");
        bg.addColorStop(0.2, "rgba(56, 218, 245, 0.34)");
        bg.addColorStop(0.5, "rgba(186, 246, 255, 0.56)");
        bg.addColorStop(0.8, "rgba(56, 218, 245, 0.34)");
        bg.addColorStop(1, "rgba(18, 95, 130, 0.02)");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, 128, 256);
        for (let i = 0; i < 18; i += 1) {
          const sx = 14 + ((i * 29) % 98);
          const sy = (i * 37) % 256;
          ctx.strokeStyle = i % 3 === 0 ? "rgba(240, 253, 255, 0.65)" : "rgba(125, 211, 252, 0.36)";
          ctx.lineWidth = i % 2 === 0 ? 3 : 1.6;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.bezierCurveTo(sx + 4, sy + 20, sx - 4, sy + 42, sx, sy + 64);
          ctx.stroke();
        }
        tex.refresh();
      }
    }

    if (!this.scene.textures.exists(HB_WATER_STREAK_KEY)) {
      const tex = this.scene.textures.createCanvas(HB_WATER_STREAK_KEY, 96, 256);
      if (tex) {
        const ctx = tex.getContext();
        for (let i = 0; i < 14; i += 1) {
          const sx = 12 + ((i * 21) % 72);
          const sy = (i * 41) % 256;
          ctx.strokeStyle = "rgba(255, 255, 255, 0.52)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx, sy + 36);
          ctx.stroke();
        }
        tex.refresh();
      }
    }

    if (!this.scene.textures.exists(HB_WATER_SHIMMER_KEY)) {
      const tex = this.scene.textures.createCanvas(HB_WATER_SHIMMER_KEY, 256, 48);
      if (tex) {
        const ctx = tex.getContext();
        const g = ctx.createLinearGradient(0, 0, 0, 48);
        g.addColorStop(0, "rgba(165, 243, 252, 0.68)");
        g.addColorStop(0.32, "rgba(56, 189, 248, 0.28)");
        g.addColorStop(1, "rgba(12, 34, 62, 0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 256, 48);
        for (let x = 0; x < 256; x += 28) {
          ctx.fillStyle = "rgba(255, 250, 255, 0.45)";
          ctx.fillRect(x, 2, 12, 2);
          ctx.fillStyle = "rgba(232, 121, 249, 0.35)";
          ctx.fillRect(x + 10, 6, 8, 2);
        }
        tex.refresh();
      }
    }

    if (!this.scene.textures.exists(HB_VOLUMETRIC_RAY_KEY)) {
      const tex = this.scene.textures.createCanvas(HB_VOLUMETRIC_RAY_KEY, 160, 512);
      if (tex) {
        const ctx = tex.getContext();
        const g = ctx.createLinearGradient(80, 0, 80, 512);
        g.addColorStop(0, "rgba(186, 230, 253, 0.36)");
        g.addColorStop(0.55, "rgba(192, 132, 252, 0.14)");
        g.addColorStop(1, "rgba(15, 23, 42, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(45, 0);
        ctx.lineTo(115, 0);
        ctx.lineTo(158, 512);
        ctx.lineTo(2, 512);
        ctx.closePath();
        ctx.fill();
        tex.refresh();
      }
    }
  }

  private createParallaxBackdrop(
    worldWidth: number,
    worldHeight: number,
    shelterReady: boolean
  ): void {
    this.track(
      this.scene.add
        .rectangle(worldWidth / 2, worldHeight / 2, worldWidth + 500, worldHeight + 500, 0x06081a)
        .setDepth(-14)
    );

    if (this.scene.textures.exists(HOLLOW_BLOOM_ASSET_KEYS.BG_FAR)) {
      const farTile = this.track(
        this.scene.add
          .tileSprite(0, 0, worldWidth, Math.max(1200, worldHeight), HOLLOW_BLOOM_ASSET_KEYS.BG_FAR)
          .setOrigin(0, 0)
          .setScrollFactor(0.22, 0.20)
          .setAlpha(0.95)
          .setDepth(-12)
      );
      farTile.tileScaleX = 1.04;
      farTile.tileScaleY = 1.08;
    }

    if (shelterReady && this.scene.textures.exists(SHELTER_ASSET_KEYS.BG_MID)) {
      this.track(
        this.scene.add
          .tileSprite(0, 110, worldWidth, 1280, SHELTER_ASSET_KEYS.BG_MID)
          .setOrigin(0, 0)
          .setScrollFactor(0.42, 0.38)
          .setTint(0x4b4286)
          .setAlpha(0.28)
          .setDepth(-10)
      );
    }

    // Diagonal canopy light beams across cavern vista
    for (const [rx, tint, ang, sx] of [
      [620, 0x67e8f9, -12, 1.3],
      [1480, 0xa5f3fc, -9, 1.5],
      [2160, 0xe879f9, -14, 1.2],
      [3015, 0x67e8f9, -8, 1.6],
      [3920, 0xd8b4fe, -11, 1.2],
      [5175, 0xf472b6, 0, 2.2],
    ] as Array<[number, number, number, number]>) {
      this.track(
        this.scene.add
          .image(rx, 40, HB_VOLUMETRIC_RAY_KEY)
          .setOrigin(0.5, 0)
          .setDisplaySize(220 * sx, 860)
          .setAngle(ang)
          .setTint(tint)
          .setAlpha(0.22)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(-8.6)
      );
    }
  }

  private createMonumentalFungalForest(
    worldWidth: number,
    _worldHeight: number,
    bloomReady: boolean,
    shelterReady: boolean
  ): void {
    if (!bloomReady) return;

    // Varied depth-graded giant mushrooms (parasol + bell + clusters) — asymmetric spacing, different tints & scales
    const giants: Array<{
      x: number;
      y: number;
      frame: string;
      w: number;
      h: number;
      flipX?: boolean;
      tint?: number;
      alpha: number;
      depth: number;
    }> = [
      { x: 460, y: 270, frame: "hb_mush_giant_A", w: 500, h: 500, tint: 0xd1b3ff, alpha: 0.62, depth: -7.5 },
      { x: 1090, y: 265, frame: "hb_mush_giant_B", w: 460, h: 540, tint: 0xbfe3ff, alpha: 0.72, depth: -7.1 },
      { x: 1710, y: 185, frame: "hb_mush_giant_A", w: 640, h: 640, flipX: true, alpha: 0.88, depth: -6.7 },
      { x: 2240, y: 245, frame: "hb_mush_giant_B", w: 470, h: 550, tint: 0xd8c2ff, alpha: 0.76, depth: -7.0 },
      { x: 2680, y: 230, frame: "hb_mush_giant_B", w: 430, h: 500, flipX: true, tint: 0xaec8ff, alpha: 0.56, depth: -7.6 },
      { x: 3390, y: 215, frame: "hb_mush_giant_A", w: 520, h: 520, tint: 0xe3b8ff, alpha: 0.74, depth: -7.1 },
      { x: 3910, y: 255, frame: "hb_mush_giant_B", w: 440, h: 515, alpha: 0.70, depth: -7.3 },
      // Far perimeter Arena silhouettes preserving open center
      { x: 4390, y: 285, frame: "hb_mush_giant_B", w: 480, h: 550, tint: 0xc5b8ff, alpha: 0.66, depth: -7.1 },
      { x: 5910, y: 260, frame: "hb_mush_giant_A", w: 520, h: 520, flipX: true, tint: 0xd9a8ff, alpha: 0.68, depth: -7.0 },
    ];

    for (const m of giants) {
      const sp = this.track(
        this.scene.add
          .image(m.x, m.y, HOLLOW_BLOOM_ASSET_KEYS.MUSH_PROPS, m.frame)
          .setOrigin(0.5, 0.35)
          .setDisplaySize(m.w, m.h)
          .setFlipX(Boolean(m.flipX))
          .setAlpha(m.alpha)
          .setDepth(m.depth)
      );
      if (m.tint) sp.setTint(m.tint);
      this.pulsingGlows.push({
        sprite: sp,
        baseAlpha: m.alpha * 0.94,
        ampAlpha: 0.06,
        baseScaleX: sp.scaleX,
        baseScaleY: sp.scaleY,
        ampScale: 0.01,
        phase: m.x * 0.004,
        speed: 1.0,
      });
    }

    // Overarching cavern ceiling boughs + non-climbable hanging flower clusters anchored directly to roof
    for (let x = 280; x < worldWidth - 220; x += 480) {
      if (x > 4620 && x < 5720) continue; // Keep arena dome clear overhead
      const flip = ((x / 480) | 0) % 2 === 1;
      this.track(
        this.scene.add
          .image(x, 36, HOLLOW_BLOOM_ASSET_KEYS.ARCH, "hb_root_canopy_bough")
          .setOrigin(0.5, 0)
          .setDisplaySize(460, 210)
          .setFlipX(flip)
          .setAlpha(0.88)
          .setDepth(-4.8)
      );
      const bell = this.track(
        this.scene.add
          .image(x + (flip ? -40 : 40), 52, HOLLOW_BLOOM_ASSET_KEYS.ARCH, "hb_hanging_bell_flora")
          .setOrigin(0.5, 0)
          .setDisplaySize(195, 170)
          .setFlipX(!flip)
          .setAlpha(0.84)
          .setDepth(-4.5)
      );
      this.swayingFlora.push({
        sprite: bell,
        baseAngle: 0,
        ampAngle: 1.8,
        phase: x * 0.008,
        speed: 0.9,
      });
    }

    if (shelterReady && this.scene.textures.exists(SHELTER_ASSET_KEYS.LANDMARKS)) {
      for (const p of [
        { x: 64, y: 780, glow: 0x38bdf8 },
        { x: 68, y: 380, glow: 0xfbbf24 },
        { x: 6045, y: 920, glow: 0x38bdf8 },
      ]) {
        this.track(
          this.scene.add
            .ellipse(p.x, p.y - 72, 92, 140, p.glow, 0.24)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setDepth(2.8)
        );
        this.track(
          this.scene.add
            .image(p.x, p.y + 4, SHELTER_ASSET_KEYS.LANDMARKS, "landmark_stone_arch")
            .setOrigin(0.5, 1)
            .setDisplaySize(134, 188)
            .setTint(0x7c8cc4)
            .setAlpha(0.96)
            .setDepth(2.9)
        );
      }
    }
  }

  private createArchitecturalSupports(
    colliders: StoneBlockSpec[],
    bloomReady: boolean
  ): void {
    if (!bloomReady) return;

    // Ground elevated stone terraces onto viaduct arch supports & root buttresses (no floating slabs!)
    const supportSpots: Array<{ x: number; topY: number; w: number; h: number }> = [
      { x: 1095, topY: 716, w: 235, h: 380 }, // Pier Left -> Pool C1
      { x: 1705, topY: 686, w: 265, h: 410 }, // Waterfall Grotto Ledge
      { x: 2175, topY: 748, w: 270, h: 348 }, // Mid Tower underpasses
      { x: 2540, topY: 776, w: 230, h: 320 }, // Step Ruin -> Greenhouse
      { x: 3025, topY: 594, w: 540, h: 205 }, // Upper Conservatory -> Lower Crypt
      { x: 3040, topY: 810, w: 480, h: 285 }, // Lower Crypt -> Spore Depths pool floor
      { x: 3635, topY: 760, w: 185, h: 170 }, // East step down -> Approach floor
      { x: 2160, topY: 1238, w: 195, h: 128 }, // Spore Depths West Sunken Ruin -> seabed
      { x: 2895, topY: 1258, w: 205, h: 108 }, // Spore Depths East Sunken Ruin -> seabed
      { x: 4330, topY: 762, w: 195, h: 162 }, // Arena West Flank support
      { x: 5880, topY: 762, w: 195, h: 162 }, // Arena East Flank support
    ];

    for (const s of supportSpots) {
      this.track(
        this.scene.add
          .image(s.x, s.topY, HOLLOW_BLOOM_ASSET_KEYS.ARCH, "hb_arch_support")
          .setOrigin(0.5, 0)
          .setDisplaySize(s.w, s.h)
          .setAlpha(0.92)
          .setDepth(-1.6)
      );
    }

    // Wrap root massifs organically into corners, steps & cavern cliffs
    for (const r of [
      { x: 290, y: 786, w: 260, h: 155, flip: false },
      { x: 645, y: 735, w: 220, h: 145, flip: true },
      { x: 910, y: 690, w: 210, h: 150, flip: false },
      { x: 2680, y: 568, w: 210, h: 135, flip: true },
      { x: 3440, y: 568, w: 190, h: 130, flip: false },
      { x: 3615, y: 926, w: 240, h: 145, flip: false },
      { x: 4235, y: 926, w: 250, h: 155, flip: true },
      { x: 5960, y: 926, w: 250, h: 155, flip: false },
    ]) {
      this.track(
        this.scene.add
          .image(r.x, r.y, HOLLOW_BLOOM_ASSET_KEYS.ARCH, "hb_root_wrap_left")
          .setOrigin(0.5, 1)
          .setDisplaySize(r.w, r.h)
          .setFlipX(r.flip)
          .setAlpha(0.92)
          .setDepth(-1.25)
      );
    }

    // Attach bracket shelf fungi ONLY flush onto solid vertical rock cliff faces & pillars
    for (const sh of [
      { x: 522, y: 745, flip: false, scale: 0.34 },
      { x: 922, y: 840, flip: false, scale: 0.42 },
      { x: 2665, y: 455, flip: true, scale: 0.36 },
      { x: 3390, y: 470, flip: false, scale: 0.36 },
      { x: 4265, y: 690, flip: false, scale: 0.45 },
      { x: 6118, y: 680, flip: true, scale: 0.45 },
    ]) {
      this.track(
        this.scene.add
          .image(sh.x, sh.y, HOLLOW_BLOOM_ASSET_KEYS.MUSH_PROPS, "hb_mush_shelf")
          .setOrigin(sh.flip ? 0.85 : 0.15, 0.5)
          .setDisplaySize(320 * sh.scale, 200 * sh.scale)
          .setFlipX(sh.flip)
          .setAlpha(0.94)
          .setDepth(-1.1)
      );
    }

    // Anchor Alcove [3622..4040] visually up to cavern vault + bioluminescent secret aura
    for (const px of [3645, 4015]) {
      this.track(
        this.scene.add
          .image(px, 344, HOLLOW_BLOOM_ASSET_KEYS.MUSH_PROPS, "hb_pillar_mossy")
          .setOrigin(0.5, 1)
          .setDisplaySize(90, 310)
          .setAlpha(0.82)
          .setDepth(-2.5)
      );
    }
    const alcoveGlow = this.track(
      this.scene.add
        .ellipse(3910, 265, 220, 140, 0xe879f9, 0.16)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(-1.2)
    );
    this.pulsingGlows.push({
      sprite: alcoveGlow,
      baseAlpha: 0.12,
      ampAlpha: 0.08,
      baseScaleX: 0.96,
      baseScaleY: 0.96,
      ampScale: 0.05,
      phase: 0.4,
      speed: 1.4,
    });
    const alcoveLotus = this.track(
      this.scene.add
        .image(3865, 342, HOLLOW_BLOOM_ASSET_KEYS.MUSH_PROPS, "hb_lotus_small")
        .setOrigin(0.5, 1)
        .setDisplaySize(78, 86)
        .setAlpha(0.92)
        .setDepth(-0.4)
    );
    this.swayingFlora.push({
      sprite: alcoveLotus,
      baseAngle: 0,
      ampAngle: 2.4,
      phase: 1.7,
      speed: 1.1,
    });
    void colliders;
  }

  private createAncientGreenhouseCenterpiece(bloomReady: boolean): void {
    const gh = this.track(
      this.scene.add
        .image(3025, 578, HOLLOW_BLOOM_ASSET_KEYS.GREENHOUSE)
        .setOrigin(0.5, 1)
        .setDisplaySize(820, 656)
        .setAlpha(0.98)
        .setDepth(-3.0)
    );
    const glow = this.track(
      this.scene.add
        .ellipse(3025, 365, 540, 320, 0x67e8f9, 0.14)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(-3.4)
    );
    this.pulsingGlows.push({
      sprite: glow,
      baseAlpha: 0.10,
      ampAlpha: 0.06,
      baseScaleX: 1,
      baseScaleY: 1,
      ampScale: 0.04,
      phase: 0.6,
      speed: 1.2,
    });
    void gh;

    if (bloomReady) {
      for (const px of [2665, 3390]) {
        this.track(
          this.scene.add
            .image(px, 572, HOLLOW_BLOOM_ASSET_KEYS.MUSH_PROPS, "hb_pillar_mossy")
            .setOrigin(0.5, 1)
            .setDisplaySize(124, 380)
            .setDepth(-2.4)
        );
      }
      // Conservatory overhanging ceiling root crown
      this.track(
        this.scene.add
          .image(3025, 185, HOLLOW_BLOOM_ASSET_KEYS.ARCH, "hb_root_canopy_bough")
          .setOrigin(0.5, 0.5)
          .setDisplaySize(680, 260)
          .setAlpha(0.86)
          .setDepth(-2.6)
      );
    }
  }

  private createBloomwardenArenaDome(
    bloomReady: boolean,
    shelterReady: boolean
  ): void {
    const arenaCenterX = 5175;
    const domeGlow = this.track(
      this.scene.add
        .ellipse(arenaCenterX, 645, 1280, 620, 0xc026d3, 0.11)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(-6.4)
    );
    this.arenaDomeGlow = domeGlow;
    this.pulsingGlows.push({
      sprite: domeGlow,
      baseAlpha: 0.09,
      ampAlpha: 0.05,
      baseScaleX: 1,
      baseScaleY: 1,
      ampScale: 0.025,
      phase: 1.2,
      speed: 0.85,
    });

    // Cathedral background arches behind perimeter wings (clear center battlefield!)
    if (bloomReady) {
      for (const wx of [4440, 5910]) {
        this.track(
          this.scene.add
            .image(wx, 922, HOLLOW_BLOOM_ASSET_KEYS.ARCH, "hb_ruin_wall_arch")
            .setOrigin(0.5, 1)
            .setDisplaySize(540, 460)
            .setAlpha(0.68)
            .setDepth(-4.0)
        );
      }
    }

    if (bloomReady && this.scene.textures.exists(HOLLOW_BLOOM_ASSET_KEYS.ARENA_LOTUS)) {
      const lotus = this.track(
        this.scene.add
          .image(arenaCenterX, 926, HOLLOW_BLOOM_ASSET_KEYS.ARENA_LOTUS)
          .setOrigin(0.5, 1)
          .setDisplaySize(830, 562)
          .setAlpha(0.98)
          .setDepth(-2.8)
      );
      this.arenaLotus = lotus;
      const heartGlow = this.track(
        this.scene.add
          .circle(arenaCenterX, 710, 120, 0xf472b6, 0.18)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(-2.7)
      );
      this.arenaHeartGlow = heartGlow;
      this.pulsingGlows.push({
        sprite: heartGlow,
        baseAlpha: 0.14,
        ampAlpha: 0.10,
        baseScaleX: 0.96,
        baseScaleY: 0.96,
        ampScale: 0.08,
        phase: 0,
        speed: 1.5,
      });
      void lotus;
    }

    // Perimeter columns, ceremonial approach pillars, banners, and dormant lotus rune rings
    if (bloomReady) {
      for (const px of [4055, 4265, 6118]) {
        this.track(
          this.scene.add
            .image(px, 924, HOLLOW_BLOOM_ASSET_KEYS.MUSH_PROPS, "hb_pillar_mossy")
            .setOrigin(0.5, 1)
            .setDisplaySize(145, 520)
            .setDepth(-2.5)
        );
      }
      const runeRing = this.track(
        this.scene.add
          .ellipse(arenaCenterX, 916, 460, 26, 0xf472b6, 0.24)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(-1.2)
      );
      this.arenaRuneRing = runeRing;
      this.pulsingGlows.push({
        sprite: runeRing,
        baseAlpha: 0.18,
        ampAlpha: 0.12,
        baseScaleX: 0.96,
        baseScaleY: 1,
        ampScale: 0.04,
        phase: 0.9,
        speed: 1.1,
      });
      for (const bx of [4375, 5960]) {
        this.track(
          this.scene.add
            .image(bx, 240, HOLLOW_BLOOM_ASSET_KEYS.MUSH_PROPS, "hb_banner_violet")
            .setOrigin(0.5, 0)
            .setDisplaySize(108, 255)
            .setAlpha(0.9)
            .setDepth(-2.4)
        );
      }
    }

    if (shelterReady && this.scene.textures.exists(SHELTER_ASSET_KEYS.DECORATIONS)) {
      for (const lx of [4330, 6000]) {
        this.addHangingLantern(lx, 565, 72, lx * 0.01);
      }
    }
  }

  public setArenaCorruptedState(
    mode: "dormant" | "active" | "purified",
    phase: 1 | 2 | 3 = 1
  ): void {
    if (this.arenaCorruptMode === mode && this.arenaPhase === phase) {
      return;
    }
    this.arenaCorruptMode = mode;
    this.arenaPhase = phase;
    if (mode === "active") {
      const crimson = phase === 3 ? 0xef4444 : 0xdc2626;
      this.arenaDomeGlow?.setFillStyle(crimson, phase === 3 ? 0.2 : 0.15);
      this.arenaHeartGlow?.setFillStyle(crimson, phase === 3 ? 0.36 : 0.26);
      this.arenaRuneRing?.setFillStyle(0xf87171, phase === 3 ? 0.48 : 0.34);
      this.arenaLotus?.setTint(phase === 3 ? 0xffb4b4 : 0xffd1d1);
    } else if (mode === "purified") {
      this.arenaDomeGlow?.setFillStyle(0x38bdf8, 0.14);
      this.arenaHeartGlow?.setFillStyle(0x67e8f9, 0.26);
      this.arenaRuneRing?.setFillStyle(0xa5f3fc, 0.34);
      this.arenaLotus?.clearTint();
    } else {
      this.arenaDomeGlow?.setFillStyle(0xc026d3, 0.11);
      this.arenaHeartGlow?.setFillStyle(0xf472b6, 0.18);
      this.arenaRuneRing?.setFillStyle(0xf472b6, 0.24);
      this.arenaLotus?.clearTint();
    }
  }

  private createWaterfallsAndPools(
    waterZones: RectBounds[],
    shelterReady: boolean,
    bloomReady: boolean
  ): void {
    // 1. NATURAL CEILING WATERFALLS pouring from rocky cave fissures high in the canopy
    const cascades = [
      { x: 1475, spoutY: 34, bottomY: 1360, width: 134 },
      { x: 2475, spoutY: 34, bottomY: 1360, width: 88 },
      { x: 3520, spoutY: 34, bottomY: 1360, width: 80 },
    ];

    for (const wf of cascades) {
      // Natural cave-ceiling rock fissure & overhanging root framing at y ≈ 0..56
      const fissureGfx = this.scene.add.graphics().setDepth(-1.05);
      this.staticGraphicsToBake.push(fissureGfx);
      fissureGfx.fillStyle(0x070a1b, 0.96);
      fissureGfx.fillEllipse(wf.x, wf.spoutY + 6, wf.width * 1.35, 36);
      fissureGfx.fillStyle(0x1b2442, 0.92);
      fissureGfx.fillEllipse(wf.x - wf.width * 0.48, wf.spoutY + 4, wf.width * 0.65, 32);
      fissureGfx.fillEllipse(wf.x + wf.width * 0.48, wf.spoutY + 4, wf.width * 0.65, 32);
      // Soft cyan bioluminescent mist inside the fissure mouth
      const fissureGlow = this.track(
        this.scene.add
          .ellipse(wf.x, wf.spoutY + 14, wf.width * 1.1, 28, 0x67e8f9, 0.28)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(-1.0)
      );
      this.pulsingGlows.push({
        sprite: fissureGlow,
        baseAlpha: 0.2,
        ampAlpha: 0.1,
        baseScaleX: 0.96,
        baseScaleY: 0.95,
        ampScale: 0.06,
        phase: wf.x * 0.015,
        speed: 1.9,
      });

      if (bloomReady) {
        this.track(
          this.scene.add
            .image(wf.x - wf.width * 0.36, 12, HOLLOW_BLOOM_ASSET_KEYS.ARCH, "hb_root_canopy_bough")
            .setOrigin(0.5, 0)
            .setDisplaySize(wf.width * 1.55, 86)
            .setTint(0x3a2e63)
            .setAlpha(0.95)
            .setDepth(-0.95)
        );
        this.track(
          this.scene.add
            .image(wf.x + wf.width * 0.36, 10, HOLLOW_BLOOM_ASSET_KEYS.ARCH, "hb_root_canopy_bough")
            .setOrigin(0.5, 0)
            .setFlipX(true)
            .setDisplaySize(wf.width * 1.55, 84)
            .setTint(0x312654)
            .setAlpha(0.95)
            .setDepth(-0.95)
        );
      }

      const flowH = wf.bottomY - wf.spoutY;
      // Back mist layer (wider soft column)
      const backStream = this.track(
        this.scene.add
          .tileSprite(wf.x, wf.spoutY + 10, wf.width * 1.18, flowH - 10, HB_WATER_FLOW_KEY)
          .setOrigin(0.5, 0)
          .setAlpha(0.42)
          .setDepth(-1.7)
      );
      this.waterfallFlows.push({ sprite: backStream, vy: 140, x: wf.x });

      // Translucent cyan-violet mid stream
      const midStream = this.track(
        this.scene.add
          .tileSprite(wf.x, wf.spoutY + 10, wf.width * 0.92, flowH - 10, HB_WATER_FLOW_KEY)
          .setOrigin(0.5, 0)
          .setTint(0xa5f3fc)
          .setAlpha(0.36)
          .setDepth(-1.5)
      );
      this.waterfallFlows.push({ sprite: midStream, vy: 185, x: wf.x });

      // Crisp fast white foam core streaks
      const frontStreaks = this.track(
        this.scene.add
          .tileSprite(wf.x, wf.spoutY + 12, wf.width * 0.72, flowH - 12, HB_WATER_STREAK_KEY)
          .setOrigin(0.5, 0)
          .setAlpha(0.74)
          .setDepth(-1.35)
      );
      this.waterfallFlows.push({ sprite: frontStreaks, vy: 235, x: wf.x });

      // Falling mist droplets along the cascade
      for (let d = 0; d < 6; d += 1) {
        const dx = wf.x + ((d - 2.5) / 2.5) * (wf.width * 0.44);
        const startY = wf.spoutY + 30 + ((d * 173) % 920);
        const droplet = this.track(
          this.scene.add
            .circle(dx, startY, d % 2 === 0 ? 2.2 : 1.6, 0xbae6fd, 0.55)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setDepth(-1.25)
        );
        this.driftingSpores.push({
          sprite: droplet,
          baseX: dx,
          vy: 230 + (d % 3) * 35,
          phase: d * 1.1 + wf.x * 0.01,
          speed: 2.2,
          baseAlpha: 0.28,
          ampAlpha: 0.35,
          minY: wf.spoutY + 18,
          maxY: 1094,
          resetY: wf.spoutY + 20,
          bobX: 5,
        });
      }

      // Foaming plunge ring, surface ripple & mist cloud where stream strikes pool at y = 1090
      const plungeFoam = this.track(
        this.scene.add
          .ellipse(wf.x, 1094, wf.width * 1.95, 40, 0xe0f2fe, 0.36)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(6.7)
      );
      this.pulsingGlows.push({
        sprite: plungeFoam,
        baseAlpha: 0.24,
        ampAlpha: 0.16,
        baseScaleX: 0.94,
        baseScaleY: 0.94,
        ampScale: 0.11,
        phase: wf.x * 0.01,
        speed: 2.6,
      });

      const rippleRing = this.track(
        this.scene.add
          .ellipse(wf.x, 1092, wf.width * 2.55, 18, 0x67e8f9, 0.26)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(6.75)
      );
      this.pulsingGlows.push({
        sprite: rippleRing,
        baseAlpha: 0.12,
        ampAlpha: 0.18,
        baseScaleX: 0.88,
        baseScaleY: 0.9,
        ampScale: 0.22,
        phase: wf.x * 0.01 + 1.4,
        speed: 2.1,
      });
    }

    // 2. LIVING POOLS (Spore Depths): natural banks, reflections, underwater rays & aquatic lotus flora
    for (const wz of waterZones) {
      const basin = this.scene.add.graphics().setDepth(-0.8);
      this.staticGraphicsToBake.push(basin);
      basin.fillGradientStyle(0x0c4f69, 0x0c4f69, 0x051829, 0x051829, 0.58, 0.58, 0.88, 0.88);
      basin.fillRect(wz.x, wz.y, wz.width, wz.height);

      // Underwater cyan light rays refracting and gently swaying beneath water surface
      for (let rx = wz.x + 260; rx < wz.x + wz.width - 200; rx += 540) {
        const ray = this.track(
          this.scene.add
            .image(rx, wz.y + 4, HB_VOLUMETRIC_RAY_KEY)
            .setOrigin(0.5, 0)
            .setDisplaySize(175, wz.height - 16)
            .setTint(0x67e8f9)
            .setAlpha(0.25)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setDepth(-0.45)
        );
        this.swayingFlora.push({
          sprite: ray,
          baseAngle: -4,
          ampAngle: 2.2,
          phase: rx * 0.008,
          speed: 0.65,
        });
      }

      // Glowing cyan/violet surface light patches & inverted mushroom reflections
      for (const refX of [1120, 1460, 1740, 2240, 2650, 3040, 3420]) {
        const isViolet = refX % 400 < 200;
        const surfGlow = this.track(
          this.scene.add
            .ellipse(refX, wz.y + 2, 160, 16, isViolet ? 0xc084fc : 0x67e8f9, 0.2)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setDepth(6.68)
        );
        this.pulsingGlows.push({
          sprite: surfGlow,
          baseAlpha: 0.12,
          ampAlpha: 0.1,
          baseScaleX: 0.9,
          baseScaleY: 0.95,
          ampScale: 0.12,
          phase: refX * 0.013,
          speed: 1.4,
        });

        const refl = this.track(
          this.scene.add
            .ellipse(refX, wz.y + 62, 138, 36, isViolet ? 0xe879f9 : 0x38bdf8, 0.18)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setDepth(-0.3)
        );
        this.pulsingGlows.push({
          sprite: refl,
          baseAlpha: 0.11,
          ampAlpha: 0.09,
          baseScaleX: 0.92,
          baseScaleY: 0.95,
          ampScale: 0.14,
          phase: refX * 0.01,
          speed: 1.6,
        });
      }

      // Three layered horizontal surface ripples & shimmering wave currents
      const surfaceA = this.track(
        this.scene.add
          .tileSprite(wz.x, wz.y - 5, wz.width, 40, HB_WATER_SHIMMER_KEY)
          .setOrigin(0, 0)
          .setAlpha(0.86)
          .setDepth(6.6)
      );
      const surfaceB = this.track(
        this.scene.add
          .tileSprite(wz.x, wz.y - 2, wz.width, 32, HB_WATER_SHIMMER_KEY)
          .setOrigin(0, 0)
          .setTint(0xd8b4fe)
          .setAlpha(0.45)
          .setDepth(6.65)
      );
      const surfaceC = this.track(
        this.scene.add
          .tileSprite(wz.x, wz.y - 7, wz.width, 18, HB_WATER_SHIMMER_KEY)
          .setOrigin(0, 0)
          .setTint(0xa5f3fc)
          .setAlpha(0.55)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(6.7)
      );
      this.waterSurfaces.push({ sprite: surfaceA, vx: 24, baseY: wz.y - 5, x: wz.x, width: wz.width });
      this.waterSurfaces.push({ sprite: surfaceB, vx: -18, baseY: wz.y - 2, x: wz.x, width: wz.width });
      this.waterSurfaces.push({ sprite: surfaceC, vx: 38, baseY: wz.y - 7, x: wz.x, width: wz.width });

      // Underwater sunken ruin arches & gentle rising spore bubbles in Spore Depths
      if (bloomReady) {
        for (const ux of [1560, 2150, 2890, 3400]) {
          this.track(
            this.scene.add
              .image(ux, wz.y + wz.height + 2, HOLLOW_BLOOM_ASSET_KEYS.ARCH, "hb_ruin_wall_arch")
              .setOrigin(0.5, 1)
              .setDisplaySize(230, 175)
              .setTint(0x3b7b94)
              .setAlpha(0.56)
              .setDepth(-0.65)
          );
        }
      }
      for (let bx = wz.x + 190; bx < wz.x + wz.width - 140; bx += 220) {
        const bubble = this.track(
          this.scene.add
            .circle(bx, wz.y + 185, 2.4, 0x99f6e4, 0.45)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setDepth(-0.2)
        );
        this.driftingSpores.push({
          sprite: bubble,
          baseX: bx,
          vy: -16 - (bx % 5),
          phase: bx * 0.02,
          speed: 1.4,
          baseAlpha: 0.25,
          ampAlpha: 0.3,
          minY: wz.y + 12,
          maxY: wz.y + wz.height - 16,
          resetY: wz.y + wz.height - 20,
          bobX: 8,
        });
      }

      // Pool natural rocky/root banks at both edges + swaying aquatic cave lotuses
      if (bloomReady) {
        this.track(
          this.scene.add
            .image(wz.x + 85, wz.y + 38, HOLLOW_BLOOM_ASSET_KEYS.ARCH, "hb_root_wrap_left")
            .setOrigin(0.5, 1)
            .setDisplaySize(195, 118)
            .setDepth(1.35)
        );
        this.track(
          this.scene.add
            .image(wz.x + wz.width - 85, wz.y + 38, HOLLOW_BLOOM_ASSET_KEYS.ARCH, "hb_root_wrap_left")
            .setOrigin(0.5, 1)
            .setDisplaySize(195, 118)
            .setFlipX(true)
            .setDepth(1.35)
        );

        for (let lx = wz.x + 170; lx < wz.x + wz.width - 140; lx += 340) {
          const lotus = this.track(
            this.scene.add
              .image(lx, wz.y + wz.height - 4, HOLLOW_BLOOM_ASSET_KEYS.MUSH_PROPS, "hb_lotus_small")
              .setOrigin(0.5, 1)
              .setDisplaySize(102, 115)
              .setAlpha(0.88)
              .setDepth(-0.35)
          );
          this.swayingFlora.push({
            sprite: lotus,
            baseAngle: 0,
            ampAngle: 2.8,
            phase: lx * 0.015,
            speed: 1.15,
          });

          if (shelterReady && this.scene.textures.exists(SHELTER_ASSET_KEYS.DECORATIONS)) {
            this.track(
              this.scene.add
                .image(lx + 110, wz.y + wz.height - 4, SHELTER_ASSET_KEYS.DECORATIONS, "dec_glow_cluster_cyan")
                .setOrigin(0.5, 1)
                .setDisplaySize(70, 62)
                .setAlpha(0.84)
                .setDepth(-0.35)
            );
          }
        }
      }
    }
  }

  private createClimbableVinesAndBrackets(
    climbZones: RectBounds[],
    colliders: StoneBlockSpec[],
    bloomReady: boolean,
    shelterReady: boolean
  ): void {
    for (const cz of climbZones) {
      const cx = cz.x + cz.width / 2;

      // Ground top of climbable vine onto stone pier extending from nearby rock / arch (NEVER floating mid-air!)
      if (bloomReady) {
        this.track(
          this.scene.add
            .image(cx, cz.y - 6, HOLLOW_BLOOM_ASSET_KEYS.ARCH, "hb_root_canopy_bough")
            .setOrigin(0.5, 0.25)
            .setDisplaySize(210, 95)
            .setAlpha(0.95)
            .setDepth(0.35)
        );
        // Vertical stone support pier anchoring vine top if vine begins above y=580 in open canopy
        if (cz.y < 580) {
          this.track(
            this.scene.add
              .image(cx, cz.y + 8, HOLLOW_BLOOM_ASSET_KEYS.MUSH_PROPS, "hb_pillar_mossy")
              .setOrigin(0.5, 1)
              .setDisplaySize(68, Math.max(40, cz.y - 30))
              .setAlpha(0.75)
              .setDepth(-2.3)
          );
        }
      }

      // Living multi-tendril fungal-forest vine cluster (intertwined stems, leaves, glowing buds, gentle sway)
      const vineContainer = this.track(this.scene.add.container(cx, cz.y).setDepth(0.88));
      const vineGfx = this.scene.add.graphics();
      vineContainer.add(vineGfx);

      const h = cz.height;
      const steps = Math.max(16, Math.round(h / 18));
      const seed = cx * 0.017;

      const drawTendril = (
        amp: number,
        freq: number,
        phase: number,
        baseThickness: number,
        outerColor: number,
        innerColor: number,
        alpha: number
      ) => {
        for (let i = 0; i < steps; i += 1) {
          const t0 = i / steps;
          const t1 = (i + 1) / steps;
          const y0 = t0 * h;
          const y1 = t1 * h;
          const x0 = Math.sin(t0 * freq + phase) * amp * (0.45 + 0.55 * Math.sin(t0 * Math.PI));
          const x1 = Math.sin(t1 * freq + phase) * amp * (0.45 + 0.55 * Math.sin(t1 * Math.PI));
          const taper = 1 - t0 * 0.28 + Math.sin(t0 * 11 + phase) * 0.14;
          const w = Math.max(2.2, baseThickness * taper);
          vineGfx.lineStyle(w + 2.4, outerColor, alpha * 0.92);
          vineGfx.lineBetween(x0, y0, x1, y1);
          vineGfx.lineStyle(Math.max(1.4, w * 0.52), innerColor, alpha);
          vineGfx.lineBetween(x0 - 0.8, y0, x1 - 0.8, y1);
        }
      };

      // Primary twisting woody-violet stem, secondary teal moss tendril, tertiary rootlet
      drawTendril(10.5, 6.4, seed, 8.5, 0x1e1638, 0x4b3878, 0.98);
      drawTendril(13.5, 9.2, seed + 2.1, 5.4, 0x133845, 0x2dd4bf, 0.88);
      drawTendril(8.0, 12.6, seed + 4.3, 3.4, 0x2a1f4d, 0x7dd3fc, 0.82);

      // Small branching offshoots, fungal leaves, and glowing cyan/violet buds along the vine
      const budCount = Math.max(4, Math.floor(h / 95));
      for (let b = 1; b <= budCount; b += 1) {
        const tb = b / (budCount + 1);
        const by = tb * h;
        const bx = Math.sin(tb * 6.4 + seed) * 10.5 * (0.45 + 0.55 * Math.sin(tb * Math.PI));
        const dir = b % 2 === 0 ? 1 : -1;
        const tipX = bx + dir * (13 + (b % 3) * 5);
        const tipY = by + 10 + (b % 2) * 6;

        vineGfx.lineStyle(2.2, 0x2d4a5e, 0.9);
        vineGfx.lineBetween(bx, by, tipX, tipY);
        // Small organic leaf / fungal frond
        vineGfx.fillStyle(b % 3 === 0 ? 0x1d4e5c : 0x3b2863, 0.9);
        vineGfx.fillEllipse(bx + dir * 9, by + 4, 11, 5.5);

        const isCyan = b % 2 === 0;
        const budColor = isCyan ? 0x67e8f9 : 0xe879f9;
        const budCore = this.scene.add.circle(tipX, tipY, 3.0, budColor, 0.92);
        const budGlow = this.scene.add
          .circle(tipX, tipY, 9.5, budColor, 0.28)
          .setBlendMode(Phaser.BlendModes.ADD);
        vineContainer.add([budGlow, budCore]);
        this.pulsingGlows.push({
          sprite: budGlow,
          baseAlpha: 0.16,
          ampAlpha: 0.18,
          baseScaleX: 0.9,
          baseScaleY: 0.9,
          ampScale: 0.18,
          phase: seed + b * 0.9,
          speed: 1.7,
        });
      }

      const vineRt = this.scene.add
        .renderTexture(-40, 0, 80, h + 16)
        .setOrigin(0, 0);
      vineRt.beginDraw();
      vineRt.batchDraw(vineGfx, 40, 0);
      vineRt.endDraw();
      vineGfx.destroy();
      vineContainer.addAt(vineRt, 0);

      this.swayingFlora.push({
        sprite: vineContainer,
        baseAngle: 0,
        ampAngle: 1.1,
        phase: seed,
        speed: 0.85,
      });

      // Secondary independent hanging rootlet beside main vine for depth & motion
      const sideContainer = this.track(
        this.scene.add.container(cx + (cz.x % 2 === 0 ? 15 : -15), cz.y + 10).setDepth(0.75)
      );
      const sideGfx = this.scene.add.graphics();
      const sideH = Math.min(h * 0.68, 280);
      const sideSteps = Math.max(8, Math.round(sideH / 20));
      for (let i = 0; i < sideSteps; i += 1) {
        const t0 = i / sideSteps;
        const t1 = (i + 1) / sideSteps;
        const x0 = Math.sin(t0 * 7.5 + seed + 1.2) * 7;
        const x1 = Math.sin(t1 * 7.5 + seed + 1.2) * 7;
        sideGfx.lineStyle(Math.max(1.5, 3.2 * (1 - t0 * 0.4)), 0x2a3b52, 0.78);
        sideGfx.lineBetween(x0, t0 * sideH, x1, t1 * sideH);
      }
      const sideRt = this.scene.add
        .renderTexture(-20, 0, 40, sideH + 8)
        .setOrigin(0, 0);
      sideRt.beginDraw();
      sideRt.batchDraw(sideGfx, 20, 0);
      sideRt.endDraw();
      sideGfx.destroy();
      sideContainer.add(sideRt);
      this.swayingFlora.push({
        sprite: sideContainer,
        baseAngle: 0,
        ampAngle: 1.8,
        phase: seed + 1.7,
        speed: 1.25,
      });

      if (bloomReady || shelterReady) {
        // Ground vine base into rocky/root cushion if submerged or near bottom
        if (bloomReady) {
          this.track(
            this.scene.add
              .image(cx, cz.y + cz.height + 16, HOLLOW_BLOOM_ASSET_KEYS.ARCH, "hb_root_wrap_left")
              .setOrigin(0.5, 1)
              .setDisplaySize(110, 62)
              .setAlpha(0.88)
              .setDepth(0.5)
          );
        }
      }
    }
    void colliders;
  }

  private createTerrainMasonry(
    colliders: StoneBlockSpec[],
    bloomReady: boolean,
    shelterReady: boolean
  ): void {
    const hasPlatformTiles =
      shelterReady && this.scene.textures.exists(SHELTER_ASSET_KEYS.PLATFORM_TILES);

    for (const b of colliders) {
      if (b.width > 5000 && b.height <= 64) {
        this.track(
          this.scene.add
            .rectangle(b.left + b.width / 2, b.top + b.height / 2, b.width, b.height, 0x06081a, 0.96)
            .setDepth(1.5)
        );
        continue;
      }

      const bodyGfx = this.scene.add.graphics().setDepth(1.0);
      this.staticGraphicsToBake.push(bodyGfx);
      bodyGfx.fillGradientStyle(0x18293b, 0x18293b, 0x07101c, 0x07101c, 0.98, 0.98, 0.99, 0.99);
      bodyGfx.fillRect(b.left, b.top, b.width, b.height);

      // Embedded ancient arched masonry relief blended smoothly into thick cliff walls (start right at b.top + 8, seamlessly flush!)
      if (bloomReady && b.height >= 360 && b.width >= 240) {
        const panelW = 285;
        const count = Math.max(1, Math.floor(b.width / panelW));
        const actualW = b.width / count;
        for (let i = 0; i < count; i += 1) {
          this.track(
            this.scene.add
              .image(
                b.left + actualW * (i + 0.5),
                b.top + 12,
                HOLLOW_BLOOM_ASSET_KEYS.ARCH,
                "hb_ruin_wall_arch"
              )
              .setOrigin(0.5, 0)
              .setDisplaySize(actualW + 4, Math.min(360, b.height - 16))
              .setAlpha(0.78)
              .setDepth(1.08)
          );
        }
      }

      if (hasPlatformTiles && (b.height <= 64 || b.mossyTop) && b.width >= 60) {
        const capFrame = b.mossyTop ? "plat_stone_moss_slab" : "plat_stone_ruin_long";
        const tileCount = Math.max(1, Math.round(b.width / 240));
        const sliceW = b.width / tileCount;
        for (let i = 0; i < tileCount; i += 1) {
          this.track(
            this.scene.add
              .image(b.left + sliceW * (i + 0.5), b.top + 14, SHELTER_ASSET_KEYS.PLATFORM_TILES, capFrame)
              .setOrigin(0.5, 0.5)
              .setDisplaySize(sliceW + 6, Math.min(46, b.height + 10))
              .setTint(b.mossyTop ? 0x9ab8d9 : 0x7da2c4)
              .setDepth(1.22)
          );
        }
      }

      if (bloomReady && b.mossyTop && b.width >= 90) {
        const capPieces = Math.max(1, Math.round(b.width / 220));
        const pieceW = b.width / capPieces;
        for (let i = 0; i < capPieces; i += 1) {
          this.track(
            this.scene.add
              .image(b.left + pieceW * (i + 0.5), b.top + 9, HOLLOW_BLOOM_ASSET_KEYS.MUSH_PROPS, "hb_platform_floral")
              .setOrigin(0.5, 0.36)
              .setDisplaySize(pieceW + 8, 54)
              .setAlpha(0.9)
              .setDepth(1.3)
          );
        }
      }

      if (b.height >= 140 && b.width >= 56 && b.width <= 140 && hasPlatformTiles) {
        this.track(
          this.scene.add
            .tileSprite(
              b.left + b.width / 2,
              b.top + b.height / 2,
              b.width,
              b.height,
              SHELTER_ASSET_KEYS.PLATFORM_TILES,
              "plat_pillar_wall"
            )
            .setTint(0x6c88a8)
            .setAlpha(0.9)
            .setDepth(1.15)
        );
      }
    }
  }

  private createGardenLandmarksAndBanners(
    bloomReady: boolean,
    shelterReady: boolean
  ): void {
    if (!bloomReady) return;

    const wheel = this.track(
      this.scene.add
        .image(1135, 650, HOLLOW_BLOOM_ASSET_KEYS.MUSH_PROPS, "hb_waterwheel_moss")
        .setOrigin(0.5, 0.5)
        .setDisplaySize(228, 228)
        .setAlpha(0.95)
        .setDepth(-1.2)
    );
    this.spinningGears.push({ sprite: wheel, speedDegPerSec: -16 });

    for (const [bx, by] of [
      [690, 415],
      [1720, 410],
      [2190, 325],
      [2785, 345],
      [3885, 665],
    ]) {
      this.track(
        this.scene.add
          .image(bx, by, HOLLOW_BLOOM_ASSET_KEYS.MUSH_PROPS, "hb_banner_violet")
          .setOrigin(0.5, 0)
          .setDisplaySize(88, 205)
          .setAlpha(0.9)
          .setDepth(-2.2)
      );
    }

    // Rock/ledge mushroom clusters perched cleanly atop platforms (zero center arena clutter)
    for (const [mx, my, scale, flip] of [
      [310, 784, 0.72, false],
      [840, 684, 0.64, true],
      [1495, 384, 0.85, false],
      [1825, 434, 0.72, true],
      [2530, 754, 0.75, false],
      [3220, 784, 0.80, true],
      [3935, 344, 0.66, false],
      [3790, 924, 0.78, true],
      [4285, 742, 0.58, false],
      [5915, 742, 0.58, true],
    ] as Array<[number, number, number, boolean]>) {
      this.track(
        this.scene.add
          .image(mx, my, HOLLOW_BLOOM_ASSET_KEYS.MUSH_PROPS, "hb_mush_medium")
          .setOrigin(0.5, 0.88)
          .setDisplaySize(210 * scale, 168 * scale)
          .setFlipX(flip)
          .setDepth(-0.9)
      );
    }

    if (shelterReady && this.scene.textures.exists(SHELTER_ASSET_KEYS.DECORATIONS)) {
      for (const [fx, fy] of [
        [240, 780],
        [560, 730],
        [1035, 690],
        [2260, 720],
        [2920, 560],
        [3680, 920],
        [4320, 920],
        [5900, 920],
      ]) {
        this.track(
          this.scene.add
            .image(fx, fy + 2, SHELTER_ASSET_KEYS.DECORATIONS, "dec_fern_cyan")
            .setOrigin(0.5, 1)
            .setDisplaySize(78, 56)
            .setTint(0xd8b4fe)
            .setDepth(1.4)
        );
      }
    }
  }

  private createThornHazards(
    hazards: Array<{ id: string; kind: string; x: number; y: number; width: number; height: number }>,
    bloomReady: boolean
  ): void {
    if (!bloomReady) return;
    for (const h of hazards) {
      if (h.kind !== "thorns") continue;
      const count = Math.max(1, Math.round(h.width / 80));
      const w = h.width / count;
      for (let i = 0; i < count; i += 1) {
        this.track(
          this.scene.add
            .image(h.x + w * (i + 0.5), h.y + h.height, HOLLOW_BLOOM_ASSET_KEYS.MUSH_PROPS, "hb_thorn_briar")
            .setOrigin(0.5, 1)
            .setDisplaySize(w + 16, Math.max(48, h.height + 24))
            .setDepth(2.3)
        );
      }
    }
  }

  private createAmbientSporesPetalsAndLanterns(
    worldWidth: number,
    worldHeight: number,
    shelterReady: boolean
  ): void {
    if (shelterReady && this.scene.textures.exists(SHELTER_ASSET_KEYS.DECORATIONS)) {
      for (const [lx, ly] of [
        [190, 595],
        [755, 515],
        [1675, 505],
        [2905, 425],
        [3125, 425],
        [3985, 755],
      ]) {
        this.addHangingLantern(lx, ly, 68, lx * 0.013);
      }
    }

    // 44 gentle rising spores + 14 falling drifting petals (lightweight browser performance)
    for (let i = 0; i < 44; i += 1) {
      const bx = 90 + ((i * 139) % (worldWidth - 180));
      const by = 140 + ((i * 193) % (worldHeight - 240));
      const radius = i % 4 === 0 ? 3.1 : 2.0;
      const color = i % 3 === 0 ? 0x67e8f9 : i % 2 === 0 ? 0xf472b6 : 0xd8b4fe;
      const dot = this.track(
        this.scene.add
          .circle(bx, by, radius, color, 0.5)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(7.2)
      );
      this.driftingSpores.push({
        sprite: dot,
        baseX: bx,
        vy: -(8 + (i % 5) * 2.4),
        phase: i * 0.57,
        speed: 0.9 + (i % 5) * 0.2,
        baseAlpha: 0.24,
        ampAlpha: 0.4,
        minY: 60,
        maxY: worldHeight - 60,
        resetY: worldHeight - 80,
        bobX: 12 + (i % 6) * 3,
      });
    }

    for (let i = 0; i < 14; i += 1) {
      const bx = 220 + ((i * 419) % (worldWidth - 400));
      const by = 120 + ((i * 211) % 700);
      const petal = this.track(
        this.scene.add
          .circle(bx, by, 2.8, i % 2 === 0 ? 0xf9a8d4 : 0x99f6e4, 0.62)
          .setDepth(7.3)
      );
      this.driftingSpores.push({
        sprite: petal,
        baseX: bx,
        vy: 12 + (i % 4) * 3.5,
        phase: i * 0.8,
        speed: 1.15,
        baseAlpha: 0.35,
        ampAlpha: 0.3,
        minY: 60,
        maxY: 1180,
        resetY: 80,
        bobX: 24 + (i % 4) * 8,
      });
    }
  }

  private addHangingLantern(x: number, y: number, chainLen: number, phaseOffset: number): void {
    const container = this.track(this.scene.add.container(x, y).setDepth(-0.5));
    const chain = this.scene.add.rectangle(0, chainLen / 2, 2.5, chainLen, 0x334155);
    const body = this.scene.add
      .image(0, chainLen, SHELTER_ASSET_KEYS.DECORATIONS, "dec_lantern_standing")
      .setDisplaySize(26, 36);
    const glow = this.scene.add
      .circle(0, chainLen, 36, 0xfbbf24, 0.22)
      .setBlendMode(Phaser.BlendModes.ADD);
    container.add([chain, glow, body]);
    this.lanternRigs.push({ container, glow, phaseOffset });
  }

  private createForegroundFraming(
    worldWidth: number,
    worldHeight: number,
    _shelterReady: boolean,
    bloomReady: boolean
  ): void {
    if (bloomReady) {
      // Pure crystal-alpha foreground boughs framing high corners (zero SHELTER FG_ROOTS rectangle box seams!)
      for (let fx = 280; fx < worldWidth - 200; fx += 980) {
        this.track(
          this.scene.add
            .image(fx, 10, HOLLOW_BLOOM_ASSET_KEYS.ARCH, "hb_root_canopy_bough")
            .setOrigin(0.5, 0)
            .setDisplaySize(560, 175)
            .setTint(0x281e4a)
            .setAlpha(0.75)
            .setDepth(8.4)
        );
      }
      for (const fx of [95, 1180, 2650, 4120, 6085]) {
        this.track(
          this.scene.add
            .image(fx, worldHeight + 12, HOLLOW_BLOOM_ASSET_KEYS.MUSH_PROPS, "hb_lotus_small")
            .setOrigin(0.5, 1)
            .setDisplaySize(130, 175)
            .setAlpha(0.45)
            .setDepth(8.6)
        );
      }
    }
  }
}
