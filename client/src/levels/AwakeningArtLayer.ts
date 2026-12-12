import Phaser from "phaser";

export type StoneBlockSpec = {
  left: number;
  top: number;
  width: number;
  height: number;
  mossyTop?: boolean;
  cracked?: boolean;
};

type SwayingRoot = {
  gfx: Phaser.GameObjects.Graphics;
  baseX: number;
  phase: number;
  speed: number;
};

type WaterDroplet = {
  dot: Phaser.GameObjects.Ellipse;
  spawnX: number;
  spawnY: number;
  targetY: number;
  vy: number;
  waitMs: number;
};

type MistBand = {
  shape: Phaser.GameObjects.Ellipse;
  speed: number;
};

type DustMote = {
  shape: Phaser.GameObjects.Arc;
  vy: number;
  vx: number;
  phase: number;
  baseAlpha: number;
};

/**
 * Pure visual decoration & environmental animation layer for THE AWAKENING.
 * Contains zero physics colliders and zero embedded background text or characters.
 */
export class AwakeningArtLayer {
  private readonly swayRoots: SwayingRoot[] = [];
  private readonly droplets: WaterDroplet[] = [];
  private readonly mistBands: MistBand[] = [];
  private readonly dustMotes: DustMote[] = [];
  private readonly mossGlows: Phaser.GameObjects.Ellipse[] = [];
  private readonly waterSurfaceLines: Phaser.GameObjects.Rectangle[] = [];
  private readonly ownedObjects: Phaser.GameObjects.GameObject[] = [];
  private readonly ownedTweens: Phaser.Tweens.Tween[] = [];
  private waterPhase = 0;

