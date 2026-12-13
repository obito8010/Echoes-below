import Phaser from "phaser";
import type { StoneBlockSpec } from "./AwakeningArtLayer";

type WarmMote = {
  shape: Phaser.GameObjects.Arc;
  vx: number;
  vy: number;
  phase: number;
  baseAlpha: number;
};

type BlinkingGauge = {
  dot: Phaser.GameObjects.Arc;
  phase: number;
  speed: number;
};

/**
 * Pure visual decoration & environmental animation layer for Location 2: THE SHELTER.
 * Features a swinging amber lantern, hunched Caretaker NPC placeholder,
 * underground maintenance equipment, and a carved stone resting bench.
 * Zero physics colliders and zero embedded background text.
 */
export class ShelterArtLayer {
  private readonly ownedObjects: Phaser.GameObjects.GameObject[] = [];
  private readonly ownedTweens: Phaser.Tweens.Tween[] = [];
  private readonly warmMotes: WarmMote[] = [];
  private readonly gauges: BlinkingGauge[] = [];

  private lanternRig: Phaser.GameObjects.Container | null = null;
  private lanternCoreGlow: Phaser.GameObjects.Arc | null = null;
  private lanternAura: Phaser.GameObjects.Ellipse | null = null;
  private caretakerRig: Phaser.GameObjects.Container | null = null;
  private caretakerStaffGlow: Phaser.GameObjects.Arc | null = null;
  private animPhase = 0;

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
    this.warmMotes.length = 0;
    this.gauges.length = 0;
    this.lanternRig = null;
    this.lanternCoreGlow = null;
    this.lanternAura = null;
    this.caretakerRig = null;
    this.caretakerStaffGlow = null;
  }

  build(
    worldWidth: number,
    worldHeight: number,
    blocks: StoneBlockSpec[],
    climbLadder: { x: number; y: number; width: number; height: number } | undefined,
    npcPos: { x: number; y: number }
  ): void {
    this.createShelterBackdrop(worldWidth, worldHeight);
    this.createForegroundStone(blocks);
    if (climbLadder) {
      this.createMaintenanceLadder(climbLadder);
    }
    this.createRestingBench(930, 760);
    this.createAmberLantern(950, 455);
    this.createMaintenanceEquipment(785, 760, 1210, 760);
    this.createCaretakerNpc(npcPos.x, npcPos.y);
    this.createWarmEmbers(worldWidth);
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
    this.animPhase += dt * 1.9;

    // Gentle amber lantern sway and flame breathing
    if (this.lanternRig) {
      this.lanternRig.setAngle(Math.sin(this.animPhase * 0.85) * 3.2);
    }
    if (this.lanternCoreGlow) {
      const flicker = 0.86 + 0.14 * Math.sin(this.animPhase * 3.7);
      this.lanternCoreGlow.setScale(flicker);
    }
    if (this.lanternAura) {
      this.lanternAura.alpha = 0.11 + 0.03 * Math.sin(this.animPhase * 2.4);
    }

    // Caretaker subtle breathing and hood/staff poise
    if (this.caretakerRig) {
      this.caretakerRig.y =
        this.caretakerRig.getData("baseY") + Math.sin(this.animPhase * 0.9) * 1.3;
    }

    // Maintenance pressure gauges telemetry flicker
    for (const g of this.gauges) {
      g.phase += dt * g.speed;
      g.dot.alpha = 0.38 + 0.55 * (0.5 + 0.5 * Math.sin(g.phase));
    }

    // Warm sanctuary ember/dust motes
    for (const m of this.warmMotes) {
      m.phase += dt * 1.6;
      m.shape.x += m.vx * dt;
      m.shape.y += m.vy * dt;
      m.shape.alpha = m.baseAlpha * (0.55 + 0.45 * Math.sin(m.phase));

      if (m.shape.y < 320) {
        m.shape.y = 755;
      }
    }
  }

  private createShelterBackdrop(worldWidth: number, worldHeight: number): void {
    const sky = this.trackObj(this.scene.add.graphics().setDepth(-20));
    sky.fillGradientStyle(0x060c12, 0x060c12, 0x102029, 0x09131a, 1);
    sky.fillRect(0, 0, worldWidth, worldHeight);

    // Distant subterranean vaulted arches
    const arches = this.trackObj(
      this.scene.add.graphics().setDepth(-14).setScrollFactor(0.45, 0.8)
    );
    arches.fillStyle(0x0b1820, 0.65);
    for (let x = 140; x < worldWidth; x += 380) {
      arches.fillRect(x, 180, 74, worldHeight - 180);
      arches.lineStyle(2, 0x1e3a46, 0.45);
      arches.strokeRect(x, 180, 74, worldHeight - 180);
    }

    // Shelter ceiling bulkhead beam framing the resting hearth
    const vault = this.trackObj(this.scene.add.graphics().setDepth(-6));
    vault.fillStyle(0x0e1a22, 0.92);
    vault.fillRect(540, 220, 960, 240);
    vault.lineStyle(2.5, 0x2a4552, 0.85);
    vault.strokeRect(540, 220, 960, 240);

    // Lower vertical drop-down shaft walls & carved passage landmarks (x: 340..460, y: 760..1120)
    vault.fillStyle(0x05090d, 0.92);
    vault.fillRect(340, 760, 120, Math.max(200, worldHeight - 760));
    // Carved stone chute capstones framing the opening cleanly
    vault.fillStyle(0x1e323d, 0.95);
    vault.fillRect(326, 754, 18, 22);
    vault.fillRect(456, 754, 18, 22);
    vault.lineStyle(1.5, 0x5eead4, 0.52);
    vault.strokeRect(326, 754, 18, 22);
    vault.strokeRect(456, 754, 18, 22);
    vault.lineStyle(2, 0x334155, 0.78);
    vault.beginPath();
    vault.moveTo(340, 760);
    vault.lineTo(340, worldHeight);
    vault.moveTo(460, 760);
    vault.lineTo(460, worldHeight);
    vault.strokePath();
    // Subtle pale-cyan guide rungs/beacons & illuminated landing sill at y = 1055
    vault.lineStyle(1.5, 0x2dd4bf, 0.34);
    for (const guideY of [825, 900, 975]) {
      vault.lineBetween(346, guideY, 356, guideY + 6);
      vault.lineBetween(454, guideY, 444, guideY + 6);
    }
    vault.fillStyle(0x164e63, 0.24);
    vault.fillRect(342, 1020, 116, 35);
    vault.lineStyle(2, 0x5eead4, 0.65);
    vault.lineBetween(344, 1054, 456, 1054);

    // Subtle arched shelter alcove behind the Caretaker & bench
    vault.fillStyle(0x081016, 0.85);
    vault.fillRoundedRect(740, 440, 560, 320, { tl: 180, tr: 180, bl: 0, br: 0 });
    vault.lineStyle(2, 0x3b5059, 0.7);
    vault.strokeRoundedRect(740, 440, 560, 320, { tl: 180, tr: 180, bl: 0, br: 0 });

    // Upper-east balcony corbels & Overgrowth canopy loop arch framing (x: 2040..2348, y: 495)
    vault.fillStyle(0x13222a, 0.92);
    vault.fillTriangle(2042, 529, 2110, 529, 2042, 578);
    vault.fillTriangle(2346, 529, 2278, 529, 2346, 578);
    vault.lineStyle(2, 0x2dd4bf, 0.35);
    vault.strokeRoundedRect(2180, 345, 100, 150, { tl: 44, tr: 44, bl: 0, br: 0 });
    vault.lineStyle(2, 0x34d399, 0.48);
    vault.lineBetween(2192, 348, 2184, 412);
    vault.lineBetween(2268, 348, 2274, 424);

    // Subtle maintenance crawl-duct highlight under stone lintel (x: 330..416, y: 504..540)
    vault.fillStyle(0xfbbf24, 0.08);
    vault.fillRect(326, 504, 94, 36);
    vault.lineStyle(1.5, 0xfbbf24, 0.36);
    vault.lineBetween(332, 505, 414, 505);
    vault.lineBetween(328, 538, 418, 538);
  }

  private createForegroundStone(blocks: StoneBlockSpec[]): void {
    const g = this.trackObj(this.scene.add.graphics().setDepth(2));
    for (const b of blocks) {
      g.fillStyle(0x132028, 1);
      g.fillRect(b.left, b.top, b.width, b.height);
      g.lineStyle(2, 0x2f4d59, 0.9);
      g.strokeRect(b.left, b.top, b.width, b.height);

      // Subtle masonry brick seams
      g.lineStyle(1, 0x0a1318, 0.65);
      for (let bx = b.left + 44; bx < b.left + b.width - 20; bx += 64) {
        g.beginPath();
        g.moveTo(bx, b.top + 6);
        g.lineTo(bx, Math.min(b.top + b.height - 6, b.top + 56));
        g.strokePath();
      }

      if (b.mossyTop) {
        g.fillStyle(0x475569, 0.35);
        g.fillRect(b.left + 4, b.top, b.width - 8, 4);
      }
    }
  }

  private createMaintenanceLadder(ladder: {
    x: number;
    y: number;
    width: number;
    height: number;
  }): void {
    const cx = ladder.x + ladder.width / 2;
    const g = this.trackObj(this.scene.add.graphics().setDepth(3));
    g.lineStyle(4, 0x475569, 0.95);
    g.beginPath();
    g.moveTo(cx - 11, ladder.y);
    g.lineTo(cx - 11, ladder.y + ladder.height);
    g.moveTo(cx + 11, ladder.y);
    g.lineTo(cx + 11, ladder.y + ladder.height);
    g.strokePath();

    g.lineStyle(3, 0x94a3b8, 0.85);
    for (let ry = ladder.y + 16; ry < ladder.y + ladder.height - 8; ry += 24) {
      g.beginPath();
      g.moveTo(cx - 11, ry);
      g.lineTo(cx + 11, ry);
      g.strokePath();
    }
  }

  private createRestingBench(centerX: number, floorY: number): void {
    const g = this.trackObj(this.scene.add.graphics().setDepth(3));
    // Carved stone bench pillars
    g.fillStyle(0x273842, 1);
    g.fillRect(centerX - 46, floorY - 22, 14, 22);
    g.fillRect(centerX + 32, floorY - 22, 14, 22);
    // Smooth stone seat slab
    g.fillStyle(0x364a57, 1);
    g.fillRoundedRect(centerX - 58, floorY - 30, 116, 12, 4);
    g.lineStyle(1.5, 0x64748b, 0.75);
    g.strokeRoundedRect(centerX - 58, floorY - 30, 116, 12, 4);
    // Resting woven cloth pad
    g.fillStyle(0x78350f, 0.88);
    g.fillRoundedRect(centerX - 42, floorY - 34, 48, 6, 3);
  }

  private createAmberLantern(x: number, ceilingY: number): void {
    // Wide warm sanctuary light pool over bench & Caretaker
    this.lanternAura = this.trackObj(
      this.scene.add.ellipse(x, ceilingY + 210, 390, 290, 0xf59e0b, 0.12).setDepth(1)
    );

    const rig = this.trackObj(
      this.scene.add.container(x, ceilingY).setDepth(5)
    );
    this.lanternRig = rig;

    const gfx = this.scene.add.graphics();
    // Iron suspension chain
    gfx.lineStyle(2.5, 0x475569, 0.95);
    gfx.beginPath();
    gfx.moveTo(0, 0);
    gfx.lineTo(0, 96);
    gfx.strokePath();

    // Wrought-iron lantern cap & cage
    gfx.fillStyle(0x1e293b, 1);
    gfx.fillTriangle(-16, 108, 0, 94, 16, 108);
    gfx.fillRect(-13, 136, 26, 6);
    gfx.lineStyle(2, 0x334155, 0.95);
    gfx.strokeRect(-11, 108, 22, 28);

    const outerGlow = this.scene.add.circle(0, 122, 34, 0xf59e0b, 0.18);
    const coreGlow = this.scene.add.circle(0, 122, 9, 0xfcd34d, 0.95);
    this.lanternCoreGlow = coreGlow;

    rig.add([outerGlow, gfx, coreGlow]);
  }

  private createMaintenanceEquipment(
    rackX: number,
    floorY: number,
    boilerX: number,
    boilerFloorY: number
  ): void {
    const g = this.trackObj(this.scene.add.graphics().setDepth(3));

    // Copper conduit pipes running along shelter back wall toward east bulkhead
    g.lineStyle(5, 0x7c2d12, 0.85);
    g.beginPath();
    g.moveTo(boilerX, boilerFloorY - 96);
    g.lineTo(boilerX, boilerFloorY - 148);
    g.lineTo(1680, boilerFloorY - 148);
    g.strokePath();

    g.lineStyle(3, 0xb45309, 0.7);
    g.beginPath();
    g.moveTo(boilerX + 26, boilerFloorY - 88);
    g.lineTo(boilerX + 26, boilerFloorY - 134);
    g.lineTo(1680, boilerFloorY - 134);
    g.strokePath();

    // Wall-mounted maintenance tool rack & coiled cable
    g.fillStyle(0x1f2d38, 1);
    g.fillRect(rackX - 44, floorY - 88, 88, 10);
    g.lineStyle(1.5, 0x475569, 0.8);
    g.strokeRect(rackX - 44, floorY - 88, 88, 10);
    // Wrenches & calipers hanging from rack
    g.fillStyle(0x64748b, 0.95);
    g.fillRect(rackX - 30, floorY - 78, 5, 34);
    g.fillCircle(rackX - 27.5, floorY - 44, 5);
    g.fillRect(rackX - 6, floorY - 78, 6, 40);
    g.fillRect(rackX + 20, floorY - 78, 4, 28);
    // Supply crate beneath rack
    g.fillStyle(0x283540, 1);
    g.fillRect(rackX - 38, floorY - 30, 56, 30);
    g.lineStyle(1.5, 0x475569, 0.9);
    g.strokeRect(rackX - 38, floorY - 30, 56, 30);

    // Riveted maintenance boiler & regulator tank
    g.fillStyle(0x1e293b, 1);
    g.fillRoundedRect(boilerX - 40, boilerFloorY - 102, 80, 102, {
      tl: 24,
      tr: 24,
      bl: 4,
      br: 4,
    });
    g.lineStyle(2, 0x475569, 0.9);
    g.strokeRoundedRect(boilerX - 40, boilerFloorY - 102, 80, 102, {
      tl: 24,
      tr: 24,
      bl: 4,
      br: 4,
    });
    // Iron inspection hatch & pressure dial
    g.fillStyle(0x0f172a, 1);
    g.fillCircle(boilerX - 10, boilerFloorY - 62, 13);
    g.lineStyle(2, 0xd97706, 0.75);
    g.strokeCircle(boilerX - 10, boilerFloorY - 62, 13);

    // Blinking maintenance gauge indicator lights
    const led1 = this.trackObj(
      this.scene.add.circle(boilerX + 18, boilerFloorY - 72, 3.5, 0xfbbf24, 0.85).setDepth(4)
    );
    const led2 = this.trackObj(
      this.scene.add.circle(boilerX + 18, boilerFloorY - 56, 3.5, 0x5eead4, 0.85).setDepth(4)
    );
    this.gauges.push(
      { dot: led1, phase: 0.2, speed: 2.2 },
      { dot: led2, phase: 1.9, speed: 3.1 }
    );
  }

  private createCaretakerNpc(x: number, y: number): void {
    const rig = this.trackObj(this.scene.add.container(x, y).setDepth(7));
    rig.setData("baseY", y);
    this.caretakerRig = rig;

    const gfx = this.scene.add.graphics();
    // Tattered layered shelter cloak silhouette (placeholder NPC design)
    gfx.fillStyle(0x16242d, 0.98);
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
    gfx.lineStyle(1.8, 0x475569, 0.85);
    gfx.strokePoints(
      [
        new Phaser.Geom.Point(-22, 0),
        new Phaser.Geom.Point(-18, -52),
        new Phaser.Geom.Point(-4, -76),
        new Phaser.Geom.Point(14, -64),
        new Phaser.Geom.Point(20, 0),
      ],
      false,
      true
    );

    // Hooded mantle & calm pale-amber eye slit
    gfx.fillStyle(0x233642, 0.98);
    gfx.fillEllipse(-1, -60, 26, 28);
    gfx.fillStyle(0xfcd34d, 0.88);
    gfx.fillRoundedRect(-8, -62, 7, 3, 1.5);

    // Maintenance crook staff with hanging amber charm
    gfx.lineStyle(3, 0x78350f, 1);
    gfx.beginPath();
    gfx.moveTo(-24, 0);
    gfx.lineTo(-27, -72);
    gfx.lineTo(-18, -80);
    gfx.strokePath();

    const staffGlow = this.scene.add.circle(-18, -73, 5, 0xfbbf24, 0.65);
    this.caretakerStaffGlow = staffGlow;

    rig.add([gfx, staffGlow]);
  }

  private createWarmEmbers(worldWidth: number): void {
    for (let i = 0; i < 24; i += 1) {
      const mx = Phaser.Math.Between(620, Math.min(worldWidth - 300, 1560));
      const my = Phaser.Math.Between(390, 750);
      const radius = Phaser.Math.FloatBetween(1.4, 2.8);
      const isAmber = i % 3 !== 0;
      const shape = this.trackObj(
        this.scene.add
          .circle(mx, my, radius, isAmber ? 0xfbbf24 : 0x99f6e4, 0.4)
          .setDepth(8)
      );
      this.warmMotes.push({
        shape,
        vx: Phaser.Math.FloatBetween(-5, 6),
        vy: Phaser.Math.FloatBetween(-12, -5),
        phase: Phaser.Math.FloatBetween(0, Math.PI * 2),
        baseAlpha: Phaser.Math.FloatBetween(0.24, 0.52),
      });
    }
  }
}
