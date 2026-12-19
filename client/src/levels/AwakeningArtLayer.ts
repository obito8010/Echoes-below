import Phaser from "phaser";
import { AWAKENING_ASSET_KEYS, registerAwakeningAtlasFrames } from "./AwakeningAssetManifest";
import {
  SHELTER_ASSET_KEYS,
  SHELTER_ASSET_MANIFEST,
  prepareShelterTextures,
  type ShelterAtlasFrameSpec,
} from "./ShelterAssetManifest";

export type StoneBlockSpec = {
  left: number;
  top: number;
  width: number;
  height: number;
  mossyTop?: boolean;
  cracked?: boolean;
};

type PulsingFx = {
  sprite: Phaser.GameObjects.Image;
  baseAlpha: number;
  ampAlpha: number;
  baseScale: number;
  ampScale: number;
  phase: number;
  speed: number;
};

type DriftingFx = {
  sprite: Phaser.GameObjects.Image;
  baseX: number;
  vy: number;
  phase: number;
  speed: number;
  baseAlpha: number;
  ampAlpha: number;
  minY: number;
  resetY: number;
  bobX: number;
};

type SwayingVine = {
  sprite: Phaser.GameObjects.Image;
  baseAngle: number;
  ampDeg: number;
  phase: number;
  speed: number;
};

type DynamicClimbVine = {
  gfx: Phaser.GameObjects.Graphics;
  cx: number;
  topY: number;
  height: number;
  phases: number[];
  speeds: number[];
  bendOffsets: number[];
  budOffsets: Array<{ t: number; side: number; hasBud: boolean }>;
};

type WaterDroplet = {
  dot: Phaser.GameObjects.Ellipse;
  x: number;
  startY: number;
  endY: number;
  vy: number;
  phase: number;
};

type DriftingLeaf = {
  leaf: Phaser.GameObjects.Ellipse;
  baseX: number;
  y: number;
  vy: number;
  minY: number;
  maxY: number;
  phase: number;
};

type Butterfly = {
  wingL: Phaser.GameObjects.Ellipse;
  wingR: Phaser.GameObjects.Ellipse;
  glow: Phaser.GameObjects.Arc;
  anchorX: number;
  anchorY: number;
  ampX: number;
  ampY: number;
  speed: number;
  phase: number;
  scareOffsetX: number;
  scareOffsetY: number;
};

type WaterMote = {
  dot: Phaser.GameObjects.Arc;
  baseX: number;
  vy: number;
  phase: number;
  speed: number;
  minY: number;
  resetY: number;
  baseAlpha: number;
};

type WaterTracker = {
  wasInWater: boolean;
  lastX: number;
  lastY: number;
  wakeCooldownMs: number;
};

const WATER_FLOW_TEX_KEY = "awakening-waterfall-flow-v4";
const WATER_SHIMMER_TEX_KEY = "awakening-water-shimmer-v4";
const WATER_CAUSTICS_TEX_KEY = "awakening-water-caustics-v2";
const SUNBEAM_TEX_KEY = "awakening-sunbeam-v2";

/**
 * Hand-painted atmospheric visual environment for Stage 1: THE AWAKENING (`room_01`).
 *
 * Layered 3-depth composition matching our forest sanctuary art direction:
 * - Background: Seamless emerald-teal subterranean cavern & ruined silhouettes with sunlight fog.
 * - Midground: Irregular leafy rocky ceiling, anchored stone oculus waterfall, fluted columns,
 *   gnarled structural trees & ruined stone masonry foundations down to bedrock (`y = 960`).
 * - Foreground: Dynamic physics-reactive living climbable vines, mossy limestone walkways,
 *   translucent caustic water pool, glowing crystal fern groves, golden sunbeams & butterflies.
 *
 * Strictly visual — zero colliders or puzzle/character alterations.
 */
export class AwakeningArtLayer {
  private readonly ownedObjects: Phaser.GameObjects.GameObject[] = [];
  private readonly ownedTweens: Phaser.Tweens.Tween[] = [];
  private readonly pulsingFx: PulsingFx[] = [];
  private readonly driftingFx: DriftingFx[] = [];
  private readonly swayingVines: SwayingVine[] = [];
  private readonly dynamicClimbVines: DynamicClimbVine[] = [];
  private readonly waterDroplets: WaterDroplet[] = [];
  private readonly driftingLeaves: DriftingLeaf[] = [];
  private readonly butterflies: Butterfly[] = [];
  private readonly waterMotes: WaterMote[] = [];
  private readonly frameLookup = new Map<string, ShelterAtlasFrameSpec>();

  private waterPool: { x: number; y: number; width: number; height: number } | null = null;
  private waterSurfaceY = 768;
  private waterSurfaceGfx: Phaser.GameObjects.Graphics | null = null;
  private waterShimmerTiles: Phaser.GameObjects.TileSprite | null = null;
  private waterCausticsTiles: Phaser.GameObjects.TileSprite | null = null;
  private waterfallBackVeil: Phaser.GameObjects.TileSprite | null = null;
  private waterfallMainStream: Phaser.GameObjects.TileSprite | null = null;
  private waterfallWispStream: Phaser.GameObjects.TileSprite | null = null;
  private waterfallSideStream: Phaser.GameObjects.TileSprite | null = null;
  private waterfallMistPlumes: PulsingFx[] = [];

  private readonly playerWaterTrackers: WaterTracker[] = [
    { wasInWater: false, lastX: 0, lastY: 0, wakeCooldownMs: 0 },
    { wasInWater: false, lastX: 0, lastY: 0, wakeCooldownMs: 0 },
  ];
  private animPhase = 0;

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

  destroy(): void {
    for (const tween of this.ownedTweens) {
      tween.stop();
    }
    this.ownedTweens.length = 0;
    for (const obj of this.ownedObjects) {
      obj.destroy();
    }
    this.ownedObjects.length = 0;
    this.pulsingFx.length = 0;
    this.driftingFx.length = 0;
    this.swayingVines.length = 0;
    this.dynamicClimbVines.length = 0;
    this.waterDroplets.length = 0;
    this.driftingLeaves.length = 0;
    this.butterflies.length = 0;
    this.waterMotes.length = 0;
    this.waterfallMistPlumes.length = 0;
    this.waterSurfaceGfx = null;
    this.waterShimmerTiles = null;
    this.waterCausticsTiles = null;
    this.waterfallBackVeil = null;
    this.waterfallMainStream = null;
    this.waterfallWispStream = null;
    this.waterfallSideStream = null;
    this.waterPool = null;
  }

  build(
    worldWidth: number,
    worldHeight: number,
    blocks: StoneBlockSpec[],
    waterPool: { x: number; y: number; width: number; height: number },
    climbInput:
      | { x: number; y: number; width: number; height: number }
      | ReadonlyArray<{ x: number; y: number; width: number; height: number }>
  ): void {
    const climbZones = Array.isArray(climbInput) ? climbInput : [climbInput];
    this.waterPool = waterPool;
    this.waterSurfaceY = Math.max(waterPool.y + 10, 768);

    const assetsReady = prepareShelterTextures(this.scene);
    registerAwakeningAtlasFrames(this.scene);
    if (!assetsReady) {
      this.buildMinimalFallback(worldWidth, worldHeight, blocks, waterPool, climbZones);
      return;
    }

    this.ensureDerivedTextures();
    this.createLayeredEmeraldBackdrop(worldWidth, worldHeight);
    this.createSanctuaryMonolith(315, 764);
    this.createRuinLandmarks(waterPool);
    this.createUnderwaterRuinsAndPool(waterPool);
    this.createAnchoredOculusWaterfall();
    this.createDynamicVineShaftsAndSupports(climbZones);
    this.createRuinedMasonryTerrain(blocks, waterPool);
    this.createIrregularCavernCeilingAndVines();
    this.createGroundedFloraAndRuins(waterPool);
    this.createEchoNestShrine(1580, 760);
    this.createSunbeamsAndLivingLife(worldWidth, waterPool);
    this.createForegroundFraming(worldWidth);
  }

