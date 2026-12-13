import Phaser from "phaser";
import { GameSoundEffects } from "../audio/GameSoundEffects";
import type { Point2D, RectBounds, RoomBlueprint } from "./LevelTypes";

export type AtmosphericOptions = {
  includeParallaxBackdrop: boolean;
  includeFog: boolean;
  includeDustMotes: boolean;
  includeWaterEffects: boolean;
  includeMushroomsAndPlants: boolean;
  includeDistantCreatures: boolean;
  includeDynamicLighting: boolean;
};

type MistLayer = {
  shape: Phaser.GameObjects.Ellipse;
  speed: number;
  baseAlpha: number;
  phase: number;
};

type DustMote = {
  shape: Phaser.GameObjects.Arc;
  vx: number;
  vy: number;
  phase: number;
  baseAlpha: number;
};

type DistantCreature = {
  container: Phaser.GameObjects.Container;
  vx: number;
  baseY: number;
  phase: number;
  bobAmp: number;
};

type AnimatedPlant = {
  container: Phaser.GameObjects.Container;
  bulb: Phaser.GameObjects.Arc | null;
  phase: number;
  swaySpeed: number;
  swayAmp: number;
  baseAlpha: number;
};

type GlowMushroom = {
  halo: Phaser.GameObjects.Arc;
  phase: number;
  baseAlpha: number;
};

type FallingDrop = {
  dot: Phaser.GameObjects.Ellipse;
  spawnX: number;
  spawnY: number;
  targetY: number;
  vy: number;
  waitMs: number;
  rippleIdx: number;
};

type PooledRipple = {
  ring: Phaser.GameObjects.Ellipse;
  active: boolean;
  ageMs: number;
  maxAgeMs: number;
};

/**
 * Unified, mobile-friendly atmospheric visual system shared across all 10 locations.
 * Uses pre-allocated low-alpha Phaser shapes and pooled water ripples so mobile browsers
 * maintain smooth frame rates while keeping foreground platforms, hazards, and players clear.
 */
export class AtmosphericSystem {
  private readonly ownedObjects: Phaser.GameObjects.GameObject[] = [];
  private readonly mists: MistLayer[] = [];
  private readonly motes: DustMote[] = [];
  private readonly creatures: DistantCreature[] = [];
  private readonly plants: AnimatedPlant[] = [];
  private readonly mushrooms: GlowMushroom[] = [];
  private readonly drops: FallingDrop[] = [];
  private readonly ripples: PooledRipple[] = [];
  private readonly waterSheens: Phaser.GameObjects.Rectangle[] = [];

  private playerLightOuter: Phaser.GameObjects.Arc | null = null;
  private playerLightInner: Phaser.GameObjects.Arc | null = null;
  private partnerLight: Phaser.GameObjects.Arc | null = null;
  private crystalLight: Phaser.GameObjects.Arc | null = null;

  private worldWidth = 2400;
  private elapsedPhase = 0;
  private ambientCallTimerMs = 6000;

  constructor(private readonly scene: Phaser.Scene) {}

