import Phaser from "phaser";
import { PlatformCollision } from "../physics/PlatformCollision";
import { AwakeningArtLayer, type StoneBlockSpec } from "./AwakeningArtLayer";

export type ChamberLayoutConfig = {
  chamberId: number;
  title: string;
  worldWidth: number;
  worldHeight: number;
  spawnA: { x: number; y: number };
  spawnB: { x: number; y: number };
  pitThresholdY: number;
  plates: [
    { id: "plate_a"; x: number; y: number; width: number; height: number },
    { id: "plate_b"; x: number; y: number; width: number; height: number }
  ];
  door: { x: number; y: number; width: number; height: number };
  crystal: { x: number; y: number };
  enemyStart: { x: number; y: number };
  exitGate: { x: number; y: number; width: number; height: number };
  climbZones: Array<{ x: number; y: number; width: number; height: number }>;
  waterZones: Array<{ x: number; y: number; width: number; height: number }>;
  updateVisuals?: (deltaMs: number) => void;
};

const CHAMBER_LAYOUTS: Record<number, ChamberLayoutConfig> = {
  1: {
    chamberId: 1,
    title: "THE AWAKENING",
    worldWidth: 3200,
    worldHeight: 960,
    spawnA: { x: 190, y: 760 },
    spawnB: { x: 265, y: 760 },
    pitThresholdY: 930,
    plates: [
      { id: "plate_a", x: 1970, y: 562, width: 88, height: 18 },
      { id: "plate_b", x: 2140, y: 742, width: 88, height: 18 },
    ],
    door: { x: 2560, y: 540, width: 48, height: 220 },
    crystal: { x: 2295, y: 760 },
    enemyStart: { x: 2380, y: 710 },
    exitGate: { x: 2940, y: 620, width: 96, height: 140 },
    climbZones: [{ x: 1865, y: 580, width: 42, height: 180 }],
    waterZones: [{ x: 660, y: 760, width: 320, height: 70 }],
  },
  2: {
    chamberId: 2,
    title: "Chamber II — The Sunken Choir",
    worldWidth: 2400,
    worldHeight: 960,
    spawnA: { x: 180, y: 740 },
    spawnB: { x: 260, y: 740 },
    pitThresholdY: 930,
    plates: [
      { id: "plate_a", x: 640, y: 614, width: 84, height: 18 },
      { id: "plate_b", x: 1160, y: 724, width: 84, height: 18 },
    ],
    door: { x: 1640, y: 540, width: 44, height: 200 },
    crystal: { x: 1420, y: 740 },
    enemyStart: { x: 1480, y: 690 },
    exitGate: { x: 2090, y: 610, width: 90, height: 130 },
    climbZones: [{ x: 470, y: 530, width: 44, height: 210 }],
    waterZones: [{ x: 820, y: 740, width: 220, height: 90 }],
  },
};

/**
 * Builds cooperative chamber physics and visual decoration layers separately.
 */
export class CoopChamberLevel {
  constructor(
    private readonly scene: Phaser.Scene,
    private readonly collision: PlatformCollision
  ) {}

  build(chamberId: number): ChamberLayoutConfig {
    const base = CHAMBER_LAYOUTS[chamberId] ?? CHAMBER_LAYOUTS[1];

    if (base.chamberId === 1) {
      return this.buildAwakeningChamber(base);
    }

    return this.buildChamberTwo(base);
  }