  update(
    deltaMs: number,
    localFocus?: { x: number; y: number } | null,
    partnerFocus?: { x: number; y: number } | null
  ): void {
    const dt = Math.min(deltaMs, 50) / 1000;
    this.animPhase += dt * 1.75;

    if (this.waterfallBackVeil) this.waterfallBackVeil.tilePositionY -= 142 * dt;
    if (this.waterfallMainStream) this.waterfallMainStream.tilePositionY -= 196 * dt;
    if (this.waterfallWispStream) this.waterfallWispStream.tilePositionY -= 242 * dt;
    if (this.waterfallSideStream) this.waterfallSideStream.tilePositionY -= 160 * dt;

    if (this.waterShimmerTiles) {
      this.waterShimmerTiles.tilePositionX += 24 * dt;
      this.waterShimmerTiles.tilePositionY = Math.sin(this.animPhase * 0.85) * 2.5;
    }
    if (this.waterCausticsTiles) {
      this.waterCausticsTiles.tilePositionX -= 16 * dt;
      this.waterCausticsTiles.tilePositionY = Math.cos(this.animPhase * 0.65) * 4;
    }

    this.redrawAnimatedWaterSurface();
    this.updateDynamicClimbVines(dt, localFocus, partnerFocus);

    for (const p of this.pulsingFx) {
      p.phase += dt * p.speed;
      const s = 0.5 + 0.5 * Math.sin(p.phase);
      p.sprite.setAlpha(p.baseAlpha + p.ampAlpha * s);
      p.sprite.setScale(p.baseScale + p.ampScale * s);
    }

    for (const m of this.waterfallMistPlumes) {
      m.phase += dt * m.speed;
      const s = 0.5 + 0.5 * Math.sin(m.phase);
      m.sprite.setAlpha(m.baseAlpha + m.ampAlpha * s);
      m.sprite.setScale(m.baseScale + m.ampScale * s);
    }

    for (const v of this.swayingVines) {
      v.phase += dt * v.speed;
      v.sprite.setAngle(v.baseAngle + Math.sin(v.phase) * v.ampDeg);
    }

    for (const drop of this.waterDroplets) {
      drop.dot.y += drop.vy * dt;
      if (drop.dot.y >= drop.endY) {
        if (Math.abs(drop.endY - this.waterSurfaceY) < 28) {
          this.spawnWaterWakeRing(drop.x, this.waterSurfaceY + 2, 0.42);
        }
        drop.dot.y = drop.startY;
      }
      const prog = (drop.dot.y - drop.startY) / Math.max(1, drop.endY - drop.startY);
      drop.dot.setAlpha(prog < 0.08 ? prog * 9 : prog > 0.9 ? (1 - prog) * 7 : 0.68);
    }

    for (const lf of this.driftingLeaves) {
      lf.phase += dt * 1.45;
      lf.y += lf.vy * dt;
      if (lf.y > lf.maxY) lf.y = lf.minY;
      lf.leaf
        .setPosition(lf.baseX + Math.sin(lf.phase) * 26, lf.y)
        .setAngle(Math.sin(lf.phase * 1.4) * 38);
    }

    for (const b of this.butterflies) {
      b.phase += dt * b.speed;
      let targetScareX = 0;
      let targetScareY = 0;
      for (const pl of [localFocus, partnerFocus]) {
        if (!pl) continue;
        const dx = b.anchorX - pl.x;
        const dy = b.anchorY - (pl.y - 24);
        const dist = Math.hypot(dx, dy);
        if (dist > 1 && dist < 110) {
          const factor = (1 - dist / 110) * 24;
          targetScareX += (dx / dist) * factor;
          targetScareY += (dy / dist) * factor - 10;
        }
      }
      b.scareOffsetX += (targetScareX - b.scareOffsetX) * Math.min(1, dt * 4);
      b.scareOffsetY += (targetScareY - b.scareOffsetY) * Math.min(1, dt * 4);

      const x = b.anchorX + Math.sin(b.phase) * b.ampX + b.scareOffsetX;
      const y = b.anchorY + Math.sin(b.phase * 1.7 + 0.6) * b.ampY + b.scareOffsetY;
      const flap = 0.35 + Math.abs(Math.sin(b.phase * 7.6)) * 0.85;
      b.glow.setPosition(x, y);
      b.wingL.setPosition(x - 3 * flap, y).setScale(flap, 1);
      b.wingR.setPosition(x + 3 * flap, y).setScale(flap, 1);
    }

    for (const d of this.driftingFx) {
      d.phase += dt * d.speed;
      d.sprite.x = d.baseX + d.bobX * Math.sin(d.phase * 0.72);
      d.sprite.y += d.vy * dt;
      d.sprite.setAlpha(d.baseAlpha + d.ampAlpha * (0.5 + 0.5 * Math.sin(d.phase)));

      if (d.vy < 0 && d.sprite.y < d.minY) {
        d.sprite.y = d.resetY;
      } else if (d.vy > 0 && d.sprite.y > d.minY) {
        d.sprite.y = d.resetY;
      }
    }

    for (const wm of this.waterMotes) {
      wm.phase += dt * wm.speed;
      wm.dot.x = wm.baseX + Math.sin(wm.phase) * 7;
      wm.dot.y += wm.vy * dt;
      wm.dot.setAlpha(wm.baseAlpha * (0.65 + 0.35 * Math.sin(wm.phase * 1.4)));
      if (wm.dot.y < wm.minY) {
        wm.dot.y = wm.resetY;
      }
    }

    this.updatePlayerWaterFeedback(0, localFocus, deltaMs);
    this.updatePlayerWaterFeedback(1, partnerFocus, deltaMs);
  }

  private updateDynamicClimbVines(
    dt: number,
    localFocus?: { x: number; y: number } | null,
    partnerFocus?: { x: number; y: number } | null
  ): void {
    for (const dv of this.dynamicClimbVines) {
      const segs = dv.phases.length - 1;
      const g = dv.gfx;
      g.clear();

      // Compute weight deflection near climbing characters along each node
      for (let i = 0; i <= segs; i++) {
        dv.phases[i] += dt * dv.speeds[i];
        const frac = i / segs;
        const ny = dv.topY + frac * dv.height;

        let targetBend = 0;
        if (i > 0 && i < segs) {
          for (const pl of [localFocus, partnerFocus]) {
            if (!pl) continue;
            if (Math.abs(pl.x - dv.cx) <= 36 && pl.y >= dv.topY - 6 && pl.y <= dv.topY + dv.height + 14) {
              const distY = ny - (pl.y - 22);
              const weight = Math.exp(-(distY * distY) / (2 * 56 * 56));
              const pullDir = pl.x >= dv.cx ? 1 : -1;
              targetBend += pullDir * Math.min(11, Math.max(4, Math.abs(pl.x - dv.cx) * 0.45)) * weight;
            }
          }
        }
        dv.bendOffsets[i] += (targetBend - dv.bendOffsets[i]) * Math.min(1, dt * 7.5);
      }

      const pts: Array<{ x: number; y: number }> = [];
      for (let i = 0; i <= segs; i++) {
        const frac = i / segs;
        const swayAmp = frac === 0 ? 0 : 2.2 + frac * 4.5;
        const naturalCurve = Math.sin(frac * Math.PI * 1.45 + dv.cx * 0.01) * 5.2;
        const nx =
          dv.cx +
          naturalCurve +
          Math.sin(dv.phases[i]) * swayAmp +
          dv.bendOffsets[i];
        const ny = dv.topY + frac * dv.height;
        pts.push({ x: nx, y: ny });
      }

      // Draw primary woody/mossy vine stem with tapering thickness
      for (let i = 0; i < segs; i++) {
        const p0 = pts[i];
        const p1 = pts[i + 1];
        const thick = 7.5 - (i / segs) * 2.5;
        g.lineStyle(thick + 2, 0x1a2e05, 0.85);
        g.lineBetween(p0.x, p0.y, p1.x, p1.y);
        g.lineStyle(thick, 0x4d7c0f, 0.94);
        g.lineBetween(p0.x, p0.y, p1.x, p1.y);
        g.lineStyle(Math.max(1.8, thick * 0.36), 0xa3e635, 0.65);
        g.lineBetween(p0.x - 1, p0.y, p1.x - 1, p1.y);
      }

      // Secondary twisting fine tendril intertwining organically around main vine
      g.lineStyle(2.2, 0x65a30d, 0.88);
      g.beginPath();
      for (let i = 0; i <= segs; i++) {
        const twist = Math.sin(i * 1.35 + dv.phases[0] * 0.4) * (9 - (i / segs) * 3);
        const tx = pts[i].x + twist;
        const ty = pts[i].y;
        if (i === 0) g.moveTo(tx, ty);
        else g.lineTo(tx, ty);
      }
      g.strokePath();

      // Natural leaf clusters & subtle turquoise dew-buds along vine nodes
      for (let k = 0; k < dv.budOffsets.length; k++) {
        const b = dv.budOffsets[k];
        const idx = Math.min(segs - 1, Math.max(1, Math.round(b.t * segs)));
        const p = pts[idx];
        const lx = p.x + b.side * 9;
        const ly = p.y + 3;
        g.fillStyle(0x284b14, 0.96);
        g.fillEllipse(lx, ly, 16, 7.5);
        g.fillStyle(0x4d7c0f, 0.9);
        g.fillEllipse(lx - b.side * 1.2, ly - 0.8, 11.5, 4.8);
        g.fillStyle(0x84cc16, 0.72);
        g.fillEllipse(lx - b.side * 2, ly - 1.4, 6.5, 2.6);
        if (b.hasBud) {
          g.fillStyle(k % 2 === 0 ? 0x67e8f9 : 0xfef08a, 0.86);
          g.fillCircle(lx + b.side * 5.5, ly - 2, 2.6);
        }
      }
    }
  }

  private updatePlayerWaterFeedback(
    idx: number,
    pos: { x: number; y: number } | null | undefined,
    deltaMs: number
  ): void {
    const tracker = this.playerWaterTrackers[idx];
    const pool = this.waterPool;
    if (!tracker || !pool || !pos) {
      return;
    }

    tracker.wakeCooldownMs = Math.max(0, tracker.wakeCooldownMs - deltaMs);
    const inWater =
      pos.x >= pool.x + 4 &&
      pos.x <= pool.x + pool.width - 4 &&
      pos.y - 16 >= pool.y &&
      pos.y - 16 <= pool.y + pool.height + 16;

    if (!tracker.wasInWater && inWater) {
      this.spawnSplashBurst(pos.x, this.waterSurfaceY + 2, 0.95);
    } else if (tracker.wasInWater && !inWater && Math.abs(pos.x - tracker.lastX) < 120) {
      this.spawnSplashBurst(pos.x, this.waterSurfaceY + 2, 0.72);
    } else if (inWater && tracker.wakeCooldownMs <= 0) {
      const moved = Math.hypot(pos.x - tracker.lastX, pos.y - tracker.lastY);
      if (moved >= 7) {
        tracker.wakeCooldownMs = 210;
        const nearSurface = Math.abs(pos.y - 18 - this.waterSurfaceY) < 42;
        if (nearSurface) {
          this.spawnWaterWakeRing(pos.x, this.waterSurfaceY + 3, 0.78);
        } else {
          this.spawnUnderwaterBubble(pos.x, pos.y - 20);
        }
      }
    }

    tracker.wasInWater = inWater;
    tracker.lastX = pos.x;
    tracker.lastY = pos.y;
  }