  private track<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.ownedObjects.push(obj);
    return obj;
  }

  build(blueprint: RoomBlueprint, options: AtmosphericOptions): void {
    this.worldWidth = blueprint.worldWidth;

    if (options.includeParallaxBackdrop) {
      this.buildParallaxLayers(blueprint);
    }
    if (options.includeDistantCreatures) {
      this.buildDistantCreatures(blueprint);
    }
    if (options.includeMushroomsAndPlants) {
      this.buildFloraAndMushrooms(blueprint);
    }
    if (options.includeWaterEffects) {
      this.buildWaterEffects(blueprint);
    }
    if (options.includeFog) {
      this.buildFog(blueprint);
    }
    if (options.includeDustMotes) {
      this.buildDustAndSpores(blueprint);
    }
    if (options.includeDynamicLighting) {
      this.buildDynamicLights(blueprint);
    }
  }

  update(
    deltaMs: number,
    localFocus?: Point2D | null,
    partnerFocus?: Point2D | null
  ): void {
    const dt = Math.min(deltaMs, 50) / 1000;
    this.elapsedPhase += dt;

    // 1. Drifting atmospheric fog
    for (const m of this.mists) {
      m.phase += dt * 0.7;
      m.shape.x += m.speed * dt;
      m.shape.alpha = m.baseAlpha * (0.78 + 0.22 * Math.sin(m.phase));
      if (m.speed > 0 && m.shape.x > this.worldWidth + 320) {
        m.shape.x = -320;
      } else if (m.speed < 0 && m.shape.x < -320) {
        m.shape.x = this.worldWidth + 320;
      }
    }

    // 2. Floating dust & biome spores
    for (const d of this.motes) {
      d.phase += dt * 1.3;
      d.shape.y += d.vy * dt;
      d.shape.x += (d.vx + Math.sin(d.phase) * 5) * dt;
      d.shape.alpha = d.baseAlpha * (0.55 + 0.45 * Math.sin(d.phase * 1.4));

      if (d.shape.y < 140) {
        d.shape.y = 810;
      } else if (d.shape.y > 820) {
        d.shape.y = 160;
      }
    }

    // 3. Distant creature silhouettes gliding slowly
    for (const c of this.creatures) {
      c.phase += dt * 0.9;
      c.container.x += c.vx * dt;
      c.container.y = c.baseY + Math.sin(c.phase) * c.bobAmp;
      if (c.vx > 0 && c.container.x > this.worldWidth + 140) {
        c.container.x = -140;
      } else if (c.vx < 0 && c.container.x < -140) {
        c.container.x = this.worldWidth + 140;
      }
    }

    // 4. Animated swaying plants & pulsating bioluminescence
    for (const p of this.plants) {
      p.phase += dt * p.swaySpeed;
      p.container.setAngle(Math.sin(p.phase) * p.swayAmp);
      if (p.bulb) {
        p.bulb.alpha = p.baseAlpha * (0.55 + 0.45 * Math.sin(p.phase * 1.7));
      }
    }

    for (const m of this.mushrooms) {
      m.phase += dt * 1.6;
      m.halo.alpha = m.baseAlpha * (0.65 + 0.35 * Math.sin(m.phase));
      const scale = 0.94 + 0.08 * Math.sin(m.phase);
      m.halo.setScale(scale);
    }

    // 5. Water surface shimmer & pooled droplets + ripples
    for (let i = 0; i < this.waterSheens.length; i += 1) {
      const s = this.waterSheens[i];
      s.alpha = 0.2 + 0.22 * Math.sin(this.elapsedPhase * 2.1 + i * 1.3);
      s.scaleX = 0.88 + 0.16 * Math.cos(this.elapsedPhase * 1.5 + i);
    }

    for (const drop of this.drops) {
      if (drop.waitMs > 0) {
        drop.waitMs -= deltaMs;
        drop.dot.setVisible(false);
        continue;
      }

      drop.dot.setVisible(true);
      drop.vy += 640 * dt;
      drop.dot.y += drop.vy * dt;

      if (drop.dot.y >= drop.targetY) {
        if (localFocus) {
          GameSoundEffects.playWaterDrop(drop.spawnX, localFocus.x);
        }
        const pooled = this.ripples[drop.rippleIdx];
        if (pooled) {
          pooled.active = true;
          pooled.ageMs = 0;
          pooled.ring.setPosition(drop.spawnX, drop.targetY);
          pooled.ring.setSize(6, 3);
          pooled.ring.setAlpha(0.7);
          pooled.ring.setVisible(true);
        }
        drop.dot.setPosition(drop.spawnX, drop.spawnY);
        drop.vy = 20;
        drop.waitMs = Phaser.Math.Between(1400, 3600);
      }
    }

    for (const r of this.ripples) {
      if (!r.active) {
        continue;
      }
      r.ageMs += deltaMs;
      const t = Math.min(1, r.ageMs / r.maxAgeMs);
      r.ring.setSize(6 + t * 28, 3 + t * 6);
      r.ring.setAlpha(0.68 * (1 - t));
      if (t >= 1) {
        r.active = false;
        r.ring.setVisible(false);
      }
    }

    // 6. Subtle dynamic lighting tracking players & pulsing crystal aura
    if (localFocus && this.playerLightOuter && this.playerLightInner) {
      const tx = localFocus.x;
      const ty = localFocus.y - 26;
      this.playerLightOuter.x = Phaser.Math.Linear(this.playerLightOuter.x, tx, Math.min(1, dt * 12));
      this.playerLightOuter.y = Phaser.Math.Linear(this.playerLightOuter.y, ty, Math.min(1, dt * 12));
      this.playerLightInner.setPosition(this.playerLightOuter.x, this.playerLightOuter.y);
      const pulse = 0.96 + 0.04 * Math.sin(this.elapsedPhase * 2.6);
      this.playerLightOuter.setScale(pulse);
    }

    if (this.partnerLight) {
      if (partnerFocus) {
        this.partnerLight.setVisible(true);
        this.partnerLight.x = Phaser.Math.Linear(this.partnerLight.x, partnerFocus.x, Math.min(1, dt * 12));
        this.partnerLight.y = Phaser.Math.Linear(this.partnerLight.y, partnerFocus.y - 26, Math.min(1, dt * 12));
      } else {
        this.partnerLight.setVisible(false);
      }
    }

    if (this.crystalLight) {
      this.crystalLight.alpha = 0.09 + 0.04 * Math.sin(this.elapsedPhase * 2.2);
    }

    // 7. Occasional subtle distant creature call or plant shimmer cue
    this.ambientCallTimerMs -= deltaMs;
    if (this.ambientCallTimerMs <= 0 && localFocus) {
      this.ambientCallTimerMs = Phaser.Math.Between(7500, 12500);
      if (this.creatures.length > 0 && Math.random() < 0.65) {
        const c = this.creatures[Math.floor(Math.random() * this.creatures.length)];
        GameSoundEffects.playDistantCreatureCall(c.container.x, localFocus.x);
      } else if (this.plants.length > 0) {
        const p = this.plants[Math.floor(Math.random() * this.plants.length)];
        GameSoundEffects.playPlantPulse(p.container.x, localFocus.x);
      }
    }
  }

  destroy(): void {
    for (const obj of this.ownedObjects) {
      obj.destroy();
    }
    this.ownedObjects.length = 0;
    this.mists.length = 0;
    this.motes.length = 0;
    this.creatures.length = 0;
    this.plants.length = 0;
    this.mushrooms.length = 0;
    this.drops.length = 0;
    this.ripples.length = 0;
    this.waterSheens.length = 0;
    this.playerLightOuter = null;
    this.playerLightInner = null;
    this.partnerLight = null;
    this.crystalLight = null;
  }

  private buildParallaxLayers(bp: RoomBlueprint): void {
    const { worldWidth, worldHeight, theme } = bp;

    // Layer 1 (0.16 scroll): Deepest cavern horizon silhouettes & spire shadows
    const farGfx = this.track(
      this.scene.add.graphics().setScrollFactor(0.16, 0.55).setDepth(-18)
    );
    farGfx.fillStyle(theme.topColor, 0.45);
    for (let x = 80; x < worldWidth; x += 310) {
      const h = 420 + ((x * 29) % 240);
      farGfx.fillTriangle(x - 95, worldHeight, x + 95, worldHeight, x, worldHeight - h);
    }

    // Layer 2 (0.34 scroll): Distant ruined ribs & hanging vault stalactites
    const midFarGfx = this.track(
      this.scene.add.graphics().setScrollFactor(0.34, 0.72).setDepth(-14)
    );
    midFarGfx.fillStyle(theme.stoneFill, 0.48);
    for (let x = 150; x < worldWidth; x += 280) {
      const h = 115 + ((x * 41) % 95);
      midFarGfx.fillTriangle(x - 32, 0, x + 32, 0, x, h);
      if (x % 560 !== 0) {
        midFarGfx.fillRect(x - 36, 220, 72, worldHeight - 220);
      }
    }

    // Layer 3 (0.58 scroll): Soft midground stone ribs & root-veil shadows
    const midGfx = this.track(
      this.scene.add.graphics().setScrollFactor(0.58, 0.88).setDepth(-9)
    );
    midGfx.fillStyle(theme.stoneFill, 0.62);
    for (let x = 260; x < worldWidth; x += 460) {
      midGfx.fillRect(x, 120, 44, worldHeight - 120);
      midGfx.lineStyle(1.5, theme.stoneStroke, 0.28);
      midGfx.strokeRect(x, 120, 44, worldHeight - 120);
    }
  }

  private buildDistantCreatures(bp: RoomBlueprint): void {
    const count = bp.worldWidth > 2600 ? 4 : 3;
    for (let i = 0; i < count; i += 1) {
      const startX = 240 + i * 580;
      const baseY = 230 + (i % 3) * 115;
      const container = this.track(
        this.scene.add
          .container(startX, baseY)
          .setScrollFactor(0.26, 0.68)
          .setDepth(-13)
      );

      const g = this.scene.add.graphics();
      const silhouetteColor = 0x050c11;
      if (i % 2 === 0) {
        // Distant drifting cave manta / glider silhouette
        g.fillStyle(silhouetteColor, 0.48);
        g.fillEllipse(0, 0, 62, 16);
        g.fillTriangle(-24, 0, -48, -10, -32, 8);
        g.fillTriangle(24, 0, 52, -7, 30, 7);
        g.lineStyle(1.5, bp.theme.accentColor, 0.14);
        g.beginPath();
        g.moveTo(-10, 4);
        g.lineTo(-26, 28);
        g.moveTo(8, 4);
        g.lineTo(-8, 32);
        g.strokePath();
      } else {
        // Distant tall drifting spore-strider silhouette
        g.fillStyle(silhouetteColor, 0.44);
        g.fillEllipse(0, -14, 24, 34);
        g.lineStyle(2, silhouetteColor, 0.42);
        g.beginPath();
        g.moveTo(-6, 0);
        g.lineTo(-14, 52);
        g.moveTo(6, 0);
        g.lineTo(14, 56);
        g.strokePath();
        g.fillStyle(bp.theme.accentColor, 0.18);
        g.fillCircle(0, -18, 2.5);
      }

      container.add(g);
      this.creatures.push({
        container,
        vx: (i % 2 === 0 ? 1 : -1) * Phaser.Math.FloatBetween(8, 15),
        baseY,
        phase: i * 1.7,
        bobAmp: Phaser.Math.FloatBetween(8, 15),
      });
    }
  }

  private buildFloraAndMushrooms(bp: RoomBlueprint): void {
    const accent = bp.theme.accentColor;
    const forbiddenZones: RectBounds[] = [
      ...bp.hazards.map((h) => ({ x: h.x - 16, y: h.y - 30, width: h.width + 32, height: h.height + 40 })),
      ...bp.plates.map((p) => ({ x: p.x - 65, y: p.y - 30, width: 130, height: 60 })),
      ...bp.metalZones.map((m) => ({ x: m.x - 16, y: m.y - 24, width: m.width + 32, height: m.height + 30 })),
      ...(bp.door
        ? [{ x: bp.door.x - 45, y: bp.door.y, width: 90, height: bp.door.height + 20 }]
        : []),
      ...(bp.crystal
        ? [{ x: bp.crystal.x - 50, y: bp.crystal.y - 60, width: 100, height: 70 }]
        : []),
    ];

    const isClearSpot = (x: number, y: number): boolean =>
      !forbiddenZones.some(
        (z) => x >= z.x && x <= z.x + z.width && y >= z.y && y <= z.y + z.height
      );

    let placedFlora = 0;
    for (const block of bp.colliders) {
      if (!block.mossyTop || block.width < 140) {
        continue;
      }

      const step = 185;
      for (let x = block.left + 68; x < block.left + block.width - 68; x += step) {
        if (placedFlora >= 14) {
          break;
        }
        if (!isClearSpot(x, block.top)) {
          continue;
        }

        if (placedFlora % 2 === 0) {
          // Glowing mushroom cluster
          const halo = this.track(
            this.scene.add.circle(x, block.top - 10, 22, accent, 0.14).setDepth(3)
          );
          const gfx = this.track(this.scene.add.graphics().setDepth(3));
          gfx.fillStyle(0x94a3b8, 0.72);
          gfx.fillRect(x - 2, block.top - 12, 4, 12);
          gfx.fillRect(x + 8, block.top - 8, 3, 8);
          gfx.fillStyle(accent, 0.85);
          gfx.fillEllipse(x, block.top - 13, 18, 9);
          gfx.fillEllipse(x + 9.5, block.top - 9, 11, 6);

          this.mushrooms.push({
            halo,
            phase: placedFlora * 0.9,
            baseAlpha: 0.16,
          });
        } else {
          // Animated pulsating bioluminescent frond plant
          const container = this.track(
            this.scene.add.container(x, block.top).setDepth(3)
          );
          const stem = this.scene.add.graphics();
          stem.lineStyle(2, 0x1e4e5a, 0.9);
          stem.beginPath();
          stem.moveTo(0, 0);
          stem.lineTo(-4, -22);
          stem.moveTo(0, 0);
          stem.lineTo(6, -16);
          stem.strokePath();

          const bulb = this.scene.add.circle(-4, -24, 4.5, accent, 0.78);
          const bulbHalo = this.scene.add.circle(-4, -24, 12, accent, 0.16);
          container.add([bulbHalo, stem, bulb]);

          this.plants.push({
            container,
            bulb,
            phase: placedFlora * 1.2,
            swaySpeed: 1.45 + (placedFlora % 3) * 0.25,
            swayAmp: 5.5,
            baseAlpha: 0.82,
          });
        }

        placedFlora += 1;
      }
    }
  }

  private buildWaterEffects(bp: RoomBlueprint): void {
    // Pre-allocate pooled ripple rings (zero runtime GC allocation)
    for (let i = 0; i < 6; i += 1) {
      const ring = this.track(
        this.scene.add
          .ellipse(0, 0, 6, 3, bp.theme.accentColor, 0)
          .setStrokeStyle(1.4, 0x99f6e4, 0.7)
          .setDepth(8)
          .setVisible(false)
      );
      this.ripples.push({
        ring,
        active: false,
        ageMs: 0,
        maxAgeMs: 460,
      });
    }

    let dropCount = 0;
    for (const pool of bp.waterZones) {
      // Shimmer lines on water surface
      for (let sx = pool.x + 28; sx < pool.x + pool.width - 28; sx += 76) {
        const line = this.track(
          this.scene.add
            .rectangle(sx, pool.y + 3, 38, 2, 0x99f6e4, 0.35)
            .setDepth(7)
        );
        this.waterSheens.push(line);
      }

      // Falling water droplets into pool
      const poolDrops = Math.min(2, this.ripples.length - dropCount);
      for (let d = 0; d < poolDrops; d += 1) {
        const dx = pool.x + ((d + 1) * pool.width) / (poolDrops + 1);
        const dot = this.track(
          this.scene.add
            .ellipse(dx, 180 + d * 40, 3.2, 6, 0x99f6e4, 0.78)
            .setDepth(7)
        );
        this.drops.push({
          dot,
          spawnX: dx,
          spawnY: 180 + d * 40,
          targetY: pool.y + 2,
          vy: 20,
          waitMs: dropCount * 650,
          rippleIdx: dropCount,
        });
        dropCount += 1;
      }
    }
  }

  private buildFog(bp: RoomBlueprint): void {
    const fogColor = bp.theme.bottomColor;
    const count = 4;
    for (let i = 0; i < count; i += 1) {
      const mist = this.track(
        this.scene.add
          .ellipse(
            (i * bp.worldWidth) / count,
            730 + (i % 2) * 30,
            520,
            110,
            fogColor,
            0.075
          )
          .setDepth(11)
      );
      this.mists.push({
        shape: mist,
        speed: i % 2 === 0 ? 11 : -8,
        baseAlpha: 0.075,
        phase: i * 1.4,
      });
    }
  }

  private buildDustAndSpores(bp: RoomBlueprint): void {
    const moteCount = bp.worldWidth > 2600 ? 22 : 16;
    for (let i = 0; i < moteCount; i += 1) {
      const x = Phaser.Math.Between(70, bp.worldWidth - 70);
      const y = Phaser.Math.Between(180, 790);
      const radius = Phaser.Math.FloatBetween(1.3, 2.5);
      const baseAlpha = Phaser.Math.FloatBetween(0.18, 0.42);
      const color = i % 3 === 0 ? 0xe2e8f0 : bp.theme.accentColor;

      const shape = this.track(
        this.scene.add.circle(x, y, radius, color, baseAlpha).setDepth(11)
      );
      this.motes.push({
        shape,
        vx: Phaser.Math.FloatBetween(-4, 4),
        vy: Phaser.Math.FloatBetween(-12, -5),
        phase: Phaser.Math.FloatBetween(0, Math.PI * 2),
        baseAlpha,
      });
    }
  }

  private buildDynamicLights(bp: RoomBlueprint): void {
    const accent = bp.theme.accentColor;

    this.playerLightOuter = this.track(
      this.scene.add
        .circle(bp.spawns.default.spawnA.x, bp.spawns.default.spawnA.y - 26, 115, accent, 0.06)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(8)
    );
    this.playerLightInner = this.track(
      this.scene.add
        .circle(bp.spawns.default.spawnA.x, bp.spawns.default.spawnA.y - 26, 52, 0xe2e8f0, 0.05)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(8)
    );
    this.partnerLight = this.track(
      this.scene.add
        .circle(bp.spawns.default.spawnB.x, bp.spawns.default.spawnB.y - 26, 88, 0x38bdf8, 0.05)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(8)
    );
    if (bp.crystal) {
      this.crystalLight = this.track(
        this.scene.add
          .circle(bp.crystal.x, bp.crystal.y - 24, 96, accent, 0.1)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(4)
      );
    }
  }
}
