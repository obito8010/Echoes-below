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
  segments: Phaser.GameObjects.Image[];
  cx: number;
  topY: number;
  height: number;
  phases: number[];
  speeds: number[];
  bendOffsets: number[];
  budOffsets: Array<{ t: number; side: number; hasBud: boolean }>;
};

type MistWisp = {
  sprite: Phaser.GameObjects.Image;
  baseX: number;
  y: number;
  startY: number;
  endY: number;
  vy: number;
  phase: number;
  speed: number;
  maxAlpha: number;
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

const BG_PANORAMIC_SEAMLESS_KEY = "awakening-bg-panoramic-seamless-v5";
const CANOPY_FEATHERED_KEY = "awakening-canopy-feathered-v5";
const CLIMB_ARCH_CLEAN_KEY = "awakening-climb-arch-clean-v7";
const CLIMB_FORK_CLEAN_KEY = "awakening-climb-fork-clean-v6";
const CLIMB_VINE_TOP_KEY = "awakening-climb-vine-top-v6";
const CLIMB_VINE_MID_KEY = "awakening-climb-vine-mid-v6";
const CLIMB_VINE_BOT_KEY = "awakening-climb-vine-bot-v6";
const CLIMB_BRANCH_CLEAN_KEY = "awakening-climb-branch-clean-v6";
const FG_ROOTS_LEFT_KEY = "awakening-fg-roots-left-v5";
const FG_ROOTS_RIGHT_KEY = "awakening-fg-roots-right-v5";
const WATER_FLOW_BACK_KEY = "awakening-waterfall-back-v5";
const WATER_FLOW_CORE_KEY = "awakening-waterfall-core-v5";
const WATER_FLOW_FOAM_KEY = "awakening-waterfall-foam-v5";
const WATER_MOUTH_SHADOW_KEY = "awakening-waterfall-mouth-shadow-v5";
const WATER_SHIMMER_TEX_KEY = "awakening-water-shimmer-v4";
const WATER_CAUSTICS_TEX_KEY = "awakening-water-caustics-v2";
const WATER_MIST_DRIFT_A_KEY = "awakening-water-mist-a-v6";
const WATER_MIST_DRIFT_B_KEY = "awakening-water-mist-b-v6";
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
  private waterMistLayerA: Phaser.GameObjects.Image | null = null;
  private waterMistLayerB: Phaser.GameObjects.Image | null = null;
  private waterMistWisps: MistWisp[] = [];
  private waterfallBackVeil: Phaser.GameObjects.TileSprite | null = null;
  private waterfallMainStream: Phaser.GameObjects.TileSprite | null = null;
  private waterfallLeftTendril: Phaser.GameObjects.TileSprite | null = null;
  private waterfallRightTendril: Phaser.GameObjects.TileSprite | null = null;
  private waterfallWispStream: Phaser.GameObjects.TileSprite | null = null;
  private waterfallSideStream: Phaser.GameObjects.TileSprite | null = null;
  private waterfallMistPlumes: PulsingFx[] = [];
  private waterfallSprayDrops: WaterDroplet[] = [];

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
    this.waterfallSprayDrops.length = 0;
    this.waterMistWisps.length = 0;
    this.waterSurfaceGfx = null;
    this.waterShimmerTiles = null;
    this.waterCausticsTiles = null;
    this.waterMistLayerA = null;
    this.waterMistLayerB = null;
    this.waterfallBackVeil = null;
    this.waterfallMainStream = null;
    this.waterfallLeftTendril = null;
    this.waterfallRightTendril = null;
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
    this.createRuinLandmarks();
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

    if (this.waterfallBackVeil) {
      this.waterfallBackVeil.tilePositionY -= 124 * dt;
      this.waterfallBackVeil.tilePositionX = Math.sin(this.animPhase * 0.72) * 2.2;
    }
    if (this.waterfallMainStream) {
      this.waterfallMainStream.tilePositionY -= 184 * dt;
      this.waterfallMainStream.tilePositionX = Math.sin(this.animPhase * 0.95 + 1.1) * 1.8;
    }
    if (this.waterfallLeftTendril) {
      this.waterfallLeftTendril.tilePositionY -= 162 * dt;
      this.waterfallLeftTendril.tilePositionX = Math.cos(this.animPhase * 1.05) * 1.5;
    }
    if (this.waterfallRightTendril) {
      this.waterfallRightTendril.tilePositionY -= 208 * dt;
      this.waterfallRightTendril.tilePositionX = Math.sin(this.animPhase * 0.9 + 2.4) * 1.8;
    }
    if (this.waterfallWispStream) {
      this.waterfallWispStream.tilePositionY -= 242 * dt;
      this.waterfallWispStream.tilePositionX = Math.cos(this.animPhase * 1.15) * 2.4;
    }
    if (this.waterfallSideStream) {
      this.waterfallSideStream.tilePositionY -= 154 * dt;
    }
    for (const sdrop of this.waterfallSprayDrops) {
      sdrop.dot.y += sdrop.vy * dt;
      sdrop.phase += dt * 3.1;
      sdrop.dot.x = sdrop.x + Math.sin(sdrop.phase) * 3.4;
      if (sdrop.dot.y >= sdrop.endY) {
        sdrop.dot.y = sdrop.startY;
      }
      const p = (sdrop.dot.y - sdrop.startY) / Math.max(1, sdrop.endY - sdrop.startY);
      sdrop.dot.setAlpha(p < 0.1 ? p * 5.2 : p > 0.88 ? (1 - p) * 4.4 : 0.52);
    }

    if (this.waterShimmerTiles) {
      this.waterShimmerTiles.tilePositionX += 24 * dt;
      this.waterShimmerTiles.tilePositionY = Math.sin(this.animPhase * 0.85) * 2.5;
    }
    if (this.waterCausticsTiles) {
      this.waterCausticsTiles.tilePositionX -= 16 * dt;
      this.waterCausticsTiles.tilePositionY = Math.cos(this.animPhase * 0.65) * 4;
    }

    if (this.waterMistLayerA && this.waterPool) {
      const span = Math.max(200, this.waterPool.width - 220);
      const minX = this.waterPool.x + 110;
      const t = (((this.animPhase * 12) % span) + span) % span;
      this.waterMistLayerA.x = minX + t;
      const edgeFade = Math.sin((t / span) * Math.PI);
      this.waterMistLayerA.setAlpha(0.18 * edgeFade);
    }
    if (this.waterMistLayerB && this.waterPool) {
      const span = Math.max(200, this.waterPool.width - 240);
      const minX = this.waterPool.x + 120;
      const t = (((-this.animPhase * 9 + span * 0.55) % span) + span) % span;
      this.waterMistLayerB.x = minX + t;
      const edgeFade = Math.sin((t / span) * Math.PI);
      this.waterMistLayerB.setAlpha(0.14 * edgeFade);
    }
    for (const mw of this.waterMistWisps) {
      mw.phase += dt * mw.speed;
      mw.y += mw.vy * dt;
      if (mw.y < mw.endY) {
        mw.y = mw.startY;
      }
      const prog = (mw.startY - mw.y) / Math.max(1, mw.startY - mw.endY);
      const env = Math.sin(prog * Math.PI);
      mw.sprite.setPosition(mw.baseX + Math.sin(mw.phase) * 14, mw.y);
      mw.sprite.setAlpha(mw.maxAlpha * env);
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

      // Draw muted woody-olive intertwining stem & soft shadow under painted vine segments
      for (let i = 0; i < segs; i++) {
        const p0 = pts[i];
        const p1 = pts[i + 1];
        const thick = 6.2 - (i / segs) * 2.2;
        g.lineStyle(thick + 2, 0x161f12, 0.72);
        g.lineBetween(p0.x, p0.y, p1.x, p1.y);
        g.lineStyle(thick, 0x3b4d2b, 0.88);
        g.lineBetween(p0.x, p0.y, p1.x, p1.y);
        g.lineStyle(Math.max(1.4, thick * 0.34), 0x627948, 0.56);
        g.lineBetween(p0.x - 1, p0.y, p1.x - 1, p1.y);
      }

      // Subtle organic winding woody tendrils around main stem
      g.lineStyle(1.7, 0x4b6236, 0.76);
      g.beginPath();
      for (let i = 0; i <= segs; i++) {
        const twist = Math.sin(i * 1.45 + dv.phases[0] * 0.35) * (8 - (i / segs) * 2.6);
        const tx = pts[i].x + twist;
        const ty = pts[i].y;
        if (i === 0) g.moveTo(tx, ty);
        else g.lineTo(tx, ty);
      }
      g.strokePath();

      // Update painted `climb_vine_twisted` rigged segments to follow the curve & weight deflection
      const segCount = dv.segments.length;
      if (segCount > 0) {
        const step = Math.max(1, Math.floor(segs / segCount));
        for (let sIdx = 0; sIdx < segCount; sIdx++) {
          const i0 = Math.min(segs - 1, sIdx * step);
          const i1 = Math.min(segs, (sIdx + 1) * step);
          const a = pts[i0];
          const b = pts[i1];
          const segImg = dv.segments[sIdx];
          segImg.setPosition((a.x + b.x) * 0.5, a.y);
          const angleDeg = Phaser.Math.RadToDeg(Math.atan2(-(b.x - a.x), Math.max(1, b.y - a.y)));
          segImg.setAngle(angleDeg * 0.85);
        }
      }

      // Muted sage & olive natural leaf clusters + small organic buds along vine nodes
      for (let k = 0; k < dv.budOffsets.length; k++) {
        const b = dv.budOffsets[k];
        const idx = Math.min(segs - 1, Math.max(1, Math.round(b.t * segs)));
        const p = pts[idx];
        const lx = p.x + b.side * 9;
        const ly = p.y + 3;
        g.fillStyle(0x213018, 0.9);
        g.fillEllipse(lx, ly, 14, 6.5);
        g.fillStyle(0x3f5730, 0.88);
        g.fillEllipse(lx - b.side * 1.1, ly - 0.7, 10.5, 4.4);
        g.fillStyle(0x637d4a, 0.72);
        g.fillEllipse(lx - b.side * 1.8, ly - 1.2, 6, 2.5);
        if (b.hasBud) {
          g.fillStyle(0x7c9860, 0.75);
          g.fillCircle(lx + b.side * 5, ly - 1.5, 2.2);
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
      !this.scene.textures.exists(BG_PANORAMIC_SEAMLESS_KEY) &&
      this.scene.textures.exists(AWAKENING_ASSET_KEYS.BG_PANORAMIC)
    ) {
      const bgTex = this.scene.textures.get(AWAKENING_ASSET_KEYS.BG_PANORAMIC);
      const bgSrc = bgTex.getSourceImage() as HTMLImageElement | HTMLCanvasElement | undefined;
      if (bgSrc) {
        // Mirror-crossfade two panels (3816px period) so there is zero horizontal tiling seam
        const srcW = 2048;
        const srcH = 1024;
        const overlap = 280;
        const spanW = srcW * 2 - overlap * 2; // 3536
        const canvas = document.createElement("canvas");
        canvas.width = spanW;
        canvas.height = srcH;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(bgSrc, 0, 0, srcW, srcH, 0, 0, srcW, srcH);

          // Mirrored right half with soft feathered overlap onto left panel's right edge & wrap edge
          const mirror = document.createElement("canvas");
          mirror.width = srcW;
          mirror.height = srcH;
          const mctx = mirror.getContext("2d");
          if (mctx) {
            mctx.translate(srcW, 0);
            mctx.scale(-1, 1);
            mctx.drawImage(bgSrc, 0, 0, srcW, srcH, 0, 0, srcW, srcH);
            mctx.setTransform(1, 0, 0, 1, 0, 0);
            mctx.globalCompositeOperation = "destination-in";
            const mask = mctx.createLinearGradient(0, 0, srcW, 0);
            mask.addColorStop(0, "rgba(0,0,0,0)");
            mask.addColorStop(overlap / srcW, "rgba(0,0,0,1)");
            mask.addColorStop(1 - overlap / srcW, "rgba(0,0,0,1)");
            mask.addColorStop(1, "rgba(0,0,0,0)");
            mctx.fillStyle = mask;
            mctx.fillRect(0, 0, srcW, srcH);
            ctx.drawImage(mirror, srcW - overlap, 0);
          }

          // Re-blend wrap seam cleanly at x = 0 so TileSprite wraps seamlessly
          const leftPatch = document.createElement("canvas");
          leftPatch.width = overlap;
          leftPatch.height = srcH;
          const lctx = leftPatch.getContext("2d");
          if (lctx) {
            lctx.drawImage(bgSrc, 0, 0, overlap, srcH, 0, 0, overlap, srcH);
            lctx.globalCompositeOperation = "destination-in";
            const lmask = lctx.createLinearGradient(0, 0, overlap, 0);
            lmask.addColorStop(0, "rgba(0,0,0,1)");
            lmask.addColorStop(1, "rgba(0,0,0,0)");
            lctx.fillStyle = lmask;
            lctx.fillRect(0, 0, overlap, srcH);
            ctx.drawImage(leftPatch, spanW - overlap, 0);
          }
          this.scene.textures.addCanvas(BG_PANORAMIC_SEAMLESS_KEY, canvas);
        }
      }
    }

    if (
      !this.scene.textures.exists(CANOPY_FEATHERED_KEY) &&
      this.scene.textures.exists(AWAKENING_ASSET_KEYS.TEMPLE_PACK)
    ) {
      const tpTex = this.scene.textures.get(AWAKENING_ASSET_KEYS.TEMPLE_PACK);
      const tpSrc = tpTex.getSourceImage() as HTMLImageElement | HTMLCanvasElement | undefined;
      if (tpSrc) {
        const cw = 620;
        const ch = 440;
        const canvas = document.createElement("canvas");
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(tpSrc, 0, 0, cw, ch, 0, 0, cw, ch);
          ctx.globalCompositeOperation = "destination-in";
          const hFade = ctx.createLinearGradient(0, 0, cw, 0);
          hFade.addColorStop(0, "rgba(0,0,0,0)");
          hFade.addColorStop(0.18, "rgba(0,0,0,0.92)");
          hFade.addColorStop(0.5, "rgba(0,0,0,1)");
          hFade.addColorStop(0.82, "rgba(0,0,0,0.92)");
          hFade.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = hFade;
          ctx.fillRect(0, 0, cw, ch);
          this.scene.textures.addCanvas(CANOPY_FEATHERED_KEY, canvas);
        }
      }
    }

    if (this.scene.textures.exists(SHELTER_ASSET_KEYS.CLIMB_ROOTS)) {
      const crTex = this.scene.textures.get(SHELTER_ASSET_KEYS.CLIMB_ROOTS);
      const crSrc = crTex.getSourceImage() as HTMLImageElement | HTMLCanvasElement | undefined;
      const buildCleanClimbFrame = (
        outKey: string,
        frameName: string,
        padLeft: number,
        padRight: number,
        padTop: number,
        padBottom: number,
        lumCutoff = 28
      ) => {
        if (!crSrc || this.scene.textures.exists(outKey)) return;
        const spec = this.frameLookup.get(`${SHELTER_ASSET_KEYS.CLIMB_ROOTS}:${frameName}`);
        if (!spec) return;
        const canvas = document.createElement("canvas");
        canvas.width = spec.w;
        canvas.height = spec.h;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(crSrc, spec.x, spec.y, spec.w, spec.h, 0, 0, spec.w, spec.h);
        // Scrub dark bounding-box haze/vignette and feather clipped frame boundaries smoothly
        const imgData = ctx.getImageData(0, 0, spec.w, spec.h);
        const d = imgData.data;
        const ramp = 20;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] === 0) continue;
          const lum = Math.max(d[i], d[i + 1], d[i + 2]);
          if (lum < lumCutoff) {
            d[i + 3] = 0;
          } else if (lum < lumCutoff + ramp && d[i + 3] < 248) {
            d[i + 3] = Math.round(d[i + 3] * ((lum - lumCutoff) / ramp));
          }
        }
        ctx.putImageData(imgData, 0, 0);

        ctx.globalCompositeOperation = "destination-in";
        const hMask = ctx.createLinearGradient(0, 0, spec.w, 0);
        hMask.addColorStop(0, "rgba(0,0,0,0)");
        hMask.addColorStop(padLeft, "rgba(0,0,0,1)");
        hMask.addColorStop(1 - padRight, "rgba(0,0,0,1)");
        hMask.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = hMask;
        ctx.fillRect(0, 0, spec.w, spec.h);

        const vMask = ctx.createLinearGradient(0, 0, 0, spec.h);
        vMask.addColorStop(0, "rgba(0,0,0,0)");
        vMask.addColorStop(padTop, "rgba(0,0,0,1)");
        vMask.addColorStop(1 - padBottom, "rgba(0,0,0,1)");
        vMask.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = vMask;
        ctx.fillRect(0, 0, spec.w, spec.h);
        this.scene.textures.addCanvas(outKey, canvas);
      };

      buildCleanClimbFrame(CLIMB_ARCH_CLEAN_KEY, "climb_arch_root", 0.22, 0.13, 0.18, 0.08, 30);
      buildCleanClimbFrame(CLIMB_FORK_CLEAN_KEY, "climb_fork_trunk", 0.16, 0.16, 0.14, 0.06, 28);
    }

    if (
      !this.scene.textures.exists(FG_ROOTS_LEFT_KEY) &&
      this.scene.textures.exists(SHELTER_ASSET_KEYS.FG_ROOTS)
    ) {
      const fgTex = this.scene.textures.get(SHELTER_ASSET_KEYS.FG_ROOTS);
      const fgSrc = fgTex.getSourceImage() as HTMLImageElement | HTMLCanvasElement | undefined;
      if (fgSrc) {
        const buildSpur = (key: string, sx: number, sw: number, sh: number, fadeRight: boolean) => {
          const c = document.createElement("canvas");
          c.width = sw;
          c.height = sh;
          const ctx = c.getContext("2d");
          if (!ctx) return;
          ctx.drawImage(fgSrc, sx, 0, sw, sh, 0, 0, sw, sh);
          ctx.globalCompositeOperation = "destination-in";
          const g = ctx.createLinearGradient(0, 0, sw, 0);
          if (fadeRight) {
            g.addColorStop(0, "rgba(0,0,0,0)");
            g.addColorStop(0.14, "rgba(0,0,0,1)");
            g.addColorStop(0.76, "rgba(0,0,0,1)");
            g.addColorStop(1, "rgba(0,0,0,0)");
          } else {
            g.addColorStop(0, "rgba(0,0,0,0)");
            g.addColorStop(0.24, "rgba(0,0,0,1)");
            g.addColorStop(0.86, "rgba(0,0,0,1)");
            g.addColorStop(1, "rgba(0,0,0,0)");
          }
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, sw, sh);
          const vg = ctx.createLinearGradient(0, 0, 0, sh);
          vg.addColorStop(0, "rgba(0,0,0,1)");
          vg.addColorStop(0.82, "rgba(0,0,0,1)");
          vg.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = vg;
          ctx.fillRect(0, 0, sw, sh);
          this.scene.textures.addCanvas(key, c);
        };
        buildSpur(FG_ROOTS_LEFT_KEY, 0, 1020, 620, true);
        buildSpur(FG_ROOTS_RIGHT_KEY, 2041, 1020, 620, false);
      }
    }

    if (!this.scene.textures.exists(WATER_MOUTH_SHADOW_KEY)) {
      const w = 160;
      const h = 240;
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        const g = ctx.createRadialGradient(w * 0.5, h * 0.36, 12, w * 0.5, h * 0.45, w * 0.48);
        g.addColorStop(0, "rgba(4, 12, 13, 0.94)");
        g.addColorStop(0.55, "rgba(7, 19, 20, 0.72)");
        g.addColorStop(0.84, "rgba(10, 26, 25, 0.25)");
        g.addColorStop(1, "rgba(10, 26, 25, 0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        this.scene.textures.addCanvas(WATER_MOUTH_SHADOW_KEY, canvas);
      }
    }

    if (!this.scene.textures.exists(WATER_FLOW_BACK_KEY)) {
      const w = 176;
      const h = 640;
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        for (let y = 0; y < h; y += 2) {
          const t = (y / h) * Math.PI * 2;
          const leftEdge = 22 + Math.sin(t * 2 + 0.4) * 8 + Math.cos(t * 5) * 3.5;
          const rightEdge = w - 22 + Math.cos(t * 2 + 1.1) * 8 + Math.sin(t * 4) * 3.5;
          const g = ctx.createLinearGradient(leftEdge, 0, rightEdge, 0);
          g.addColorStop(0, "rgba(18, 72, 82, 0)");
          g.addColorStop(0.2, "rgba(28, 98, 108, 0.32)");
          g.addColorStop(0.5, "rgba(54, 148, 154, 0.44)");
          g.addColorStop(0.8, "rgba(28, 98, 108, 0.32)");
          g.addColorStop(1, "rgba(18, 72, 82, 0)");
          ctx.fillStyle = g;
          ctx.fillRect(leftEdge, y, rightEdge - leftEdge, 2.5);
        }
        this.scene.textures.addCanvas(WATER_FLOW_BACK_KEY, canvas);
      }
    }

    if (!this.scene.textures.exists(WATER_FLOW_CORE_KEY)) {
      const w = 136;
      const h = 512;
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        const streams = [
          { cx: 34, amp: 5.5, freq: 2, phase: 0.2, width: 13, color: "66, 160, 168", alpha: 0.52 },
          { cx: 58, amp: 6.5, freq: 3, phase: 1.5, width: 19, color: "108, 198, 202", alpha: 0.58 },
          { cx: 78, amp: 5.2, freq: 2, phase: 2.7, width: 17, color: "136, 214, 216", alpha: 0.52 },
          { cx: 99, amp: 4.8, freq: 3, phase: 4.1, width: 11, color: "66, 160, 168", alpha: 0.42 },
        ];
        for (const s of streams) {
          for (let y = 0; y < h; y += 2) {
            const t = (y / h) * Math.PI * 2;
            const waveX = s.cx + Math.sin(t * s.freq + s.phase) * s.amp;
            const halfW = (s.width * (0.72 + 0.28 * Math.sin(t * 4 + s.phase))) / 2;
            const modA = s.alpha * (0.68 + 0.32 * Math.cos(t * 3 + s.phase));
            const g = ctx.createLinearGradient(waveX - halfW, 0, waveX + halfW, 0);
            g.addColorStop(0, `rgba(${s.color}, 0)`);
            g.addColorStop(0.32, `rgba(${s.color}, ${(modA * 0.72).toFixed(2)})`);
            g.addColorStop(0.5, `rgba(${s.color}, ${modA.toFixed(2)})`);
            g.addColorStop(0.68, `rgba(${s.color}, ${(modA * 0.72).toFixed(2)})`);
            g.addColorStop(1, `rgba(${s.color}, 0)`);
            ctx.fillStyle = g;
            ctx.fillRect(waveX - halfW, y, halfW * 2, 2.5);
          }
        }
        this.scene.textures.addCanvas(WATER_FLOW_CORE_KEY, canvas);
      }
    }

    if (!this.scene.textures.exists(WATER_FLOW_FOAM_KEY)) {
      const w = 120;
      const h = 680;
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        const strokes = [
          { x: 30, y: 18, len: 74, w: 2.0, alpha: 0.36 },
          { x: 54, y: 8, len: 118, w: 2.8, alpha: 0.48 },
          { x: 68, y: 92, len: 92, w: 2.2, alpha: 0.42 },
          { x: 42, y: 176, len: 98, w: 2.4, alpha: 0.44 },
          { x: 82, y: 214, len: 78, w: 1.9, alpha: 0.34 },
          { x: 58, y: 288, len: 112, w: 2.8, alpha: 0.48 },
          { x: 36, y: 362, len: 86, w: 2.0, alpha: 0.38 },
          { x: 72, y: 424, len: 96, w: 2.3, alpha: 0.42 },
          { x: 49, y: 504, len: 88, w: 2.2, alpha: 0.4 },
          { x: 64, y: 582, len: 84, w: 2.4, alpha: 0.42 },
        ];
        ctx.lineCap = "round";
        for (const st of strokes) {
          for (const oy of [-h, 0, h]) {
            const y0 = st.y + oy;
            const y1 = y0 + st.len;
            const g = ctx.createLinearGradient(0, y0, 0, y1);
            g.addColorStop(0, "rgba(218, 245, 244, 0)");
            g.addColorStop(0.24, `rgba(218, 245, 244, ${st.alpha})`);
            g.addColorStop(0.76, `rgba(176, 232, 232, ${st.alpha * 0.8})`);
            g.addColorStop(1, "rgba(176, 232, 232, 0)");
            ctx.strokeStyle = g;
            ctx.lineWidth = st.w;
            ctx.beginPath();
            ctx.moveTo(st.x, y0);
            ctx.bezierCurveTo(
              st.x - 4.5,
              y0 + st.len * 0.35,
              st.x + 4.5,
              y0 + st.len * 0.68,
              st.x - 1,
              y1
            );
            ctx.stroke();
          }
        }
        this.scene.textures.addCanvas(WATER_FLOW_FOAM_KEY, canvas);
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

    if (
      !this.scene.textures.exists(CLIMB_VINE_MID_KEY) &&
      this.scene.textures.exists(SHELTER_ASSET_KEYS.CLIMB_ROOTS)
    ) {
      const crTex = this.scene.textures.get(SHELTER_ASSET_KEYS.CLIMB_ROOTS);
      const crSrc = crTex.getSourceImage() as HTMLImageElement | HTMLCanvasElement | undefined;
      const vineSpec = this.frameLookup.get(`${SHELTER_ASSET_KEYS.CLIMB_ROOTS}:climb_vine_twisted`);
      const branchSpec = this.frameLookup.get(`${SHELTER_ASSET_KEYS.CLIMB_ROOTS}:climb_branch_horiz`);
      if (crSrc && vineSpec) {
        const makeVineSlice = (key: string, syFrac: number, shFrac: number, topFade: number, botFade: number) => {
          const sy = Math.round(vineSpec.y + vineSpec.h * syFrac);
          const sh = Math.round(vineSpec.h * shFrac);
          const c = document.createElement("canvas");
          c.width = vineSpec.w;
          c.height = sh;
          const ctx = c.getContext("2d");
          if (!ctx) return;
          ctx.drawImage(crSrc, vineSpec.x, sy, vineSpec.w, sh, 0, 0, vineSpec.w, sh);
          ctx.globalCompositeOperation = "destination-in";
          const vg = ctx.createLinearGradient(0, 0, 0, sh);
          vg.addColorStop(0, topFade > 0 ? "rgba(0,0,0,0)" : "rgba(0,0,0,1)");
          if (topFade > 0) vg.addColorStop(topFade, "rgba(0,0,0,1)");
          if (botFade < 1) vg.addColorStop(botFade, "rgba(0,0,0,1)");
          vg.addColorStop(1, botFade < 1 ? "rgba(0,0,0,0)" : "rgba(0,0,0,1)");
          ctx.fillStyle = vg;
          ctx.fillRect(0, 0, vineSpec.w, sh);
          this.scene.textures.addCanvas(key, c);
        };
        makeVineSlice(CLIMB_VINE_TOP_KEY, 0.0, 0.44, 0.06, 0.8);
        makeVineSlice(CLIMB_VINE_MID_KEY, 0.25, 0.48, 0.2, 0.8);
        makeVineSlice(CLIMB_VINE_BOT_KEY, 0.54, 0.46, 0.2, 0.94);
      }
      if (crSrc && branchSpec) {
        const c = document.createElement("canvas");
        c.width = branchSpec.w;
        c.height = branchSpec.h;
        const ctx = c.getContext("2d");
        if (ctx) {
          ctx.drawImage(crSrc, branchSpec.x, branchSpec.y, branchSpec.w, branchSpec.h, 0, 0, branchSpec.w, branchSpec.h);
          ctx.globalCompositeOperation = "destination-in";
          const hg = ctx.createLinearGradient(0, 0, branchSpec.w, 0);
          hg.addColorStop(0, "rgba(0,0,0,0)");
          hg.addColorStop(0.14, "rgba(0,0,0,1)");
          hg.addColorStop(0.86, "rgba(0,0,0,1)");
          hg.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = hg;
          ctx.fillRect(0, 0, branchSpec.w, branchSpec.h);
          this.scene.textures.addCanvas(CLIMB_BRANCH_CLEAN_KEY, c);
        }
      }
    }

    if (!this.scene.textures.exists(WATER_MIST_DRIFT_A_KEY)) {
      const makeMistRibbon = (key: string, w: number, h: number, puffs: Array<[number, number, number, number, number]>) => {
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        const ctx = c.getContext("2d");
        if (!ctx) return;
        for (const [cx, cy, rx, ry, a] of puffs) {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.scale(1, ry / rx);
          const g = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
          g.addColorStop(0, `rgba(176, 232, 230, ${a})`);
          g.addColorStop(0.55, `rgba(128, 204, 204, ${(a * 0.52).toFixed(2)})`);
          g.addColorStop(1, "rgba(128, 204, 204, 0)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(0, 0, rx, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.globalCompositeOperation = "destination-in";
        const hg = ctx.createLinearGradient(0, 0, w, 0);
        hg.addColorStop(0, "rgba(0,0,0,0)");
        hg.addColorStop(0.22, "rgba(0,0,0,1)");
        hg.addColorStop(0.78, "rgba(0,0,0,1)");
        hg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = hg;
        ctx.fillRect(0, 0, w, h);
        this.scene.textures.addCanvas(key, c);
      };
      makeMistRibbon(WATER_MIST_DRIFT_A_KEY, 480, 96, [
        [140, 56, 110, 32, 0.55],
        [245, 48, 125, 36, 0.68],
        [345, 58, 105, 30, 0.5],
      ]);
      makeMistRibbon(WATER_MIST_DRIFT_B_KEY, 380, 84, [
        [115, 46, 95, 28, 0.52],
        [200, 42, 110, 32, 0.62],
        [280, 48, 88, 26, 0.45],
      ]);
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

      const bgKey = this.scene.textures.exists(BG_PANORAMIC_SEAMLESS_KEY)
        ? BG_PANORAMIC_SEAMLESS_KEY
        : AWAKENING_ASSET_KEYS.BG_PANORAMIC;
      if (this.scene.textures.exists(bgKey)) {
        this.trackObj(
          this.scene.add
            .tileSprite(0, -10, worldWidth, 940, bgKey)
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

  private createRuinLandmarks(): void {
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

    // Soft cool drifting waterfall mist sheets & upward wisps skimming the water surface (Task 4)
    if (this.scene.textures.exists(WATER_MIST_DRIFT_A_KEY)) {
      this.waterMistLayerA = this.trackObj(
        this.scene.add
          .image(x0 + 240, surfaceY - 14, WATER_MIST_DRIFT_A_KEY)
          .setOrigin(0.5, 0.5)
          .setDisplaySize(460, 86)
          .setAlpha(0.16)
          .setDepth(4.72)
      );
    }
    if (this.scene.textures.exists(WATER_MIST_DRIFT_B_KEY)) {
      this.waterMistLayerB = this.trackObj(
        this.scene.add
          .image(x0 + w - 260, surfaceY - 24, WATER_MIST_DRIFT_B_KEY)
          .setOrigin(0.5, 0.5)
          .setDisplaySize(380, 74)
          .setAlpha(0.12)
          .setDepth(4.74)
      );

      const wispBases = [
        { x: 785, startY: surfaceY - 4, endY: surfaceY - 72, vy: -9.5, maxA: 0.1 },
        { x: 865, startY: surfaceY - 2, endY: surfaceY - 82, vy: -11.5, maxA: 0.12 },
        { x: 935, startY: surfaceY - 4, endY: surfaceY - 86, vy: -12, maxA: 0.12 },
        { x: 1025, startY: surfaceY - 4, endY: surfaceY - 74, vy: -10, maxA: 0.1 },
        { x: 1135, startY: surfaceY - 2, endY: surfaceY - 68, vy: -9, maxA: 0.09 },
      ];
      for (let i = 0; i < wispBases.length; i += 1) {
        const wb = wispBases[i];
        const y0 = wb.startY - ((i * 22) % 48);
        const spr = this.trackObj(
          this.scene.add
            .image(wb.x, y0, WATER_MIST_DRIFT_B_KEY)
            .setOrigin(0.5, 0.5)
            .setDisplaySize(135, 42)
            .setAlpha(0.06)
            .setDepth(4.76)
        );
        this.waterMistWisps.push({
          sprite: spr,
          baseX: wb.x,
          y: y0,
          startY: wb.startY,
          endY: wb.endY,
          vy: wb.vy,
          phase: i * 1.3,
          speed: 0.9 + (i % 2) * 0.25,
          maxAlpha: wb.maxA,
        });
      }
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
   * High cavern rock-and-root waterfall gorge (`x = 898`) whose origin is tucked high inside
   * the upper ceiling fissure (`y ~ 54`), partially obscured behind ceiling roots & foliage so
   * the cascade appears to flow from an unseen elevated subterranean source into the pool.
   */
  private createAnchoredOculusWaterfall(): void {
    const fallX = 898;
    const sourceY = 58;
    const poolTopY = this.waterSurfaceY + 4;
    const fallH = poolTopY - sourceY;

    // 1. High mossy root-and-rock cavern cleft tucked cleanly into the ceiling canopy (zero flat polygons)
    if (this.scene.textures.exists(WATER_MOUTH_SHADOW_KEY)) {
      this.trackObj(
        this.scene.add
          .image(fallX, 82, WATER_MOUTH_SHADOW_KEY)
          .setOrigin(0.5, 0.5)
          .setDisplaySize(164, 188)
          .setDepth(2.2)
      );
    }

    if (this.scene.textures.exists(AWAKENING_ASSET_KEYS.NATURE_RUINS)) {
      this.trackObj(
        this.scene.add
          .image(fallX, 58, AWAKENING_ASSET_KEYS.NATURE_RUINS, "awk_ceiling_arch")
          .setOrigin(0.5, 0.5)
          .setDisplaySize(290, 174)
          .setTint(0x7c9782)
          .setAlpha(0.92)
          .setDepth(2.38)
      );
    }

    if (this.scene.textures.exists(FG_ROOTS_LEFT_KEY) && this.scene.textures.exists(FG_ROOTS_RIGHT_KEY)) {
      this.trackObj(
        this.scene.add
          .image(fallX - 118, -22, FG_ROOTS_LEFT_KEY)
          .setOrigin(0.5, 0)
          .setDisplaySize(224, 196)
          .setFlipX(true)
          .setTint(0x7e9686)
          .setAlpha(0.9)
          .setDepth(2.4)
      );
      this.trackObj(
        this.scene.add
          .image(fallX + 120, -22, FG_ROOTS_RIGHT_KEY)
          .setOrigin(0.5, 0)
          .setDisplaySize(224, 196)
          .setFlipX(true)
          .setTint(0x7e9686)
          .setAlpha(0.9)
          .setDepth(2.4)
      );
    }

    // 2. High-origin irregular multi-stream cascade (`y = 58 .. 772`) widening naturally downward
    if (this.scene.textures.exists(WATER_FLOW_BACK_KEY)) {
      this.waterfallBackVeil = this.trackObj(
        this.scene.add
          .tileSprite(fallX, sourceY + fallH / 2, 108, fallH, WATER_FLOW_BACK_KEY)
          .setTint(0x63acb2)
          .setAlpha(0.4)
          .setDepth(2.34)
      );
    }

    if (this.scene.textures.exists(WATER_FLOW_CORE_KEY)) {
      this.waterfallMainStream = this.trackObj(
        this.scene.add
          .tileSprite(fallX, sourceY + fallH / 2 + 12, 74, fallH - 12, WATER_FLOW_CORE_KEY)
          .setTint(0x98dcdf)
          .setAlpha(0.64)
          .setDepth(4.26)
      );

      this.waterfallLeftTendril = this.trackObj(
        this.scene.add
          .tileSprite(fallX - 22, sourceY + 56 + (fallH - 56) / 2, 34, fallH - 56, WATER_FLOW_CORE_KEY)
          .setTint(0x74bfc4)
          .setAlpha(0.42)
          .setDepth(4.28)
      );
      this.waterfallLeftTendril.tilePositionY = 140;

      this.waterfallRightTendril = this.trackObj(
        this.scene.add
          .tileSprite(fallX + 20, sourceY + 42 + (fallH - 42) / 2, 38, fallH - 42, WATER_FLOW_CORE_KEY)
          .setFlipX(true)
          .setTint(0x88d2d6)
          .setAlpha(0.45)
          .setDepth(4.29)
      );
      this.waterfallRightTendril.tilePositionY = 260;

      const sideH = poolTopY - 646;
      this.waterfallSideStream = this.trackObj(
        this.scene.add
          .tileSprite(1088, 646 + sideH / 2, 26, sideH, WATER_FLOW_CORE_KEY)
          .setTint(0x90d3d6)
          .setAlpha(0.4)
          .setDepth(4.28)
      );
    }

    if (this.scene.textures.exists(WATER_FLOW_FOAM_KEY)) {
      this.waterfallWispStream = this.trackObj(
        this.scene.add
          .tileSprite(fallX - 2, sourceY + 20 + (fallH - 20) / 2, 62, fallH - 20, WATER_FLOW_FOAM_KEY)
          .setTint(0xdcf5f6)
          .setAlpha(0.46)
          .setDepth(4.33)
      );
    }

    // 3. Upper canopy overhang & trailing foliage partially veiling the high water origin (`depth 4.44..4.52`)
    const upperCapTex = this.scene.textures.exists(CANOPY_FEATHERED_KEY)
      ? CANOPY_FEATHERED_KEY
      : AWAKENING_ASSET_KEYS.TEMPLE_PACK;
    if (this.scene.textures.exists(upperCapTex)) {
      this.trackObj(
        this.scene.add
          .image(fallX - 92, -16, upperCapTex, upperCapTex === CANOPY_FEATHERED_KEY ? undefined : "awk_leafy_ceiling")
          .setOrigin(0.5, 0)
          .setDisplaySize(236, 178)
          .setTint(0x94ad96)
          .setDepth(4.48)
      );
      this.trackObj(
        this.scene.add
          .image(fallX + 94, -18, upperCapTex, upperCapTex === CANOPY_FEATHERED_KEY ? undefined : "awk_leafy_ceiling")
          .setOrigin(0.5, 0)
          .setDisplaySize(240, 182)
          .setFlipX(true)
          .setTint(0x90aa92)
          .setDepth(4.48)
      );
    }

    if (this.scene.textures.exists(SHELTER_ASSET_KEYS.DECORATIONS)) {
      this.placeBottomLandmark(
        SHELTER_ASSET_KEYS.DECORATIONS,
        "dec_moss_ledges",
        1088,
        658,
        44,
        22,
        4.42,
        0.88,
        0x7a9989,
        true
      );
    }

    if (this.scene.textures.exists(AWAKENING_ASSET_KEYS.NATURE_RUINS)) {
      for (const vf of [
        { x: fallX - 46, y: 110, w: 68, h: 102, flip: false },
        { x: fallX + 48, y: 104, w: 68, h: 106, flip: true },
      ]) {
        const spr = this.trackObj(
          this.scene.add
            .image(vf.x, vf.y, AWAKENING_ASSET_KEYS.NATURE_RUINS, "awk_hanging_vine_curved")
            .setOrigin(0.5, 0)
            .setDisplaySize(vf.w, vf.h)
            .setFlipX(vf.flip)
            .setTint(0x88b47b)
            .setAlpha(0.9)
            .setDepth(4.5)
        );
        this.swayingVines.push({
          sprite: spr,
          baseAngle: 0,
          ampDeg: 1.8,
          phase: vf.x * 0.03,
          speed: 1.15,
        });
      }
    }

    // 4. Falling waterfall spray droplets + plunge ripples, surface disturbance & mist into pool
    for (let i = 0; i < 14; i += 1) {
      const dx = fallX + (i - 6.5) * 6.4;
      const startY = 128 + (i % 4) * 28;
      const dot = this.trackObj(
        this.scene.add
          .ellipse(dx, startY + ((i * 59) % Math.max(80, poolTopY - startY)), 2.2, 9, 0xd2f4f5, 0.48)
          .setDepth(4.36)
      );
      this.waterfallSprayDrops.push({
        dot,
        x: dx,
        startY,
        endY: poolTopY - 4,
        vy: 265 + (i % 5) * 26,
        phase: i * 0.7,
      });
    }

    if (this.scene.textures.exists(SHELTER_ASSET_KEYS.FX_SHEET)) {
      for (const pl of [
        { x: fallX, y: poolTopY + 4, w: 230, h: 70, frame: "fx_water_ripple", alpha: 0.5 },
        { x: fallX, y: poolTopY - 8, w: 168, h: 72, frame: "fx_splash", alpha: 0.56 },
        { x: 1088, y: poolTopY + 2, w: 72, h: 28, frame: "fx_water_ripple", alpha: 0.36 },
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
        { x: fallX - 28, y: poolTopY - 22, size: 175, alpha: 0.14 },
        { x: fallX + 30, y: poolTopY - 16, size: 165, alpha: 0.13 },
        { x: fallX, y: 540, size: 130, alpha: 0.08 },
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

      // Legitimate eastern portal root framing tucked cleanly behind the ceiling canopy (removed the blue-highlighted upper trunk & branch fragments)
      const treeTex = this.scene.textures.exists(CLIMB_ARCH_CLEAN_KEY)
        ? CLIMB_ARCH_CLEAN_KEY
        : SHELTER_ASSET_KEYS.CLIMB_ROOTS;
      const treeFrame = treeTex === CLIMB_ARCH_CLEAN_KEY ? undefined : "climb_arch_root";
      this.trackObj(
        this.scene.add
          .image(3035, 428, treeTex, treeFrame)
          .setOrigin(0.5, 0.5)
          .setDisplaySize(440, 720)
          .setFlipX(true)
          .setTint(0x889b8d)
          .setAlpha(0.86)
          .setDepth(0.65)
      );

      // Grounded lower root flare anchoring the left base of the Eastern Portal (`x = 2885, y = 768`)
      const forkTex = this.scene.textures.exists(CLIMB_FORK_CLEAN_KEY)
        ? CLIMB_FORK_CLEAN_KEY
        : SHELTER_ASSET_KEYS.CLIMB_ROOTS;
      const forkFrame = forkTex === CLIMB_FORK_CLEAN_KEY ? undefined : "climb_fork_trunk";
      this.trackObj(
        this.scene.add
          .image(2885, 768, forkTex, forkFrame)
          .setOrigin(0.5, 1)
          .setDisplaySize(164, 256)
          .setTint(0x809484)
          .setAlpha(0.84)
          .setDepth(0.64)
      );

      const portalTreeShadow = this.trackObj(this.scene.add.graphics().setDepth(0.63));
      portalTreeShadow.fillStyle(0x07120e, 0.45);
      portalTreeShadow.fillEllipse(2995, 764, 340, 24);
    }

    // Compact root & canopy attachment anchors so every climbing vine emerges seamlessly from foliage or tower roots
    const attachTex = this.scene.textures.exists(CLIMB_BRANCH_CLEAN_KEY)
      ? CLIMB_BRANCH_CLEAN_KEY
      : SHELTER_ASSET_KEYS.CLIMB_ROOTS;
    const attachFrame = attachTex === CLIMB_BRANCH_CLEAN_KEY ? undefined : "climb_branch_horiz";
    if (this.scene.textures.exists(attachTex)) {
      // Anchors Vine 0 (x=1836) cleanly into Plate A ledge root system (`1860, 580`)
      this.trackObj(
        this.scene.add
          .image(1852, 574, attachTex, attachFrame)
          .setOrigin(0.5, 0.5)
          .setDisplaySize(96, 36)
          .setAngle(-8)
          .setTint(0x849685)
          .setDepth(2.95)
      );
      // Anchors Vine 1 (x=1764) tucked high inside the overhead leafy canopy (`y = 74`, behind depth 2.48 foliage)
      this.trackObj(
        this.scene.add
          .image(1760, 74, attachTex, attachFrame)
          .setOrigin(0.5, 0.5)
          .setDisplaySize(148, 46)
          .setTint(0x748877)
          .setDepth(2.38)
      );
      // Anchors Vine 2 (x=2307) cleanly out of Shard 3 cliff tower roots (`2405`)
      this.trackObj(
        this.scene.add
          .image(2326, 412, attachTex, attachFrame)
          .setOrigin(0.5, 0.5)
          .setDisplaySize(116, 38)
          .setAngle(6)
          .setFlipX(true)
          .setTint(0x849685)
          .setDepth(2.95)
      );
    }

    // Build natural hand-painted-texture rigged living vines for every climbZone (preserving exact climb paths!)
    const hasPaintedVines =
      this.scene.textures.exists(CLIMB_VINE_TOP_KEY) &&
      this.scene.textures.exists(CLIMB_VINE_MID_KEY) &&
      this.scene.textures.exists(CLIMB_VINE_BOT_KEY);

    for (let i = 0; i < climbZones.length; i++) {
      const cz = climbZones[i];
      const cx = cz.x + cz.width / 2;
      // Visually extend Vine 1 high into canopy leaves & Vine 2 smoothly into tower root anchor
      const extraTop = i === 1 ? 108 : i === 2 ? 26 : 2;
      const topY = cz.y - extraTop;
      const height = cz.height + extraTop + 6;
      const segs = 12;
      const phases = Array.from({ length: segs + 1 }, (_, k) => i * 1.3 + k * 0.45);
      const speeds = Array.from({ length: segs + 1 }, (_, k) => 0.95 + (k % 3) * 0.2);
      const bendOffsets = new Array(segs + 1).fill(0);
      const budCount = Math.max(6, Math.round(height / 44));
      const budOffsets = Array.from({ length: budCount }, (_, k) => ({
        t: (k + 0.7) / (budCount + 0.5),
        side: k % 2 === 0 ? 1 : -1,
        hasBud: k % 3 === 1,
      }));
      const gfx = this.trackObj(this.scene.add.graphics().setDepth(3.36));

      const segments: Phaser.GameObjects.Image[] = [];
      if (hasPaintedVines) {
        const segCount = Math.max(4, Math.round(height / 68));
        const segH = (height / segCount) * 1.24;
        for (let sIdx = 0; sIdx < segCount; sIdx += 1) {
          const texKey =
            sIdx === 0
              ? CLIMB_VINE_TOP_KEY
              : sIdx === segCount - 1
                ? CLIMB_VINE_BOT_KEY
                : CLIMB_VINE_MID_KEY;
          const img = this.trackObj(
            this.scene.add
              .image(cx, topY + (sIdx * height) / segCount, texKey)
              .setOrigin(0.5, 0.08)
              .setDisplaySize(54, segH)
              .setFlipX((i + sIdx) % 2 === 1)
              .setTint(0x95ad88)
              .setAlpha(0.95)
              .setDepth(3.4)
          );
          segments.push(img);
        }
      }

      // Mossy vine attachment wrap knot at the overhead anchor point
      if (this.scene.textures.exists(AWAKENING_ASSET_KEYS.NATURE_RUINS)) {
        const anchorTendril = this.trackObj(
          this.scene.add
            .image(cx, topY - 4, AWAKENING_ASSET_KEYS.NATURE_RUINS, "awk_hanging_vine_curved")
            .setOrigin(0.5, 0)
            .setDisplaySize(56, 68)
            .setFlipX(i % 2 === 1)
            .setTint(0x7c9e6c)
            .setAlpha(0.86)
            .setDepth(3.34)
        );
        this.swayingVines.push({
          sprite: anchorTendril,
          baseAngle: 0,
          ampDeg: 1.4,
          phase: i * 1.1,
          speed: 0.9,
        });
      }

      this.dynamicClimbVines.push({
        gfx,
        segments,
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
          // Extend the Puzzle Door's ancient carved stone masonry & intertwined roots continuously
          // upward from `y = 390` all the way into the cavern ceiling (`y = 40..395`, Task 2)
          const cx = b.left + b.width / 2;
          terrainBack.fillStyle(0x0d1715, 0.94);
          terrainBack.fillRect(b.left, 44, b.width, b.top + b.height - 44);
          if (hasTiles) {
            const segH = 148;
            const segs = 3;
            for (let s = 0; s < segs; s += 1) {
              const sy = 20 + s * 124;
              this.trackObj(
                this.scene.add
                  .image(cx, sy, SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_pillar_wall")
                  .setOrigin(0.5, 0)
                  .setDisplaySize(b.width + 14, segH)
                  .setFlipX(s % 2 === 1)
                  .setTint(0x849184)
                  .setAlpha(0.95)
                  .setDepth(2.52)
              );
            }
          }
          if (this.scene.textures.exists(SHELTER_ASSET_KEYS.CLIMB_ROOTS)) {
            this.trackObj(
              this.scene.add
                .image(cx, 224, SHELTER_ASSET_KEYS.CLIMB_ROOTS, "climb_stone_roots")
                .setOrigin(0.5, 0.5)
                .setDisplaySize(b.width + 46, 376)
                .setFlipX(true)
                .setTint(0x8f9f8a)
                .setAlpha(0.95)
                .setDepth(2.6)
            );
          }
          if (this.scene.textures.exists(SHELTER_ASSET_KEYS.DECORATIONS)) {
            this.placeBottomLandmark(
              SHELTER_ASSET_KEYS.DECORATIONS,
              "dec_moss_floor",
              cx,
              402,
              86,
              26,
              2.65,
              0.88,
              0x859a86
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
            ? "plat_moss_med"
            : b.left === 2370
              ? "plat_thin_slab"
              : b.left === 2680
                ? "plat_broken_stair"
                : b.width >= 165
                  ? "plat_moss_med"
                  : "plat_moss_small";
      const deckFrac = this.getDeckFrac(SHELTER_ASSET_KEYS.PLATFORM_TILES, frame, 0.115);
      if (b.left === 2100) {
        const capShadow = this.trackObj(this.scene.add.graphics().setDepth(2.94));
        capShadow.fillStyle(0x07120e, 0.44);
        capShadow.fillEllipse(2180, b.top + 38, 128, 16);
      }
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
   * Continuous irregular rocky & emerald leafy cavern ceiling using edge-feathered canopy segments
   * blended smoothly into the upper rock brow and cavern fissures (zero vertical panel cuts).
   */
  private createIrregularCavernCeilingAndVines(): void {
    const gfx = this.trackObj(this.scene.add.graphics().setDepth(2.35));
    gfx.fillStyle(0x091210, 0.96);
    gfx.beginPath();
    gfx.moveTo(0, -16);
    gfx.lineTo(3200, -16);
    gfx.lineTo(3200, 72);
    // Continuous uneven stone ceiling brow dipping smoothly around skylight openings
    for (let x = 3200; x >= 0; x -= 50) {
      const nearSkylight = [355, 1595, 2150, 2885].some((sx) => Math.abs(x - sx) < 88);
      const y = nearSkylight ? 24 + ((x * 7) % 14) : 52 + Math.sin(x * 0.014) * 16 + ((x * 11) % 12);
      gfx.lineTo(x, y);
    }
    gfx.closePath();
    gfx.fillPath();

    const canopyKey = this.scene.textures.exists(CANOPY_FEATHERED_KEY)
      ? CANOPY_FEATHERED_KEY
      : AWAKENING_ASSET_KEYS.TEMPLE_PACK;
    const canopyFrame = canopyKey === CANOPY_FEATHERED_KEY ? undefined : "awk_leafy_ceiling";

    if (this.scene.textures.exists(canopyKey)) {
      const clusters = [
        { x: 185, y: -22, w: 460, h: 228, flip: false, tint: 0x9cb39e, alpha: 0.95 },
        { x: 520, y: -26, w: 440, h: 220, flip: true, tint: 0x94ac96, alpha: 0.94 },
        { x: 1210, y: -24, w: 460, h: 226, flip: false, tint: 0x96ae98, alpha: 0.95 },
        { x: 1525, y: -32, w: 420, h: 210, flip: true, tint: 0x8ea690, alpha: 0.93 },
        { x: 1890, y: -22, w: 465, h: 230, flip: false, tint: 0x97af99, alpha: 0.95 },
        { x: 2275, y: -28, w: 445, h: 222, flip: true, tint: 0x92aa94, alpha: 0.94 },
        { x: 2635, y: -22, w: 455, h: 226, flip: false, tint: 0x95ad97, alpha: 0.95 },
        { x: 3015, y: -24, w: 470, h: 230, flip: true, tint: 0x98b09a, alpha: 0.95 },
      ];
      for (const c of clusters) {
        this.trackObj(
          this.scene.add
            .image(c.x, c.y, canopyKey, canopyFrame)
            .setOrigin(0.5, 0)
            .setDisplaySize(c.w, c.h)
            .setFlipX(c.flip)
            .setTint(c.tint)
            .setAlpha(c.alpha)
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