  private spawnSplashBurst(x: number, surfaceY: number, intensity: number): void {
    if (this.scene.textures.exists(SHELTER_ASSET_KEYS.FX_SHEET)) {
      const splash = this.scene.add
        .image(x, surfaceY - 3, SHELTER_ASSET_KEYS.FX_SHEET, "fx_splash")
        .setOrigin(0.5, 0.85)
        .setDisplaySize(50 * intensity, 30 * intensity)
        .setAlpha(0.65)
        .setDepth(10.5);
      this.scene.tweens.add({
        targets: splash,
        scaleX: splash.scaleX * 1.32,
        scaleY: splash.scaleY * 1.15,
        alpha: 0,
        duration: 330,
        ease: "Quad.easeOut",
        onComplete: () => splash.destroy(),
      });
    }

    this.spawnWaterWakeRing(x, surfaceY + 2, 1.05 * intensity);

    const dropCount = 5;
    for (let i = 0; i < dropCount; i += 1) {
      const spread = (i - (dropCount - 1) / 2) * 9;
      const drop = this.scene.add
        .circle(x + spread * 0.4, surfaceY - 2, 2.0, 0xbbeff5, 0.8)
        .setDepth(10.6);
      this.scene.tweens.add({
        targets: drop,
        x: x + spread * 1.35,
        y: surfaceY - (13 + (i % 2) * 9) * intensity,
        alpha: 0,
        duration: 300,
        ease: "Quad.easeOut",
        onComplete: () => drop.destroy(),
      });
    }
  }

  private spawnWaterWakeRing(x: number, surfaceY: number, scaleMult: number): void {
    const ring = this.scene.add
      .ellipse(x, surfaceY, 24 * scaleMult, 7 * scaleMult, 0x5eead4, 0.08)
      .setStrokeStyle(1.3, 0xa5f3fc, 0.65)
      .setDepth(5.2);
    this.scene.tweens.add({
      targets: ring,
      scaleX: 2.1,
      scaleY: 1.38,
      alpha: 0,
      duration: 420,
      ease: "Sine.easeOut",
      onComplete: () => ring.destroy(),
    });
  }

  private spawnUnderwaterBubble(x: number, y: number): void {
    const bubble = this.scene.add
      .circle(x + (Math.random() - 0.5) * 14, y, 2.2, 0x99f6e4, 0.6)
      .setStrokeStyle(1, 0xe0f2fe, 0.65)
      .setDepth(5.1);
    const targetY = Math.min(y - 12, this.waterSurfaceY + 4);
    this.scene.tweens.add({
      targets: bubble,
      y: targetY,
      x: bubble.x + (Math.random() - 0.5) * 12,
      alpha: 0,
      duration: 500,
      ease: "Sine.easeOut",
      onComplete: () => bubble.destroy(),
    });
  }

  private getDeckFrac(textureKey: string, frameName: string, fallback = 0.12): number {
    return this.frameLookup.get(`${textureKey}:${frameName}`)?.deckOffsetFrac ?? fallback;
  }

  private ensureDerivedTextures(): void {
    if (typeof document === "undefined") {
      return;
    }

    if (
      !this.scene.textures.exists(WATER_FLOW_TEX_KEY) &&
      this.scene.textures.exists(SHELTER_ASSET_KEYS.FX_SHEET)
    ) {
      const fxTex = this.scene.textures.get(SHELTER_ASSET_KEYS.FX_SHEET);
      const fxSrc = fxTex.getSourceImage() as HTMLImageElement | HTMLCanvasElement | undefined;
      const streamFrame = this.frameLookup.get(`${SHELTER_ASSET_KEYS.FX_SHEET}:fx_water_stream`);
      if (fxSrc && streamFrame) {
        const w = 168;
        const h = 256;
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const mistGrad = ctx.createLinearGradient(0, 0, w, 0);
          mistGrad.addColorStop(0, "rgba(45, 212, 191, 0)");
          mistGrad.addColorStop(0.28, "rgba(103, 232, 249, 0.22)");
          mistGrad.addColorStop(0.5, "rgba(207, 250, 254, 0.34)");
          mistGrad.addColorStop(0.72, "rgba(103, 232, 249, 0.22)");
          mistGrad.addColorStop(1, "rgba(45, 212, 191, 0)");
          ctx.fillStyle = mistGrad;
          ctx.fillRect(0, 0, w, h);

          const ribbons = [
            { dx: 18, dw: 38, dy: 24, dh: 196, alpha: 0.65 },
            { dx: 54, dw: 44, dy: 118, dh: 210, alpha: 0.78 },
            { dx: 80, dw: 36, dy: 0, dh: 185, alpha: 0.68 },
            { dx: 108, dw: 38, dy: 72, dh: 205, alpha: 0.58 },
          ];
          for (const rb of ribbons) {
            ctx.globalAlpha = rb.alpha;
            for (const offsetY of [-h, 0, h]) {
              ctx.drawImage(
                fxSrc,
                streamFrame.x,
                streamFrame.y,
                streamFrame.w,
                streamFrame.h,
                rb.dx,
                rb.dy + offsetY,
                rb.dw,
                rb.dh
              );
            }
          }
          ctx.globalAlpha = 1;
          ctx.globalCompositeOperation = "destination-in";
          const maskGrad = ctx.createLinearGradient(0, 0, w, 0);
          maskGrad.addColorStop(0, "rgba(0,0,0,0)");
          maskGrad.addColorStop(0.18, "rgba(0,0,0,0.82)");
          maskGrad.addColorStop(0.5, "rgba(0,0,0,1)");
          maskGrad.addColorStop(0.82, "rgba(0,0,0,0.82)");
          maskGrad.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = maskGrad;
          ctx.fillRect(0, 0, w, h);
          this.scene.textures.addCanvas(WATER_FLOW_TEX_KEY, canvas);
        }
      }
    }