  constructor(private readonly scene: Phaser.Scene) {}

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
    this.swayRoots.length = 0;
    this.droplets.length = 0;
    this.mistBands.length = 0;
    this.dustMotes.length = 0;
    this.mossGlows.length = 0;
    this.waterSurfaceLines.length = 0;
  }

  build(
    worldWidth: number,
    worldHeight: number,
    blocks: StoneBlockSpec[],
    waterPool: { x: number; y: number; width: number; height: number },
    climbRoot: { x: number; y: number; width: number; height: number }
  ): void {
    this.createParallaxBackdrop(worldWidth, worldHeight);
    this.createBrokenCircularStructure(310, 520, 190);
    this.createHangingPaleRoots();
    this.createCrackedStoneForeground(blocks);
    this.createClimbableRootVine(climbRoot);
    this.createCyanMossAndMushrooms(blocks);
    this.createReflectiveWater(waterPool);
    this.createFallingDroplets(waterPool);
    this.createDustAndMist(worldWidth);
  }

  update(deltaMs: number): void {
    const dt = Math.min(deltaMs, 50) / 1000;
    this.waterPhase += dt * 2.1;

    // Gentle root sway
    for (const root of this.swayRoots) {
      root.phase += dt * root.speed;
      root.gfx.setAngle(Math.sin(root.phase) * 1.8);
    }

    // Reflective water shimmer
    for (let i = 0; i < this.waterSurfaceLines.length; i += 1) {
      const line = this.waterSurfaceLines[i];
      line.alpha = 0.25 + 0.25 * Math.sin(this.waterPhase + i * 1.4);
      line.scaleX = 0.85 + 0.2 * Math.cos(this.waterPhase * 0.8 + i);
    }

    // Small falling water droplets with surface splash
    for (const drop of this.droplets) {
      if (drop.waitMs > 0) {
        drop.waitMs -= deltaMs;
        drop.dot.setVisible(false);
        continue;
      }

      drop.dot.setVisible(true);
      drop.vy += 680 * dt;
      drop.dot.y += drop.vy * dt;

      if (drop.dot.y >= drop.targetY) {
        this.spawnWaterRipple(drop.spawnX, drop.targetY);
        drop.dot.setPosition(drop.spawnX, drop.spawnY);
        drop.vy = 20;
        drop.waitMs = Phaser.Math.Between(1200, 3400);
      }
    }

    // Drifting mist
    for (const band of this.mistBands) {
      band.shape.x += band.speed * dt;
      if (band.speed > 0 && band.shape.x > 3450) {
        band.shape.x = -260;
      } else if (band.speed < 0 && band.shape.x < -260) {
        band.shape.x = 3450;
      }
    }

    // Floating dust motes
    for (const mote of this.dustMotes) {
      mote.phase += dt * 1.3;
      mote.shape.y -= mote.vy * dt;
      mote.shape.x += (mote.vx + Math.sin(mote.phase) * 6) * dt;
      mote.shape.alpha =
        mote.baseAlpha * (0.6 + 0.4 * Math.sin(mote.phase * 1.4));

      if (mote.shape.y < 140) {
        mote.shape.y = 800;
      }
    }
  }

  private createParallaxBackdrop(width: number, height: number): void {
    const sky = this.trackObj(this.scene.add.graphics().setDepth(-20));
    sky.fillGradientStyle(0x03070b, 0x03070b, 0x0b1d24, 0x061217, 1);
    sky.fillRect(0, 0, width, height);

    // Far background monolith silhouettes (slow parallax)
    const farPillars = [
      { x: 180, w: 96, h: 660 },
      { x: 520, w: 68, h: 520 },
      { x: 890, w: 120, h: 720 },
      { x: 1320, w: 82, h: 610 },
      { x: 1740, w: 110, h: 700 },
      { x: 2180, w: 92, h: 640 },
      { x: 2660, w: 125, h: 740 },
    ];

    for (const p of farPillars) {
      this.trackObj(
        this.scene.add
          .rectangle(p.x, height, p.w, p.h, 0x08151b, 0.55)
          .setOrigin(0.5, 1)
          .setScrollFactor(0.28, 0.72)
          .setDepth(-15)
      );
    }

    // Midground weathered ceiling stalactites & cracked background arches
    const midGfx = this.trackObj(
      this.scene.add
        .graphics()
        .setScrollFactor(0.52, 0.85)
        .setDepth(-10)
    );
    midGfx.fillStyle(0x0b1b22, 0.78);
    for (let x = 140; x < width; x += 260) {
      const h = 110 + ((x * 37) % 90);
      midGfx.fillTriangle(x - 34, 0, x + 34, 0, x, h);
    }
  }

  private createBrokenCircularStructure(
    cx: number,
    cy: number,
    radius: number
  ): void {
    const ring = this.trackObj(
      this.scene.add
        .graphics()
        .setScrollFactor(0.88, 0.95)
        .setDepth(-4)
    );

    // Outer fractured circular monolith arc segments
    const arcs = [
      { start: -2.7, end: -1.45, thickness: 28 },
      { start: -1.15, end: -0.2, thickness: 30 },
      { start: 0.25, end: 1.05, thickness: 26 },
      { start: 2.1, end: 2.95, thickness: 28 },
    ];

    for (const seg of arcs) {
      ring.lineStyle(seg.thickness, 0x162932, 0.92);
      ring.beginPath();
      ring.arc(cx, cy, radius, seg.start, seg.end, false);
      ring.strokePath();

      // Stone highlight rim
      ring.lineStyle(2, 0x2f5360, 0.75);
      ring.beginPath();
      ring.arc(cx, cy, radius - seg.thickness / 2, seg.start, seg.end, false);
      ring.strokePath();
    }

    // Faint bioluminescent seal ring inscribed inside the broken structure
    ring.lineStyle(2, 0x2dd4bf, 0.26);
    ring.beginPath();
    ring.arc(cx, cy, radius - 22, -2.5, 0.95, false);
    ring.strokePath();

    // Subtle stone cracks radiating across the ring segments
    ring.lineStyle(1.5, 0x071015, 0.9);
    ring.beginPath();
    ring.moveTo(cx - 120, cy - 140);
    ring.lineTo(cx - 104, cy - 118);
    ring.lineTo(cx - 115, cy - 102);
    ring.moveTo(cx + 135, cy - 115);
    ring.lineTo(cx + 118, cy - 95);
    ring.strokePath();

    // Fallen ring rubble stones resting near sanctuary floor
    ring.fillStyle(0x14262f, 0.95);
    ring.fillRoundedRect(cx - 145, 738, 46, 22, 4);
    ring.fillRoundedRect(cx + 108, 742, 38, 18, 3);
  }

  private createHangingPaleRoots(): void {
    const rootConfigs = [
      { x: 145, len: 290, width: 12, speed: 0.9 },
      { x: 240, len: 220, width: 9, speed: 1.1 },
      { x: 430, len: 310, width: 14, speed: 0.75 },
      { x: 760, len: 250, width: 10, speed: 1.0 },
      { x: 910, len: 280, width: 11, speed: 0.85 },
      { x: 1260, len: 230, width: 10, speed: 0.95 },
      { x: 1580, len: 260, width: 12, speed: 0.8 },
      { x: 2040, len: 290, width: 13, speed: 0.9 },
      { x: 2420, len: 240, width: 10, speed: 1.05 },
      { x: 2820, len: 300, width: 12, speed: 0.85 },
    ];

    rootConfigs.forEach((cfg, idx) => {
      const gfx = this.trackObj(this.scene.add.graphics().setDepth(-1));
      gfx.setPosition(cfg.x, 0);

      // Main pale root tendril + fine side fork
      gfx.lineStyle(cfg.width, 0x9fb2ba, 0.42);
      gfx.beginPath();
      gfx.moveTo(0, 0);
      gfx.lineTo(-10, cfg.len * 0.35);
      gfx.lineTo(8, cfg.len * 0.72);
      gfx.lineTo(-4, cfg.len);
      gfx.strokePath();

      gfx.lineStyle(Math.max(2, cfg.width * 0.42), 0xcbd5e1, 0.34);
      gfx.beginPath();
      gfx.moveTo(-6, cfg.len * 0.4);
      gfx.lineTo(-26, cfg.len * 0.66);
      gfx.moveTo(6, cfg.len * 0.68);
      gfx.lineTo(22, cfg.len * 0.88);
      gfx.strokePath();

      this.swayRoots.push({
        gfx,
        baseX: cfg.x,
        phase: idx * 0.9,
        speed: cfg.speed,
      });
    });
  }

  private createCrackedStoneForeground(blocks: StoneBlockSpec[]): void {
    const stoneGfx = this.trackObj(this.scene.add.graphics().setDepth(2));

    for (const b of blocks) {
      // Base stone slab
      stoneGfx.fillStyle(0x101d24, 1);
      stoneGfx.fillRect(b.left, b.top, b.width, b.height);

      // Top walkable stone bevel
      stoneGfx.fillStyle(0x192d36, 1);
      stoneGfx.fillRect(b.left, b.top, b.width, Math.min(10, b.height));

      stoneGfx.lineStyle(2, 0x2c4c59, 0.92);
      stoneGfx.strokeRect(b.left, b.top, b.width, b.height);

      // Ancient masonry joint lines
      stoneGfx.lineStyle(1.2, 0x091217, 0.85);
      for (let x = b.left + 48; x < b.left + b.width - 20; x += 64) {
        stoneGfx.beginPath();
        stoneGfx.moveTo(x, b.top + 4);
        stoneGfx.lineTo(x, b.top + Math.min(b.height, 44));
        stoneGfx.strokePath();
      }

      // Cracked stone fissures
      if (b.cracked !== false) {
        stoneGfx.lineStyle(1.5, 0x070e12, 0.9);
        for (let cx = b.left + 36; cx < b.left + b.width - 30; cx += 140) {
          stoneGfx.beginPath();
          stoneGfx.moveTo(cx, b.top + 2);
          stoneGfx.lineTo(cx + 8, b.top + 14);
          stoneGfx.lineTo(cx + 3, b.top + 26);
          stoneGfx.lineTo(cx + 12, b.top + Math.min(34, b.height - 4));
          stoneGfx.strokePath();
        }
      }
    }
  }

  private createClimbableRootVine(climbRoot: {
    x: number;
    y: number;
    width: number;
    height: number;
  }): void {
    const cx = climbRoot.x + climbRoot.width / 2;
    const gfx = this.trackObj(this.scene.add.graphics().setDepth(3));

    // Pale woven root ladder connecting courtyard to upper seal ledge
    gfx.lineStyle(5, 0x94a3b8, 0.68);
    gfx.beginPath();
    gfx.moveTo(cx - 6, climbRoot.y);
    gfx.lineTo(cx - 4, climbRoot.y + climbRoot.height);
    gfx.moveTo(cx + 6, climbRoot.y);
    gfx.lineTo(cx + 4, climbRoot.y + climbRoot.height);
    gfx.strokePath();

    gfx.lineStyle(3, 0x5eead4, 0.55);
    for (let y = climbRoot.y + 18; y < climbRoot.y + climbRoot.height - 8; y += 26) {
      gfx.beginPath();
      gfx.moveTo(cx - 10, y);
      gfx.lineTo(cx + 10, y + 3);
      gfx.strokePath();
    }
  }

  private createCyanMossAndMushrooms(blocks: StoneBlockSpec[]): void {
    const decoGfx = this.trackObj(this.scene.add.graphics().setDepth(4));

    for (const b of blocks) {
      if (!b.mossyTop) {
        continue;
      }

      // Cyan glowing moss patches clinging along top edge
      for (let x = b.left + 16; x < b.left + b.width - 28; x += 58) {
        const patchW = 22 + ((x * 13) % 18);
        decoGfx.fillStyle(0x2dd4bf, 0.55);
        decoGfx.fillRoundedRect(x, b.top - 3, patchW, 6, 3);
        decoGfx.fillStyle(0x67e8f9, 0.42);
        decoGfx.fillRoundedRect(x + 4, b.top - 2, patchW * 0.5, 4, 2);

        const glow = this.trackObj(
          this.scene.add
            .ellipse(x + patchW / 2, b.top, patchW * 1.4, 14, 0x2dd4bf, 0.14)
            .setDepth(3)
        );
        this.mossGlows.push(glow);
        this.trackTween(
          this.scene.tweens.add({
            targets: glow,
            alpha: { from: 0.08, to: 0.24 },
            duration: 2400 + ((x * 7) % 1200),
            yoyo: true,
            repeat: -1,
            ease: "Sine.easeInOut",
          })
        );
      }

      // Clusters of small glowing mushrooms on ledges
      if (b.width >= 150) {
        const clusterXs = [b.left + 26, b.left + b.width - 34];
        for (const mx of clusterXs) {
          this.drawMushroomCluster(decoGfx, mx, b.top);
        }
      }
    }
  }

  private drawMushroomCluster(
    gfx: Phaser.GameObjects.Graphics,
    x: number,
    groundY: number
  ): void {
    const stems = [
      { dx: -7, h: 12, capW: 11, capH: 6, color: 0x5eead4 },
      { dx: 3, h: 17, capW: 14, capH: 7, color: 0x67e8f9 },
      { dx: 11, h: 9, capW: 9, capH: 5, color: 0x2dd4bf },
    ];

    for (const m of stems) {
      gfx.lineStyle(2, 0xcbd5e1, 0.78);
      gfx.beginPath();
      gfx.moveTo(x + m.dx, groundY);
      gfx.lineTo(x + m.dx, groundY - m.h);
      gfx.strokePath();

      gfx.fillStyle(m.color, 0.85);
      gfx.fillEllipse(
        x + m.dx,
        groundY - m.h,
        m.capW,
        m.capH
      );
    }

    this.trackObj(
      this.scene.add
        .circle(x + 2, groundY - 12, 18, 0x5eead4, 0.1)
        .setDepth(3)
    );
  }

  private createReflectiveWater(pool: {
    x: number;
    y: number;
    width: number;
    height: number;
  }): void {
    // Translucent shallow water body
    this.trackObj(
      this.scene.add
        .rectangle(pool.x, pool.y, pool.width, pool.height, 0x0c4a6e, 0.38)
        .setOrigin(0, 0)
        .setDepth(6)
    );

    // Subtle reflected light columns beneath the water surface
    const reflectCols = [0.2, 0.45, 0.72, 0.88];
    for (const ratio of reflectCols) {
      this.trackObj(
        this.scene.add
          .rectangle(
            pool.x + pool.width * ratio,
            pool.y + 4,
            18,
            pool.height - 10,
            0x67e8f9,
            0.08
          )
          .setOrigin(0.5, 0)
          .setDepth(6)
      );
    }

    // Bright thin meniscus surface + animated shimmer lines
    this.trackObj(
      this.scene.add
        .rectangle(pool.x, pool.y, pool.width, 2.5, 0x67e8f9, 0.65)
        .setOrigin(0, 0)
        .setDepth(7)
    );

    for (let i = 0; i < 4; i += 1) {
      const rx = pool.x + 36 + i * (pool.width / 4.2);
      const shimmer = this.trackObj(
        this.scene.add
          .rectangle(rx, pool.y + 8 + (i % 2) * 8, 36, 2, 0xa5f3fc, 0.35)
          .setDepth(7)
      );
      this.waterSurfaceLines.push(shimmer);
    }
  }

  private createFallingDroplets(pool: {
    x: number;
    y: number;
    width: number;
  }): void {
    const dropPositions = [
      { x: pool.x + 70, spawnY: 255, targetY: pool.y },
      { x: pool.x + 175, spawnY: 270, targetY: pool.y },
      { x: pool.x + 260, spawnY: 245, targetY: pool.y },
      { x: 1470, spawnY: 230, targetY: 780 },
      { x: 2410, spawnY: 240, targetY: 760 },
    ];

    dropPositions.forEach((p, idx) => {
      const dot = this.trackObj(
        this.scene.add
          .ellipse(p.x, p.spawnY, 3.5, 7, 0xa5f3fc, 0.78)
          .setDepth(7)
      );
      this.droplets.push({
        dot,
        spawnX: p.x,
        spawnY: p.spawnY,
        targetY: p.targetY,
        vy: 20,
        waitMs: idx * 700,
      });
    });
  }

  private spawnWaterRipple(x: number, y: number): void {
    const ripple = this.scene.add
      .ellipse(x, y, 6, 3, 0x67e8f9, 0)
      .setStrokeStyle(1.5, 0x99f6e4, 0.7)
      .setDepth(8);

    this.scene.tweens.add({
      targets: ripple,
      width: 28,
      height: 7,
      alpha: 0,
      duration: 420,
      ease: "Quad.easeOut",
      onComplete: () => ripple.destroy(),
    });
  }

  private createDustAndMist(worldWidth: number): void {
    for (let i = 0; i < 6; i += 1) {
      const mist = this.trackObj(
        this.scene.add
          .ellipse(
            i * 560,
            755 + (i % 2) * 18,
            540,
            120,
            0x164e63,
            0.12
          )
          .setDepth(12)
      );
      this.mistBands.push({
        shape: mist,
        speed: i % 2 === 0 ? 12 : -9,
      });
    }

    for (let i = 0; i < 48; i += 1) {
      const x = Phaser.Math.Between(60, worldWidth - 60);
      const y = Phaser.Math.Between(180, 790);
      const radius = Phaser.Math.FloatBetween(1.2, 2.7);
      const baseAlpha = Phaser.Math.FloatBetween(0.18, 0.45);
      const color = i % 3 === 0 ? 0xe2e8f0 : 0x67e8f9;
      const shape = this.trackObj(
        this.scene.add.circle(x, y, radius, color, baseAlpha).setDepth(14)
      );

      this.dustMotes.push({
        shape,
        vy: Phaser.Math.FloatBetween(7, 17),
        vx: Phaser.Math.FloatBetween(-4, 4),
        phase: Phaser.Math.FloatBetween(0, Math.PI * 2),
        baseAlpha,
      });
    }
  }
}