  private buildAwakeningChamber(base: ChamberLayoutConfig): ChamberLayoutConfig {
    const blocks: StoneBlockSpec[] = [
      // Boundary walls & ceiling
      { left: 0, top: 120, width: 56, height: 640, cracked: true },
      { left: 3144, top: 120, width: 56, height: 640, cracked: true },
      // Overhead stone arch above Sealed Ancient Door
      { left: 2536, top: 120, width: 48, height: 420, cracked: true },

      // Zone 1: Awakening Sanctuary Floor + Water Basin Floor + East Bank
      { left: 0, top: 760, width: 660, height: 200, mossyTop: true, cracked: true },
      { left: 660, top: 830, width: 320, height: 130, cracked: true },
      { left: 980, top: 760, width: 300, height: 200, mossyTop: true, cracked: true },

      // Zone 2: Sunken Steps (platforming progression) + Lower safe floor
      { left: 1280, top: 780, width: 520, height: 180, mossyTop: true, cracked: true },
      { left: 1180, top: 680, width: 150, height: 40, mossyTop: true, cracked: true },
      { left: 1390, top: 590, width: 170, height: 40, mossyTop: true, cracked: true },
      { left: 1620, top: 510, width: 190, height: 42, mossyTop: true, cracked: true },

      // Zone 3 & 4: Sealed Door Courtyard + Upper Seal Ledge + Exit Sanctuary
      { left: 1800, top: 760, width: 1400, height: 200, mossyTop: true, cracked: true },
      { left: 1860, top: 580, width: 220, height: 40, mossyTop: true, cracked: true },
    ];

    // 1. Register pure invisible physics colliders (separate from decoration!)
    for (const b of blocks) {
      this.collision.addColliderRect(b.left, b.top, b.width, b.height);
    }

    // 2. Render pure atmospheric visual decoration & animations
    const artLayer = new AwakeningArtLayer(this.scene);
    artLayer.build(
      base.worldWidth,
      base.worldHeight,
      blocks,
      base.waterZones[0],
      base.climbZones[0]
    );

    return {
      ...base,
      updateVisuals: (deltaMs: number) => artLayer.update(deltaMs),
    };
  }

  private buildChamberTwo(base: ChamberLayoutConfig): ChamberLayoutConfig {
    const { worldWidth, worldHeight } = base;
    const sky = this.scene.add.graphics().setDepth(-20);
    sky.fillGradientStyle(0x04080b, 0x04080b, 0x0a1c29, 0x09161b, 1);
    sky.fillRect(0, 0, worldWidth, worldHeight);

    for (const x of [220, 580, 960, 1340, 1740, 2120]) {
      this.scene.add
        .rectangle(x, worldHeight, 84, 620, 0x0b1a20, 0.42)
        .setOrigin(0.5, 1)
        .setScrollFactor(0.4, 0.75)
        .setDepth(-10);
    }

    const c = this.collision;
    c.addSolidBlock(0, 160, 48, 580, 0x0d1920, 0x26414b);
    c.addSolidBlock(worldWidth - 48, 160, 48, 580, 0x0d1920, 0x26414b);
    c.addSolidBlock(base.door.x - 22, 160, 44, base.door.y - 160, 0x101d24, 0x2a4954);

    c.addSolidBlock(0, 740, 820, 220, 0x101d24, 0x2a4954);
    c.addSolidBlock(820, 830, 220, 130, 0x101d24, 0x2a4954);
    c.addSolidBlock(1040, 740, 1360, 220, 0x101d24, 0x2a4954);
    c.addSolidBlock(420, 630, 310, 38, 0x162a33, 0x3b6775);
    c.addSolidBlock(840, 550, 180, 38, 0x162a33, 0x3b6775);

    for (const zone of base.climbZones) {
      const cx = zone.x + zone.width / 2;
      this.scene.add.rectangle(cx, zone.y, 6, zone.height, 0x2dd4bf, 0.35).setOrigin(0.5, 0);
      for (let y = zone.y + 16; y < zone.y + zone.height; y += 24) {
        this.scene.add.rectangle(cx, y, 22, 4, 0x5eead4, 0.6).setOrigin(0.5, 0.5);
      }
    }

    for (const pool of base.waterZones) {
      this.scene.add.rectangle(pool.x, pool.y, pool.width, pool.height, 0x0ea5e9, 0.25).setOrigin(0, 0).setDepth(5);
      this.scene.add.rectangle(pool.x, pool.y, pool.width, 3, 0x67e8f9, 0.65).setOrigin(0, 0).setDepth(6);
    }

    return base;
  }
}