    if (
      !this.scene.textures.exists(WATER_SHIMMER_TEX_KEY) &&
      this.scene.textures.exists(SHELTER_ASSET_KEYS.FX_SHEET)
    ) {
      const fxTex = this.scene.textures.get(SHELTER_ASSET_KEYS.FX_SHEET);
      const fxSrc = fxTex.getSourceImage() as HTMLImageElement | HTMLCanvasElement | undefined;
      const rippleFrame = this.frameLookup.get(`${SHELTER_ASSET_KEYS.FX_SHEET}:fx_water_ripple`);
      if (fxSrc && rippleFrame) {
        const w = 256;
        const h = 96;
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.globalAlpha = 0.55;
          for (const ox of [-w, 0, w]) {
            ctx.drawImage(fxSrc, rippleFrame.x, rippleFrame.y, rippleFrame.w, rippleFrame.h, ox + 16, 10, 170, 40);
            ctx.drawImage(fxSrc, rippleFrame.x, rippleFrame.y, rippleFrame.w, rippleFrame.h, ox + 132, 44, 155, 36);
          }
          ctx.globalAlpha = 1;
          this.scene.textures.addCanvas(WATER_SHIMMER_TEX_KEY, canvas);
        }
      }
    }

    if (!this.scene.textures.exists(WATER_CAUSTICS_TEX_KEY)) {
      const w = 256;
      const h = 128;
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.strokeStyle = "rgba(153, 246, 228, 0.42)";
        ctx.lineWidth = 1.8;
        for (let row = 0; row < 4; row++) {
          const baseY = 18 + row * 28;
          ctx.beginPath();
          for (let x = 0; x <= w; x += 8) {
            const y = baseY + Math.sin((x / w) * Math.PI * 4 + row * 1.4) * 9;
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
        ctx.strokeStyle = "rgba(165, 243, 252, 0.28)";
        ctx.lineWidth = 1.3;
        for (let i = 0; i < 6; i++) {
          const cx = 24 + i * 42;
          const cy = 36 + (i % 2) * 44;
          ctx.beginPath();
          ctx.ellipse(cx, cy, 24, 9, (i % 2 === 0 ? 1 : -1) * 0.25, 0, Math.PI * 2);
          ctx.stroke();
        }
        this.scene.textures.addCanvas(WATER_CAUSTICS_TEX_KEY, canvas);
      }
    }

    if (!this.scene.textures.exists(SUNBEAM_TEX_KEY)) {
      const w = 240;
      const h = 720;
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        const horiz = ctx.createLinearGradient(0, 0, w, 0);
        horiz.addColorStop(0, "rgba(255, 248, 220, 0)");
        horiz.addColorStop(0.24, "rgba(254, 243, 199, 0.52)");
        horiz.addColorStop(0.5, "rgba(255, 252, 235, 0.88)");
        horiz.addColorStop(0.76, "rgba(254, 243, 199, 0.52)");
        horiz.addColorStop(1, "rgba(255, 248, 220, 0)");
        ctx.fillStyle = horiz;
        ctx.fillRect(0, 0, w, h);

        ctx.globalCompositeOperation = "destination-in";
        const vert = ctx.createLinearGradient(0, 0, 0, h);
        vert.addColorStop(0, "rgba(0,0,0,0)");
        vert.addColorStop(0.08, "rgba(0,0,0,0.92)");
        vert.addColorStop(0.65, "rgba(0,0,0,0.52)");
        vert.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = vert;
        ctx.fillRect(0, 0, w, h);

        this.scene.textures.addCanvas(SUNBEAM_TEX_KEY, canvas);
      }
    }
  }

  /**
   * Layer 1 (Background): Deep emerald-teal misty subterranean forest cavern with distant temple silhouettes.
   */
  private createLayeredEmeraldBackdrop(worldWidth: number, worldHeight: number): void {
    this.trackObj(
      this.scene.add
        .rectangle(worldWidth / 2, worldHeight / 2, worldWidth, worldHeight, 0x06191a, 1)
        .setDepth(-30)
    );

      if (this.scene.textures.exists(AWAKENING_ASSET_KEYS.BG_PANORAMIC)) {
        this.trackObj(
          this.scene.add
            .tileSprite(0, -10, worldWidth, 940, AWAKENING_ASSET_KEYS.BG_PANORAMIC)
            .setOrigin(0, 0)
            .setTileScale(0.92, 0.92)
            .setScrollFactor(0.28, 0.35)
            .setAlpha(0.98)
            .setDepth(-24)
        );
      }

    // Gentle luminous turquoise cavern haze rising from the deep lower forest chasm
    const mistGfx = this.trackObj(this.scene.add.graphics().setDepth(-14));
    mistGfx.fillGradientStyle(0x0b3638, 0x0b3638, 0x041314, 0x041314, 0.0, 0.0, 0.55, 0.55);
    mistGfx.fillRect(0, worldHeight - 420, worldWidth, 420);
  }

  private createSanctuaryMonolith(cx: number, groundY: number): void {
    if (this.scene.textures.exists(AWAKENING_ASSET_KEYS.NATURE_RUINS)) {
      this.placeBottomLandmark(
        AWAKENING_ASSET_KEYS.NATURE_RUINS,
        "awk_broken_ring",
        cx,
        groundY + 6,
        305,
        285,
        0.55,
        0.92,
        0xcce0d0
      );
    }
  }

  private createRuinLandmarks(waterPool: {
    x: number;
    y: number;
    width: number;
    height: number;
  }): void {
    const hasLandmarks = this.scene.textures.exists(SHELTER_ASSET_KEYS.LANDMARKS);
    if (!hasLandmarks) {
      return;
    }

    // Section 1: Starting Awakening courtyard arch (`x = 128, y = 764`)
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.LANDMARKS, "lm_sacred_arch", 128, 764, 212, 192, 0.8, 0.92, 0xcbdad0);

    // Submerged sunken ruin arch inside Waterfall Pool (`x = 1045, y = 900`)
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.LANDMARKS, "lm_sacred_arch", 1045, 900, 195, 152, 1.7, 0.7, 0x5aa6ad);

    // Midground colonnade arches grounding the puzzle gallery
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.LANDMARKS, "lm_sacred_arch", 2295, 764, 232, 212, 0.52, 0.72, 0x8fb0a5);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.LANDMARKS, "lm_sacred_arch", 2755, 764, 246, 226, 0.52, 0.74, 0x97b5aa, true);

    // Abandoned guardian statue overlooking the Echo Nest (`x = 1695, y = 764`)
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.LANDMARKS, "lm_knight_statue", 1695, 764, 174, 174, 0.85, 0.92, 0xc2d1c4);

    // Broken stone arch bridge spanning eastern pool bank (`x = 1385, y = 764`)
    this.placeBottomLandmark(
      SHELTER_ASSET_KEYS.LANDMARKS,
      "lm_stone_bridge",
      waterPool.x + waterPool.width - 75,
      766,
      244,
      154,
      0.62,
      0.86,
      0xc6d6ca
    );

    // Vaulted stone arch framing the upper North Shaft, resting squarely on 1585..1730 platform
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.LANDMARKS, "lm_sacred_arch", 1656, 513, 134, 148, 0.65, 0.86, 0xa8c2b6);

    // High Ruin shrine arch framing Echo Shard 3 (`x = 2435, y = 419`)
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.LANDMARKS, "lm_stone_bridge", 2435, 420, 174, 112, 0.72, 0.86, 0xc6d3c3);

    // East viaduct bridge & Sanctuary Portal Archway (`x = 2940, y = 764`)
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.LANDMARKS, "lm_stone_bridge", 2775, 764, 238, 154, 0.72, 0.88, 0xc8d6c9, true);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.LANDMARKS, "lm_portal_arch", 2940, 764, 232, 212, 0.9, 0.98, 0xdfece4);
  }

  private createUnderwaterRuinsAndPool(waterPool: {
    x: number;
    y: number;
    width: number;
    height: number;
  }): void {
    const surfaceY = this.waterSurfaceY;
    const x0 = waterPool.x;
    const w = waterPool.width;

    // Rich vertical translucent turquoise gradient + soft glowing depth volume
    const volume = this.trackObj(this.scene.add.graphics().setDepth(4.18));
    volume.fillGradientStyle(0x148292, 0x148292, 0x062f3b, 0x062f3b, 0.3, 0.3, 0.56, 0.56);
    volume.fillRect(x0 + 6, surfaceY + 4, w - 12, 134);

    if (this.scene.textures.exists(WATER_SHIMMER_TEX_KEY)) {
      this.waterShimmerTiles = this.trackObj(
        this.scene.add
          .tileSprite(x0 + w / 2, surfaceY + 34, w - 70, 68, WATER_SHIMMER_TEX_KEY)
          .setTint(0x67e8f9)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(0.22)
          .setDepth(4.32)
      );
    }

    if (this.scene.textures.exists(WATER_CAUSTICS_TEX_KEY)) {
      this.waterCausticsTiles = this.trackObj(
        this.scene.add
          .tileSprite(x0 + w / 2, surfaceY + 58, w - 110, 96, WATER_CAUSTICS_TEX_KEY)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(0.32)
          .setDepth(4.35)
      );
    }

    // Gentle underwater light beams penetrating diagonally from surface
    if (this.scene.textures.exists(SUNBEAM_TEX_KEY)) {
      for (const urx of [895, 1085]) {
        this.trackObj(
          this.scene.add
            .image(urx, surfaceY - 4, SUNBEAM_TEX_KEY)
            .setOrigin(0.5, 0)
            .setDisplaySize(130, 126)
            .setAngle(-9)
            .setTint(0x99f6e4)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setAlpha(0.22)
            .setDepth(4.38)
        );
      }
    }

    if (this.scene.textures.exists(AWAKENING_ASSET_KEYS.TEMPLE_PACK)) {
      this.placeBottomLandmark(AWAKENING_ASSET_KEYS.TEMPLE_PACK, "awk_crystal_flora", 955, 898, 92, 86, 3.22, 0.84, 0x86f5ec);
      this.placeBottomLandmark(AWAKENING_ASSET_KEYS.TEMPLE_PACK, "awk_crystal_flora", 1142, 898, 88, 82, 3.22, 0.84, 0x86f5ec, true);
    }

    if (this.scene.textures.exists(SHELTER_ASSET_KEYS.DECORATIONS)) {
      this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_cyan_fern", 785, 856, 58, 56, 3.2, 0.78, 0x7aeae4);
      this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_shrooms_cyan", 905, 898, 46, 54, 3.2, 0.88, 0x8ef7ee);
      this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_shrooms_cyan", 1205, 898, 44, 52, 3.2, 0.88, 0x8ef7ee, true);
      this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_cyan_fern", 1318, 856, 56, 54, 3.2, 0.78, 0x7aeae4, true);

      this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_moss_ledges", 700, 814, 112, 46, 2.9, 0.9, 0x628c92);
      this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_moss_ledges", 795, 864, 110, 44, 2.9, 0.88, 0x5c858b);
      this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_moss_ledges", 1305, 864, 110, 44, 2.9, 0.88, 0x5c858b, true);
      this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_moss_ledges", 1400, 814, 112, 46, 2.9, 0.9, 0x628c92, true);

      this.placeBottomLandmark(SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_stone_steps", 1045, 904, 122, 42, 2.8, 0.92, 0x6f989c);
    }

    if (this.scene.textures.exists(SHELTER_ASSET_KEYS.FX_SHEET)) {
      for (const orb of [
        { x: 896, y: 790, w: 215, h: 112, alpha: 0.16 },
        { x: 1045, y: 856, w: 205, h: 115, alpha: 0.18 },
        { x: 745, y: 785, w: 135, h: 80, alpha: 0.11 },
        { x: 1315, y: 785, w: 145, h: 80, alpha: 0.11 },
      ]) {
        const glow = this.trackObj(
          this.scene.add
            .image(orb.x, orb.y, SHELTER_ASSET_KEYS.FX_SHEET, "fx_cyan_orb")
            .setDisplaySize(orb.w, orb.h)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setAlpha(orb.alpha)
            .setDepth(4.28)
        );
        this.pulsingFx.push({
          sprite: glow,
          baseAlpha: orb.alpha * 0.82,
          ampAlpha: orb.alpha * 0.25,
          baseScale: glow.scaleX,
          ampScale: glow.scaleX * 0.04,
          phase: Math.random() * Math.PI * 2,
          speed: 1.45,
        });
      }
    }

    this.waterSurfaceGfx = this.trackObj(this.scene.add.graphics().setDepth(4.55));
    this.redrawAnimatedWaterSurface();

    for (let i = 0; i < 18; i += 1) {
      const mx = x0 + 50 + ((w - 100) * i) / 17;
      const maxDepth = mx > 830 && mx < 1270 ? 890 : 842;
      const startY = Phaser.Math.Between(surfaceY + 14, maxDepth);
      const radius = i % 3 === 0 ? 2.2 : 1.6;
      const dot = this.trackObj(
        this.scene.add
          .circle(mx, startY, radius, i % 2 === 0 ? 0x67e8f9 : 0x5eead4, 0.54)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(4.5)
      );
      this.waterMotes.push({
        dot,
        baseX: mx,
        vy: -10 - (i % 4) * 3.2,
        phase: i * 0.8,
        speed: 1.35 + (i % 3) * 0.3,
        minY: surfaceY + 8,
        resetY: maxDepth,
        baseAlpha: 0.5,
      });
    }
  }

  private redrawAnimatedWaterSurface(): void {
    const gfx = this.waterSurfaceGfx;
    const pool = this.waterPool;
    if (!gfx || !pool) {
      return;
    }

    gfx.clear();
    const xStart = pool.x - 4;
    const xEnd = pool.x + pool.width + 4;
    const step = 16;
    const baseY = this.waterSurfaceY;

    const waveAt = (x: number) =>
      Math.sin(x * 0.022 + this.animPhase * 1.4) * 2.6 +
      Math.cos(x * 0.052 - this.animPhase * 0.95) * 1.15;

    gfx.fillStyle(0x0f5f6e, 0.24);
    gfx.beginPath();
    gfx.moveTo(xStart, 806);
    for (let x = xStart; x <= xEnd; x += step) {
      gfx.lineTo(x, baseY + waveAt(x));
    }
    gfx.lineTo(xEnd, 806);
    gfx.closePath();
    gfx.fillPath();

    gfx.lineStyle(4.5, 0x2dd4bf, 0.34);
    gfx.beginPath();
    for (let x = xStart + 6; x <= xEnd - 6; x += step) {
      const y = baseY + waveAt(x) + 2;
      if (x === xStart + 6) gfx.moveTo(x, y);
      else gfx.lineTo(x, y);
    }
    gfx.strokePath();

    gfx.lineStyle(1.6, 0xa5f3fc, 0.72);
    gfx.beginPath();
    for (let x = xStart + 6; x <= xEnd - 6; x += step) {
      const y = baseY + waveAt(x);
      if (x === xStart + 6) gfx.moveTo(x, y);
      else gfx.lineTo(x, y);
    }
    gfx.strokePath();

    gfx.fillStyle(0x99f6e4, 0.14);
    for (const rx of [792, 1022, 1258]) {
      const shift = Math.sin(this.animPhase + rx * 0.01) * 7;
      gfx.fillEllipse(rx + shift, baseY + 13, 86, 5.5);
    }
  }

  /**
   * Circular mossy stone waterfall oculus anchored directly inside overarching ceiling tree roots
   * (`x = 898`), pouring multi-layer turquoise cascades cleanly into pool ripples.
   */
  private createAnchoredOculusWaterfall(): void {
    const fallX = 898;
    const topY = 338;
    const poolTopY = this.waterSurfaceY + 4;
    const fallH = poolTopY - topY;

    // Stone aqueduct pier & twisted root arch cradling the circular waterfall oculus clearly inside normal camera view
    if (this.scene.textures.exists(AWAKENING_ASSET_KEYS.TEMPLE_PACK)) {
      this.placeBottomLandmark(
        AWAKENING_ASSET_KEYS.TEMPLE_PACK,
        "awk_fluted_pillar",
        fallX,
        365,
        132,
        345,
        2.12,
        0.72,
        0x5a736e
      );
    }

    if (this.scene.textures.exists(SHELTER_ASSET_KEYS.CLIMB_ROOTS)) {
      this.trackObj(
        this.scene.add
          .image(fallX, 275, SHELTER_ASSET_KEYS.CLIMB_ROOTS, "climb_arch_root")
          .setOrigin(0.5, 0.5)
          .setDisplaySize(280, 200)
          .setTint(0x7c8f83)
          .setAlpha(0.92)
          .setDepth(2.25)
      );
    }

    if (this.scene.textures.exists(AWAKENING_ASSET_KEYS.TEMPLE_PACK)) {
      this.trackObj(
        this.scene.add
          .image(fallX, 248, AWAKENING_ASSET_KEYS.TEMPLE_PACK, "awk_oculus_waterfall")
          .setOrigin(0.5, 0)
          .setDisplaySize(176, 138)
          .setDepth(2.46)
      );
    }

    if (this.scene.textures.exists(WATER_FLOW_TEX_KEY)) {
      this.waterfallBackVeil = this.trackObj(
        this.scene.add
          .tileSprite(fallX, topY + fallH / 2, 114, fallH, WATER_FLOW_TEX_KEY)
          .setTint(0x7ac3c8)
          .setAlpha(0.34)
          .setDepth(1.88)
      );

      this.waterfallMainStream = this.trackObj(
        this.scene.add
          .tileSprite(fallX + 2, topY + fallH / 2 + 2, 68, fallH - 4, WATER_FLOW_TEX_KEY)
          .setTint(0xb5eef2)
          .setAlpha(0.54)
          .setDepth(4.26)
      );

      this.waterfallWispStream = this.trackObj(
        this.scene.add
          .tileSprite(fallX + 10, topY + fallH / 2 + 4, 38, fallH - 8, WATER_FLOW_TEX_KEY)
          .setTint(0xe0f8fa)
          .setAlpha(0.34)
          .setDepth(4.31)
      );

      const sideH = poolTopY - 648;
      this.waterfallSideStream = this.trackObj(
        this.scene.add
          .tileSprite(1088, 648 + sideH / 2, 28, sideH, WATER_FLOW_TEX_KEY)
          .setTint(0xa0dde0)
          .setAlpha(0.38)
          .setDepth(4.28)
      );
    }

    if (this.scene.textures.exists(SHELTER_ASSET_KEYS.FX_SHEET)) {
      for (const pl of [
        { x: fallX, y: poolTopY + 3, w: 205, h: 64, frame: "fx_water_ripple", alpha: 0.44 },
        { x: fallX, y: poolTopY - 6, w: 142, h: 64, frame: "fx_splash", alpha: 0.48 },
        { x: 1088, y: poolTopY + 2, w: 72, h: 28, frame: "fx_water_ripple", alpha: 0.34 },
      ]) {
        const spr = this.trackObj(
          this.scene.add
            .image(pl.x, pl.y, SHELTER_ASSET_KEYS.FX_SHEET, pl.frame)
            .setDisplaySize(pl.w, pl.h)
            .setAlpha(pl.alpha)
            .setDepth(4.65)
        );
        this.waterfallMistPlumes.push({
          sprite: spr,
          baseAlpha: pl.alpha * 0.72,
          ampAlpha: pl.alpha * 0.26,
          baseScale: spr.scaleX,
          ampScale: spr.scaleX * 0.08,
          phase: Math.random() * Math.PI * 2,
          speed: 2.5,
        });
      }

      for (const mist of [
        { x: fallX - 24, y: poolTopY - 18, size: 165, alpha: 0.18 },
        { x: fallX + 26, y: poolTopY - 14, size: 155, alpha: 0.16 },
      ]) {
        const spr = this.trackObj(
          this.scene.add
            .image(mist.x, mist.y, SHELTER_ASSET_KEYS.FX_SHEET, "fx_cyan_spores")
            .setBlendMode(Phaser.BlendModes.ADD)
            .setDisplaySize(mist.size, mist.size * 0.8)
            .setAlpha(mist.alpha)
            .setDepth(4.62)
        );
        this.waterfallMistPlumes.push({
          sprite: spr,
          baseAlpha: mist.alpha * 0.75,
          ampAlpha: mist.alpha * 0.28,
          baseScale: spr.scaleX,
          ampScale: spr.scaleX * 0.05,
          phase: Math.random() * Math.PI * 2,
          speed: 1.6,
        });
      }
    }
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
    tint = 0xffffff,
    flipX = false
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
   * Grounds every platform with fluted stone temple columns or gnarled ancient tree roots,
   * and builds physics-reactive organic multi-segment climbable vines for `climbZones[0..2]`.
   */
  private createDynamicVineShaftsAndSupports(
    climbZones: ReadonlyArray<{ x: number; y: number; width: number; height: number }>
  ): void {
    const hasClimbRoots = this.scene.textures.exists(SHELTER_ASSET_KEYS.CLIMB_ROOTS);
    const hasTemplePack = this.scene.textures.exists(AWAKENING_ASSET_KEYS.TEMPLE_PACK);

    // Fluted classical temple pillars supporting stepped water platforms & elevated ledges cleanly to ground
    if (hasTemplePack) {
      const pillars = [
        { x: 422, bottomY: 764, w: 68, h: 108, depth: 1.12, tint: 0xc2d1c4 }, // Shard 1 ledge -> terrace
        { x: 792, bottomY: 910, w: 86, h: 202, depth: 2.32, tint: 0x7da4a6 }, // pool left pillar
        { x: 1022, bottomY: 924, w: 94, h: 272, depth: 2.32, tint: 0x82aaaa }, // pool center pillar
        { x: 1258, bottomY: 910, w: 86, h: 202, depth: 2.32, tint: 0x7da4a6 }, // pool right pillar
        { x: 1658, bottomY: 764, w: 86, h: 254, depth: 1.15, tint: 0xc0cfc2 }, // north shaft terrace pier
        { x: 1965, bottomY: 764, w: 92, h: 184, depth: 1.14, tint: 0xc4d3c5 }, // Plate A support column
        { x: 2180, bottomY: 764, w: 88, h: 214, depth: 1.14, tint: 0xc2d0c3 }, // bridge shelf column
        { x: 2435, bottomY: 764, w: 92, h: 348, depth: 1.12, tint: 0xbacbbd }, // Shard 3 tower column
        { x: 2725, bottomY: 764, w: 92, h: 254, depth: 1.12, tint: 0xbecdc0 }, // east ledge column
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
          0.95,
          p.tint
        );
      }
    }

    if (hasClimbRoots) {
      // Twisting ancient tree trunks wrapping around pillars and extending overhead boughs to anchor vines
      const rootSupports = [
        { x: 1648, y: 634, w: 96, h: 250, frame: "climb_stone_roots", tint: 0x9aa89c },
        { x: 1940, y: 655, w: 146, h: 235, frame: "climb_fork_trunk", tint: 0xaab8aa }, // branches left toward Vine 0!
        { x: 2405, y: 580, w: 140, h: 375, frame: "climb_stone_roots", tint: 0xa8b6a9 }, // supports Shard 3 & branches left toward Vine 2!
        { x: 2730, y: 635, w: 128, h: 255, frame: "climb_fork_trunk", tint: 0xaeb8ad },
      ];
      for (const s of rootSupports) {
        this.trackObj(
          this.scene.add
            .image(s.x, s.y, SHELTER_ASSET_KEYS.CLIMB_ROOTS, s.frame)
            .setOrigin(0.5, 0.5)
            .setDisplaySize(s.w, s.h)
            .setTint(s.tint)
            .setAlpha(0.84)
            .setDepth(1.22)
        );
      }

      // Massive overarching World-Tree root arch spanning top of climb Zone 1 & Gatehouse divide
      this.trackObj(
        this.scene.add
          .image(1764, 155, SHELTER_ASSET_KEYS.CLIMB_ROOTS, "climb_arch_root")
          .setOrigin(0.5, 0.5)
          .setDisplaySize(320, 210)
          .setTint(0x7c8e82)
          .setAlpha(0.9)
          .setDepth(2.38)
      );
      this.trackObj(
        this.scene.add
          .image(2560, 215, SHELTER_ASSET_KEYS.CLIMB_ROOTS, "climb_arch_root")
          .setOrigin(0.5, 0.5)
          .setDisplaySize(290, 270)
          .setFlipX(true)
          .setTint(0x75887c)
          .setAlpha(0.88)
          .setDepth(2.4)
      );
      this.trackObj(
        this.scene.add
          .image(3015, 545, SHELTER_ASSET_KEYS.CLIMB_ROOTS, "climb_arch_root")
          .setOrigin(0.5, 0.5)
          .setDisplaySize(390, 460)
          .setFlipX(true)
          .setTint(0x88998e)
          .setAlpha(0.68)
          .setDepth(0.65)
      );
    }

    // Horizontal twisted boughs growing DIRECTLY out of nearby pillars/ledges to hold Vine 0 and Vine 2 (zero floating sticks!)
    if (hasClimbRoots) {
      this.trackObj(
        this.scene.add
          .image(1885, 558, SHELTER_ASSET_KEYS.CLIMB_ROOTS, "climb_branch_horiz")
          .setOrigin(0.5, 0.5)
          .setDisplaySize(195, 52)
          .setTint(0x8c9e8d)
          .setDepth(3.15)
      );
      this.trackObj(
        this.scene.add
          .image(2365, 398, SHELTER_ASSET_KEYS.CLIMB_ROOTS, "climb_branch_horiz")
          .setOrigin(0.5, 0.5)
          .setDisplaySize(215, 54)
          .setFlipX(true)
          .setTint(0x8c9e8d)
          .setDepth(3.15)
      );
    }

    // Build dynamic curved living vines for every climbZone
    for (let i = 0; i < climbZones.length; i++) {
      const cz = climbZones[i];
      const cx = cz.x + cz.width / 2;
      const topY = cz.y - 6;
      const height = cz.height + 10;
      const segs = 10;
      const phases = Array.from({ length: segs + 1 }, (_, k) => i * 1.3 + k * 0.48);
      const speeds = Array.from({ length: segs + 1 }, (_, k) => 1.05 + (k % 3) * 0.22);
      const bendOffsets = new Array(segs + 1).fill(0);
      const budCount = Math.max(6, Math.round(height / 36));
      const budOffsets = Array.from({ length: budCount }, (_, k) => ({
        t: (k + 0.7) / (budCount + 0.5),
        side: k % 2 === 0 ? 1 : -1,
        hasBud: k % 3 === 1,
      }));
      const gfx = this.trackObj(this.scene.add.graphics().setDepth(3.38));
      this.dynamicClimbVines.push({
        gfx,
        cx,
        topY,
        height,
        phases,
        speeds,
        bendOffsets,
        budOffsets,
      });
    }
  }

  private createRuinedMasonryTerrain(
    blocks: StoneBlockSpec[],
    waterPool: { x: number; y: number; width: number; height: number }
  ): void {
    const hasTiles = this.scene.textures.exists(SHELTER_ASSET_KEYS.PLATFORM_TILES);
    const hasTemplePack = this.scene.textures.exists(AWAKENING_ASSET_KEYS.TEMPLE_PACK);
    const terrainBack = this.trackObj(this.scene.add.graphics().setDepth(2));

    // Submerged foundation masonry beneath pool stairs
    terrainBack.fillGradientStyle(0x132c33, 0x132c33, 0x09171b, 0x09171b, 0.94, 0.94, 1, 1);
    terrainBack.fillRect(640, 804, 190, 156);
    terrainBack.fillRect(1270, 804, 190, 156);
    terrainBack.fillRect(830, 896, 440, 64);

    const stoneTint = 0xd7e3d6;
    const submergedTint = 0x7da8ac;

    for (const b of blocks) {
      // 1. Boundary & Divider Walls (`width <= 60 and height >= 160`)
      if (b.width <= 60 && b.height >= 160) {
        const isCenterGateDivider = b.left > 2400 && b.left < 2700;
        if (isCenterGateDivider) {
          // Wrap divider cleanly inside fluted stone gatehouse column reaching into ceiling
          terrainBack.fillStyle(0x0d1715, 0.95);
          terrainBack.fillRect(b.left, b.top, b.width, b.height);
          if (hasTemplePack) {
            this.placeBottomLandmark(
              AWAKENING_ASSET_KEYS.TEMPLE_PACK,
              "awk_fluted_pillar",
              b.left + b.width / 2,
              b.top + b.height + 4,
              b.width + 24,
              b.height + 64,
              2.55,
              0.92,
              0x8ca092
            );
          }
          continue;
        }
        terrainBack.fillStyle(0x0f181a, 1);
        terrainBack.fillRect(b.left, b.top, b.width, b.height);
        if (hasTiles) {
          const isRightEdge = b.left > 3000;
          const segmentH = 148;
          const count = Math.max(1, Math.ceil(b.height / segmentH));
          for (let i = 0; i < count; i += 1) {
            const segY = b.top + i * segmentH;
            const remainingH = Math.min(segmentH + 14, b.top + b.height - segY + 8);
            this.trackObj(
              this.scene.add
                .image(b.left + b.width / 2, segY, SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_pillar_wall")
                .setOrigin(0.5, 0)
                .setDisplaySize(b.width + 12, remainingH)
                .setFlipX(isRightEdge)
                .setTint(0x63736b)
                .setAlpha(0.92)
                .setDepth(2.6)
            );
          }
        }
        continue;
      }

      // 2. Ground Temple Retaining Masonry (`top >= 760`): full IMAGE-2 stone brick foundation!
      const isSubmergedStep = b.top > 760 && b.left >= 640 && b.left < 1460;
      if (b.height >= 56 && b.top >= 760) {
        terrainBack.fillGradientStyle(
          isSubmergedStep ? 0x132c33 : 0x1e2824,
          isSubmergedStep ? 0x132c33 : 0x1e2824,
          0x0b1210,
          0x0b1210,
          1,
          1,
          1,
          1
        );
        terrainBack.fillRect(b.left, b.top + 14, b.width, Math.max(12, b.height - 14));

        if (!isSubmergedStep && hasTemplePack && b.width >= 300) {
          // Draw solid coursed chiseled stone masonry across the full retaining foundation (`760..960`)
          // so bottom ashlar blocks have zero sawtooth black gaps beneath `awk_masonry_slab` accents
          this.drawAshlarFoundationCourses(terrainBack, b.left, b.top + 16, b.width, b.height - 16);

          const slabW = 248;
          const slabH = 148;
          let mx = b.left;
          let mIdx = 0;
          while (mx < b.left + b.width - 12) {
            const rem = b.left + b.width - mx;
            const drawW = Math.min(slabW, rem + 18);
            this.trackObj(
              this.scene.add
                .image(mx - 6, b.top - 4, AWAKENING_ASSET_KEYS.TEMPLE_PACK, "awk_masonry_slab")
                .setOrigin(0, 0.08)
                .setDisplaySize(drawW, slabH)
                .setFlipX(mIdx % 2 === 1)
                .setTint(0xbfcec0)
                .setDepth(2.7)
            );
            mx += Math.max(64, slabW - 56);
            mIdx += 1;
          }
        } else if (hasTiles) {
          this.dressHorizontalPlatformSurface(b, isSubmergedStep ? submergedTint : stoneTint);
        }
        continue;
      }

      // 3. Elevated stone ledges & training platforms
      if (hasTiles) {
        this.dressHorizontalPlatformSurface(b, isSubmergedStep ? submergedTint : stoneTint);
      }
    }

    if (this.scene.textures.exists(SHELTER_ASSET_KEYS.DECORATIONS)) {
      this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_moss_floor", waterPool.x + 8, waterPool.y + 18, 78, 36, 4.7, 0.9, 0x9bb2a9);
      this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_moss_floor", waterPool.x + waterPool.width - 8, waterPool.y + 18, 78, 36, 4.7, 0.9, 0x9bb2a9, true);
    }
  }

  private drawAshlarFoundationCourses(
    gfx: Phaser.GameObjects.Graphics,
    left: number,
    top: number,
    width: number,
    height: number
  ): void {
    const rowH = 34;
    const rows = Math.ceil(height / rowH);
    const palette = [0x2c362e, 0x263028, 0x212a23, 0x2f3830];
    for (let r = 0; r < rows; r += 1) {
      const ry = top + r * rowH;
      const rh = Math.min(rowH - 2, top + height - ry);
      if (rh <= 2) break;
      const fade = Math.max(0.35, 1 - r * 0.12);
      const stagger = r % 2 === 0 ? 0 : -38;
      let bx = left + stagger;
      let c = 0;
      while (bx < left + width) {
        const bw = 72 + ((r * 19 + c * 29) % 28);
        const clipL = Math.max(left, bx);
        const clipR = Math.min(left + width, bx + bw - 2);
        if (clipR - clipL > 4) {
          const base = palette[(r + c) % palette.length];
          gfx.fillStyle(base, 0.96 * fade);
          gfx.fillRoundedRect(clipL, ry, clipR - clipL, rh, 3);
          gfx.lineStyle(1, 0x4b5c4d, 0.28 * fade);
          gfx.lineBetween(clipL + 2, ry + 1, clipR - 2, ry + 1);
          if ((r + c) % 4 === 0 && r < 3) {
            gfx.fillStyle(0x3f6212, 0.36 * fade);
            gfx.fillRect(clipL + 4, ry, Math.min(18, clipR - clipL - 6), 4);
          }
        }
        bx += bw;
        c += 1;
      }
    }
  }

  private dressHorizontalPlatformSurface(b: StoneBlockSpec, tint: number): void {
    if (b.left >= 640 && b.left < 1460 && b.top > 760) {
      const frame = b.width <= 130 ? "plat_stone_steps" : b.width >= 300 ? "plat_moss_long" : "plat_moss_med";
      const deckFrac = this.getDeckFrac(SHELTER_ASSET_KEYS.PLATFORM_TILES, frame, 0.12);
      this.trackObj(
        this.scene.add
          .image(b.left + b.width / 2, b.top, SHELTER_ASSET_KEYS.PLATFORM_TILES, frame)
          .setOrigin(0.5, deckFrac)
          .setDisplaySize(b.width + 14, frame === "plat_moss_long" ? 90 : 68)
          .setTint(tint)
          .setDepth(2.75)
      );
      return;
    }

    if (b.width <= 240 && b.height <= 48) {
      const frame =
        b.left === 1860
          ? "plat_root_supported"
          : b.left === 2100
            ? "plat_root_branch"
            : b.left === 2370
              ? "plat_thin_slab"
              : b.left === 2680
                ? "plat_broken_stair"
                : b.width >= 165
                  ? "plat_moss_med"
                  : "plat_moss_small";
      const deckFrac = this.getDeckFrac(SHELTER_ASSET_KEYS.PLATFORM_TILES, frame, 0.115);
      this.trackObj(
        this.scene.add
          .image(b.left + b.width / 2, b.top, SHELTER_ASSET_KEYS.PLATFORM_TILES, frame)
          .setOrigin(0.5, deckFrac)
          .setDisplaySize(b.width + 18, frame === "plat_root_supported" ? 104 : 74)
          .setTint(tint)
          .setDepth(3)
      );
      return;
    }

    const wideSequence = ["plat_moss_long", "plat_moss_med", "plat_moss_long"];
    let cursorX = b.left;
    let idx = 0;
    const endX = b.left + b.width;
    const tileH = 112;

    while (cursorX < endX - 6) {
      const remaining = endX - cursorX;
      let frame = wideSequence[idx % wideSequence.length];
      let targetW = frame === "plat_moss_long" ? 390 : 285;
      let isFinalCap = false;

      if (b.left === 0 && b.width === 640 && remaining <= 240) {
        frame = "plat_crumbled_right";
        targetW = Math.max(84, remaining + 12);
        isFinalCap = true;
      } else if (remaining <= 290) {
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
          .setTint(tint)
          .setDepth(2.85 + (idx % 2) * 0.03)
      );

      if (isFinalCap) break;
      cursorX += Math.max(48, targetW - 20);
      idx += 1;
    }
  }

  /**
   * Continuous irregular rocky & emerald leafy cavern ceiling with realistic skylight gaps
   * and softly swaying overhead hanging vines.
   */
  private createIrregularCavernCeilingAndVines(): void {
    const gfx = this.trackObj(this.scene.add.graphics().setDepth(2.3));
    gfx.fillStyle(0x0b1412, 1);
    gfx.beginPath();
    gfx.moveTo(0, 0);
    gfx.lineTo(3200, 0);
    gfx.lineTo(3200, 82);
    // Irregular craggy rock contour dipping & thinning around skylight fissures (355, 905, 1595, 2150, 2885)
    for (let x = 3200; x >= 0; x -= 60) {
      const nearSkylight = [355, 905, 1595, 2150, 2885].some((sx) => Math.abs(x - sx) < 95);
      const y = nearSkylight ? 34 + ((x * 7) % 18) : 64 + Math.sin(x * 0.015) * 18 + ((x * 13) % 14);
      gfx.lineTo(x, y);
    }
    gfx.closePath();
    gfx.fillPath();

    if (this.scene.textures.exists(AWAKENING_ASSET_KEYS.TEMPLE_PACK)) {
      const clusters = [
        { x: 165, w: 430, h: 225, flip: false },
        { x: 560, w: 410, h: 220, flip: true },
        { x: 1210, w: 420, h: 228, flip: false },
        { x: 1475, w: 280, h: 205, flip: true },
        { x: 1850, w: 420, h: 225, flip: false },
        { x: 2440, w: 430, h: 230, flip: true },
        { x: 2740, w: 290, h: 210, flip: false },
        { x: 3060, w: 360, h: 225, flip: true },
      ];
      for (const c of clusters) {
        this.trackObj(
          this.scene.add
            .image(c.x, -8, AWAKENING_ASSET_KEYS.TEMPLE_PACK, "awk_leafy_ceiling")
            .setOrigin(0.5, 0)
            .setDisplaySize(c.w, c.h)
            .setFlipX(c.flip)
            .setDepth(2.48)
        );
      }
    }

    if (this.scene.textures.exists(AWAKENING_ASSET_KEYS.NATURE_RUINS)) {
      const vines = [
        { x: 120, y: 84, w: 112, h: 118, flip: false, depth: 2.52 },
        { x: 525, y: 88, w: 128, h: 132, flip: true, depth: 2.52 },
        { x: 1190, y: 86, w: 122, h: 126, flip: false, depth: 2.52 },
        { x: 1475, y: 82, w: 108, h: 114, flip: true, depth: 2.52 },
        { x: 1935, y: 88, w: 124, h: 130, flip: false, depth: 2.52 },
        { x: 2445, y: 88, w: 120, h: 125, flip: true, depth: 2.52 },
        { x: 2735, y: 84, w: 116, h: 122, flip: false, depth: 2.52 },
        // Under-ledge small trailing tendrils anchored strictly under elevated stone slabs
        { x: 1905, y: 604, w: 84, h: 86, flip: true, depth: 2.95 },
        { x: 2635, y: 534, w: 84, h: 86, flip: false, depth: 2.95 },
      ];
      for (let i = 0; i < vines.length; i++) {
        const v = vines[i];
        const spr = this.trackObj(
          this.scene.add
            .image(v.x, v.y, AWAKENING_ASSET_KEYS.NATURE_RUINS, "awk_hanging_vine_curved")
            .setOrigin(0.5, 0)
            .setDisplaySize(v.w, v.h)
            .setFlipX(v.flip)
            .setTint(0xa7d996)
            .setAlpha(0.92)
            .setDepth(v.depth)
        );
        this.swayingVines.push({
          sprite: spr,
          baseAngle: 0,
          ampDeg: 2.4,
          phase: i * 0.9,
          speed: 1.05 + (i % 3) * 0.18,
        });
      }
    }
  }

  private createEchoNestShrine(x: number, groundY: number): void {
    if (this.scene.textures.exists(AWAKENING_ASSET_KEYS.TEMPLE_PACK)) {
      this.placeBottomLandmark(AWAKENING_ASSET_KEYS.TEMPLE_PACK, "awk_crystal_flora", x, groundY + 4, 118, 92, 3.25, 0.98, 0xb8fff6);
    }

    if (this.scene.textures.exists(SHELTER_ASSET_KEYS.FX_SHEET)) {
      const aura = this.trackObj(
        this.scene.add
          .image(x, groundY - 34, SHELTER_ASSET_KEYS.FX_SHEET, "fx_cyan_orb")
          .setDisplaySize(164, 152)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(0.22)
          .setDepth(4.15)
      );
      this.pulsingFx.push({
        sprite: aura,
        baseAlpha: 0.18,
        ampAlpha: 0.08,
        baseScale: aura.scaleX,
        ampScale: aura.scaleX * 0.05,
        phase: 0.5,
        speed: 1.5,
      });
    }
  }

  private createGroundedFloraAndRuins(waterPool: {
    x: number;
    y: number;
    width: number;
    height: number;
  }): void {
    const hasTemple = this.scene.textures.exists(AWAKENING_ASSET_KEYS.TEMPLE_PACK);
    const hasDec = this.scene.textures.exists(SHELTER_ASSET_KEYS.DECORATIONS);
    const stoneTint = 0xc9d6c8;

    if (hasTemple) {
      for (const cf of [
        { x: 590, y: 764, w: 94, h: 80, flip: false },
        { x: 1495, y: 764, w: 96, h: 82, flip: true },
        { x: 2365, y: 764, w: 98, h: 84, flip: false },
        { x: 2825, y: 764, w: 102, h: 86, flip: true },
      ]) {
        this.placeBottomLandmark(AWAKENING_ASSET_KEYS.TEMPLE_PACK, "awk_crystal_flora", cf.x, cf.y, cf.w, cf.h, 3.12, 0.96, 0xd8fff8, cf.flip);
      }
    }

    if (!hasDec) return;

    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_broken_pillar", 268, 764, 84, 195, 1.4, 0.9, stoneTint);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_statue_head", 388, 764, 122, 82, 1.9, 0.92, stoneTint);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_broken_pillar", 548, 764, 78, 178, 1.4, 0.86, stoneTint, true);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_broken_pillar", 1805, 764, 84, 195, 1.4, 0.88, stoneTint);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_broken_pillar", 2215, 764, 88, 205, 1.35, 0.88, stoneTint, true);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_statue_head", 2445, 764, 118, 78, 1.8, 0.88, stoneTint, true);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_broken_pillar", 3095, 764, 92, 235, 1.25, 0.88, stoneTint, true);

    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_rooted_vase", 180, 764, 52, 64, 2.2, 0.9, stoneTint);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_rune_stone", 478, 764, 70, 74, 2.2, 0.9, stoneTint);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_rooted_vase", 1910, 582, 48, 60, 2.2, 0.88, stoneTint);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_rune_stone", 2380, 417, 54, 58, 2.2, 0.9, stoneTint);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_rooted_vase", 2708, 637, 46, 56, 2.2, 0.9, stoneTint);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_rune_stone", 3052, 764, 68, 74, 2.2, 0.9, stoneTint, true);

    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_amber_crystal", 2688, 764, 54, 56, 2.4, 0.92);

    // Warm lanterns strictly hung inside archway apexes & stone wall sconces flanking the Golden Doorway
    for (const ln of [
      { x: 128, y: 632 },
      { x: 2492, y: 586 },
      { x: 2630, y: 586 },
      { x: 2940, y: 610 },
    ]) {
      this.trackObj(
        this.scene.add
          .image(ln.x, ln.y, SHELTER_ASSET_KEYS.DECORATIONS, "dec_lantern")
          .setOrigin(0.5, 0)
          .setDisplaySize(40, 52)
          .setAlpha(0.95)
          .setDepth(3.6)
      );
    }

    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_cyan_fern", waterPool.x - 14, 764, 72, 68, 3.1, 0.9);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_cyan_fern", waterPool.x + waterPool.width + 18, 764, 74, 70, 3.1, 0.9, 0xffffff, true);
    this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_cyan_fern", 3085, 764, 70, 66, 3.1, 0.88, 0xffffff, true);

    for (const m of [
      { x: 312, y: 769, frame: "dec_shrooms_amber" },
      { x: 765, y: 702, frame: "dec_shrooms_cyan" },
      { x: 1005, y: 646, frame: "dec_shrooms_cyan" },
      { x: 1245, y: 702, frame: "dec_shrooms_cyan" },
      { x: 1656, y: 518, frame: "dec_shrooms_cyan" },
      { x: 2152, y: 558, frame: "dec_shrooms_amber" },
      { x: 2432, y: 423, frame: "dec_shrooms_amber" },
      { x: 2698, y: 518, frame: "dec_shrooms_amber" },
      { x: 3020, y: 769, frame: "dec_shrooms_cyan" },
    ]) {
      this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, m.frame, m.x, m.y, 44, 54, 3.1, 0.88);
    }

    for (const mx of [210, 495, 1520, 1740, 1980, 2380, 2720, 3040]) {
      this.placeBottomLandmark(SHELTER_ASSET_KEYS.DECORATIONS, "dec_moss_floor", mx, 769, 170, 44, 3.15, 0.82, stoneTint);
    }
  }

  /**
   * Volumetric golden sunlight shafts descending visibly from the cavern skylight openings,
   * illuminating gentle pollen dust, falling leaves, ceiling droplets, and luminous butterflies.
   */
  private createSunbeamsAndLivingLife(
    worldWidth: number,
    waterPool: { x: number; y: number; width: number; height: number }
  ): void {
    // 1. Clear warm volumetric sunlight rays anchored precisely to ceiling fissure openings
    if (this.scene.textures.exists(SUNBEAM_TEX_KEY)) {
      const rays = [
        { x: 345, y: 24, w: 220, h: 740, angle: -13, alpha: 0.36, tint: 0xfef3c7 },
        { x: 915, y: 24, w: 265, h: 760, angle: -11, alpha: 0.42, tint: 0xecfdf5 },
        { x: 1585, y: 24, w: 235, h: 740, angle: -12, alpha: 0.38, tint: 0xfef3c7 },
        { x: 2145, y: 24, w: 245, h: 740, angle: -14, alpha: 0.34, tint: 0xfef3c7 },
        { x: 2875, y: 24, w: 225, h: 730, angle: -11, alpha: 0.36, tint: 0xfde68a },
      ];
      for (const r of rays) {
        const beam = this.trackObj(
          this.scene.add
            .image(r.x, r.y, SUNBEAM_TEX_KEY)
            .setOrigin(0.5, 0)
            .setDisplaySize(r.w, r.h)
            .setAngle(r.angle)
            .setTint(r.tint)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setAlpha(r.alpha)
            .setDepth(5.65)
        );
        this.pulsingFx.push({
          sprite: beam,
          baseAlpha: r.alpha * 0.85,
          ampAlpha: r.alpha * 0.16,
          baseScale: beam.scaleX,
          ampScale: 0,
          phase: Math.random() * Math.PI * 2,
          speed: 0.52,
        });
      }
    }

    // 2. Delicate ceiling water droplets landing gently into the pool
    for (const dx of [690, 815, 1140, 1295, 1390]) {
      const startY = 128 + (dx % 3) * 14;
      const dot = this.trackObj(
        this.scene.add.ellipse(dx, startY + ((dx * 19) % 450), 2.4, 7.5, 0xbbeff5, 0.72).setDepth(4.7)
      );
      this.waterDroplets.push({
        dot,
        x: dx,
        startY,
        endY: this.waterSurfaceY + 2,
        vy: 195 + (dx % 5) * 22,
        phase: dx * 0.1,
      });
    }

    // 3. Occasional gentle falling canopy leaves catching sunlight
    for (const lx of [420, 960, 1520, 2060, 2780]) {
      const leaf = this.trackObj(
        this.scene.add.ellipse(lx, 180 + (lx % 240), 7.5, 3.6, 0x84cc16, 0.72).setDepth(5.8)
      );
      this.driftingLeaves.push({
        leaf,
        baseX: lx,
        y: 180 + (lx % 240),
        vy: 18 + (lx % 7),
        minY: 110,
        maxY: 735,
        phase: lx * 0.04,
      });
    }

    // 4. Luminous interactive butterflies near flowers, crystals, Echo Nest & Golden Gate
    for (const bf of [
      { x: 560, y: 705, color: 0xfde68a, ampX: 48, ampY: 18, speed: 1.05 },
      { x: 1020, y: 585, color: 0x67e8f9, ampX: 54, ampY: 20, speed: 0.92 },
      { x: 1495, y: 695, color: 0x99f6e4, ampX: 52, ampY: 22, speed: 0.98 },
      { x: 1625, y: 685, color: 0xfde68a, ampX: 44, ampY: 16, speed: 1.15 },
      { x: 2375, y: 695, color: 0x67e8f9, ampX: 46, ampY: 18, speed: 1.08 },
      { x: 2855, y: 685, color: 0xfef08a, ampX: 50, ampY: 20, speed: 1.02 },
    ]) {
      const glow = this.trackObj(
        this.scene.add.circle(bf.x, bf.y, 9, bf.color, 0.2).setBlendMode(Phaser.BlendModes.ADD).setDepth(6.3)
      );
      const wingL = this.trackObj(
        this.scene.add.ellipse(bf.x - 3, bf.y, 6, 3.8, bf.color, 0.92).setAngle(-22).setDepth(6.4)
      );
      const wingR = this.trackObj(
        this.scene.add.ellipse(bf.x + 3, bf.y, 6, 3.8, bf.color, 0.92).setAngle(22).setDepth(6.4)
      );
      this.butterflies.push({
        wingL,
        wingR,
        glow,
        anchorX: bf.x,
        anchorY: bf.y,
        ampX: bf.ampX,
        ampY: bf.ampY,
        speed: bf.speed,
        phase: Math.random() * Math.PI * 2,
        scareOffsetX: 0,
        scareOffsetY: 0,
      });
    }

    if (!this.scene.textures.exists(SHELTER_ASSET_KEYS.FX_SHEET)) {
      return;
    }

    for (const g of [
      { x: 2492, y: 615, size: 120, alpha: 0.14 },
      { x: 2630, y: 615, size: 120, alpha: 0.14 },
      { x: 2940, y: 650, size: 195, alpha: 0.14 },
    ]) {
      const sprite = this.trackObj(
        this.scene.add
          .image(g.x, g.y, SHELTER_ASSET_KEYS.FX_SHEET, "fx_amber_orb")
          .setDisplaySize(g.size, g.size)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(g.alpha)
          .setDepth(4.1)
      );
      this.pulsingFx.push({
        sprite,
        baseAlpha: g.alpha * 0.8,
        ampAlpha: g.alpha * 0.25,
        baseScale: sprite.scaleX,
        ampScale: sprite.scaleX * 0.05,
        phase: Math.random() * Math.PI * 2,
        speed: 1.4,
      });
    }

    const driftSpots = [
      { frame: "fx_dust", x: 350, y: 480, w: 145, h: 120, vy: -3.2, minY: 220, resetY: 725, alpha: 0.24 },
      { frame: "fx_cyan_spores", x: waterPool.x + 170, y: 710, w: 88, h: 82, vy: -5.5, minY: 450, resetY: 755, alpha: 0.2 },
      { frame: "fx_cyan_spores", x: waterPool.x + waterPool.width - 180, y: 700, w: 86, h: 80, vy: -5, minY: 440, resetY: 755, alpha: 0.2 },
      { frame: "fx_dust", x: 920, y: 420, w: 155, h: 125, vy: -3.6, minY: 180, resetY: 725, alpha: 0.24 },
      { frame: "fx_dust", x: 1595, y: 460, w: 140, h: 120, vy: -3.2, minY: 220, resetY: 725, alpha: 0.22 },
      { frame: "fx_dust", x: 2150, y: 480, w: 140, h: 115, vy: -3.2, minY: 260, resetY: 725, alpha: 0.22 },
      { frame: "fx_amber_spores", x: 2435, y: 375, w: 82, h: 78, vy: -5, minY: 220, resetY: 415, alpha: 0.22 },
      { frame: "fx_amber_spores", x: 2880, y: 685, w: 92, h: 88, vy: -6.5, minY: 410, resetY: 740, alpha: 0.26 },
    ];
    for (const d of driftSpots) {
      if (d.x > worldWidth - 60) continue;
      const sprite = this.trackObj(
        this.scene.add
          .image(d.x, d.y, SHELTER_ASSET_KEYS.FX_SHEET, d.frame)
          .setDisplaySize(d.w, d.h)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(d.alpha)
          .setDepth(6.2)
      );
      this.driftingFx.push({
        sprite,
        baseX: d.x,
        vy: d.vy,
        phase: Math.random() * Math.PI * 2,
        speed: 1.05,
        baseAlpha: d.alpha * 0.68,
        ampAlpha: d.alpha * 0.32,
        minY: d.minY,
        resetY: d.resetY,
        bobX: 11,
      });
    }
  }

  private createForegroundFraming(worldWidth: number): void {
    // Organic curved canopy tendrils gently framing the far-left & far-right room entrances without hard edges
    if (this.scene.textures.exists(AWAKENING_ASSET_KEYS.NATURE_RUINS)) {
      for (const f of [
        { x: 64, y: 74, w: 120, h: 165, flip: false },
        { x: worldWidth - 68, y: 74, w: 124, h: 170, flip: true },
      ]) {
        this.trackObj(
          this.scene.add
            .image(f.x, f.y, AWAKENING_ASSET_KEYS.NATURE_RUINS, "awk_hanging_vine_curved")
            .setOrigin(0.5, 0)
            .setDisplaySize(f.w, f.h)
            .setFlipX(f.flip)
            .setTint(0x7ca86e)
            .setAlpha(0.82)
            .setDepth(11.5)
        );
      }
    }
  }

  private buildMinimalFallback(
    worldWidth: number,
    worldHeight: number,
    blocks: StoneBlockSpec[],
    waterPool: { x: number; y: number; width: number; height: number },
    climbZones: ReadonlyArray<{ x: number; y: number; width: number; height: number }>
  ): void {
    const g = this.trackObj(this.scene.add.graphics().setDepth(-20));
    g.fillStyle(0x0b1518, 1);
    g.fillRect(0, 0, worldWidth, worldHeight);
    g.fillStyle(0x162225, 1);
    for (const b of blocks) {
      g.fillRect(b.left, b.top, b.width, b.height);
    }
    g.fillStyle(0x0b3e52, 0.45);
    g.fillRect(waterPool.x, waterPool.y, waterPool.width, waterPool.height);
    g.fillStyle(0x4a3828, 1);
    for (const cz of climbZones) {
      g.fillRect(cz.x + cz.width / 2 - 4, cz.y, 8, cz.height);
    }
  }
}
