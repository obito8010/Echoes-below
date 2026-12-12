import Phaser from "phaser";
import { PlatformCollision } from "../physics/PlatformCollision";

export type RectZone = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type CavernLevelInfo = {
  worldWidth: number;
  worldHeight: number;
  spawnA: { x: number; y: number };
  spawnB: { x: number; y: number };
  pitThresholdY: number;
  climbZones: RectZone[];
  waterZones: RectZone[];
  interactStonePos: { x: number; y: number };
};

/**
 * Builds the playable platformer test cavern (3200 x 1100)
 * including climbable stone chains, a shallow water pool, and an interactive stone.
 * Contains zero enemies.
 */
export class PrototypeCavernLevel {
  readonly info: CavernLevelInfo = {
    worldWidth: 3200,
    worldHeight: 1100,
    spawnA: { x: 180, y: 780 },
    spawnB: { x: 260, y: 780 },
    pitThresholdY: 1065,
    climbZones: [{ x: 870, y: 475, width: 46, height: 345 }],
    waterZones: [{ x: 1320, y: 760, width: 300, height: 140 }],
    interactStonePos: { x: 455, y: 700 },
  };

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly collision: PlatformCollision
  ) {}

  build(): CavernLevelInfo {
    this.createBackdrop();
    this.createSolidGeometry();
    this.createTraversalVisuals();
    this.createAmbientSpores();
    return this.info;
  }

  private createBackdrop(): void {
    const { worldWidth, worldHeight } = this.info;

    const sky = this.scene.add.graphics();
    sky.fillGradientStyle(0x04080b, 0x04080b, 0x0d2128, 0x09161b, 1);
    sky.fillRect(0, 0, worldWidth, worldHeight);

    const pillars = [
      { x: 220, w: 92, h: 720, scroll: 0.35, alpha: 0.42 },
      { x: 540, w: 64, h: 580, scroll: 0.35, alpha: 0.32 },
      { x: 920, w: 110, h: 760, scroll: 0.45, alpha: 0.38 },
      { x: 1380, w: 78, h: 620, scroll: 0.4, alpha: 0.35 },
      { x: 1780, w: 120, h: 790, scroll: 0.45, alpha: 0.4 },
      { x: 2240, w: 86, h: 660, scroll: 0.38, alpha: 0.36 },
      { x: 2740, w: 112, h: 740, scroll: 0.42, alpha: 0.42 },
    ];

    for (const pillar of pillars) {
      this.scene.add
        .rectangle(
          pillar.x,
          worldHeight,
          pillar.w,
          pillar.h,
          0x0b1a20,
          pillar.alpha
        )
        .setOrigin(0.5, 1)
        .setScrollFactor(pillar.scroll, 0.7);
    }

    this.scene.add
      .rectangle(worldWidth / 2, 820, worldWidth, 220, 0x16424c, 0.14)
      .setOrigin(0.5, 0.5);
  }

  private createSolidGeometry(): void {
    const c = this.collision;

    // 1. Starting Sanctuary Floor
    c.addSolidBlock(0, 820, 1040, 280, 0x101d24, 0x2a4954);
    c.addSolidBlock(0, 260, 48, 560, 0x0d1920, 0x26414b);

    // 2. Stepped Solid Platforms
    c.addSolidBlock(360, 700, 190, 38, 0x162a33, 0x3b6775);
    c.addSolidBlock(600, 585, 200, 38, 0x162a33, 0x3b6775);
    c.addSolidBlock(850, 475, 190, 38, 0x162a33, 0x3b6775);

    // 3. Coyote-time Chasm + Mid-air Bridge Platform + Water Pool Basin
    c.addSolidBlock(1140, 770, 160, 40, 0x162a33, 0x3b6775);
    c.addSolidBlock(1320, 900, 300, 200, 0x101d24, 0x2a4954); // Pool floor

    // 4. Low Stone Tunnel (ceiling collision test)
    c.addSolidBlock(1620, 780, 520, 320, 0x101d24, 0x2a4954);
    c.addSolidBlock(1660, 585, 280, 64, 0x14262f, 0x3b6775);

    // 5. Tall Solid Wall Barrier + Climbable Ledges
    c.addSolidBlock(2140, 540, 96, 560, 0x12222a, 0x345a67);
    c.addSolidBlock(1965, 660, 145, 38, 0x162a33, 0x3b6775);
    c.addSolidBlock(2280, 620, 180, 38, 0x162a33, 0x3b6775);
    c.addSolidBlock(2520, 710, 180, 38, 0x162a33, 0x3b6775);

    // 6. Far Sanctuary Terrace + Right Boundary Wall
    c.addSolidBlock(2740, 780, 460, 320, 0x101d24, 0x2a4954);
    c.addSolidBlock(3152, 260, 48, 520, 0x0d1920, 0x26414b);
  }

  private createTraversalVisuals(): void {
    // Climbable stone chain visual
    for (const zone of this.info.climbZones) {
      const centerX = zone.x + zone.width / 2;
      this.scene.add
        .rectangle(centerX, zone.y, 6, zone.height, 0x2dd4bf, 0.35)
        .setOrigin(0.5, 0);
      for (let y = zone.y + 16; y < zone.y + zone.height; y += 26) {
        this.scene.add
          .rectangle(centerX, y, 22, 4, 0x5eead4, 0.6)
          .setOrigin(0.5, 0.5);
      }
      this.scene.add
        .text(centerX, zone.y - 22, "CLIMB", {
          fontSize: "11px",
          color: "#5eead4",
        })
        .setOrigin(0.5);
    }

    // Shallow cavern water basin visual
    for (const pool of this.info.waterZones) {
      this.scene.add
        .rectangle(pool.x, pool.y, pool.width, pool.height, 0x0ea5e9, 0.24)
        .setOrigin(0, 0)
        .setDepth(5);
      this.scene.add
        .rectangle(pool.x, pool.y, pool.width, 3, 0x67e8f9, 0.65)
        .setOrigin(0, 0)
        .setDepth(6);
      this.scene.add
        .text(pool.x + pool.width / 2, pool.y - 16, "WATER POOL (SWIM)", {
          fontSize: "11px",
          color: "#67e8f9",
        })
        .setOrigin(0.5);
    }

    // Interactive ancient rune monolith
    const stone = this.info.interactStonePos;
    this.scene.add
      .rectangle(stone.x, stone.y, 26, 42, 0x16323d, 0.95)
      .setStrokeStyle(1.5, 0x5eead4, 0.7)
      .setOrigin(0.5, 1);
    this.scene.add
      .text(stone.x, stone.y - 54, "RUNE [E]", {
        fontSize: "11px",
        color: "#7dd3fc",
      })
      .setOrigin(0.5);
  }

  private createAmbientSpores(): void {
    const { worldWidth } = this.info;
    for (let i = 0; i < 42; i += 1) {
      const x = Phaser.Math.Between(60, worldWidth - 60);
      const y = Phaser.Math.Between(220, 860);
      const radius = Phaser.Math.FloatBetween(1.4, 3.0);
      const color = i % 2 === 0 ? 0x67e8f9 : 0x5eead4;
      const mote = this.scene.add.circle(x, y, radius, color, 0.34);

      this.scene.tweens.add({
        targets: mote,
        y: y - Phaser.Math.Between(24, 65),
        alpha: { from: 0.12, to: 0.5 },
        duration: Phaser.Math.Between(2800, 5200),
        yoyo: true,
        repeat: -1,
        delay: Phaser.Math.Between(0, 2000),
        ease: "Sine.easeInOut",
      });
    }
  }
}
