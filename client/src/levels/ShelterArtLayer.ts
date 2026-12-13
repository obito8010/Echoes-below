import Phaser from "phaser";
import type { StoneBlockSpec } from "./AwakeningArtLayer";

type WarmMote = {
  shape: Phaser.GameObjects.Arc;
  vx: number;
  vy: number;
  phase: number;
  baseAlpha: number;
};

type AmberVesselGlow = {
  dot: Phaser.GameObjects.Arc;
  phase: number;
  speed: number;
};

/**
 * Atmospheric organic visual layer for Location 2: THE ROOTBOUND SANCTUARY.
 * A forgotten refuge woven inside the hollow remains of a colossal ancient tree:
 * curving root vaults, moss-draped platforms, old dormitory alcoves,
 * workshop amber vessels, lower cistern water pool, and Sanctuary hearth.
 * Pure visual layer — zero physics colliders and zero embedded text.
 */
export class ShelterArtLayer {
  private readonly ownedObjects: Phaser.GameObjects.GameObject[] = [];
  private readonly ownedTweens: Phaser.Tweens.Tween[] = [];
  private readonly warmMotes: WarmMote[] = [];
  private readonly vesselGlows: AmberVesselGlow[] = [];

  private lanternRig: Phaser.GameObjects.Container | null = null;
  private lanternCoreGlow: Phaser.GameObjects.Arc | null = null;
  private lanternAura: Phaser.GameObjects.Ellipse | null = null;
  private cisternSurface: Phaser.GameObjects.Graphics | null = null;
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
    this.vesselGlows.length = 0;
    this.lanternRig = null;
    this.lanternCoreGlow = null;
    this.lanternAura = null;
    this.cisternSurface = null;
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
    this.createRootboundBackdrop(worldWidth, worldHeight);
    this.createSevenSanctuaryZones(worldHeight, waterZone);
    this.createRootboundTerrain(blocks);
    if (climbVine) {
      this.createBraidedRootVine(climbVine);
    }
    this.createHearthRestingBench(920, 760);
    this.createAmberRootLantern(945, 455);
    this.createRootWorkshopProps(1195, 760);
    this.createCaretakerNpc(npcPos.x, npcPos.y);
    this.createWarmSanctuaryMotes(worldWidth);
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
    this.animPhase += dt * 1.85;

    if (this.lanternRig) {
      this.lanternRig.setAngle(Math.sin(this.animPhase * 0.85) * 3.0);
    }
    if (this.lanternCoreGlow) {
      this.lanternCoreGlow.setScale(0.86 + 0.14 * Math.sin(this.animPhase * 3.5));
    }
    if (this.lanternAura) {
      this.lanternAura.alpha = 0.12 + 0.03 * Math.sin(this.animPhase * 2.3);
    }
    if (this.caretakerRig) {
      this.caretakerRig.y =
        this.caretakerRig.getData("baseY") + Math.sin(this.animPhase * 0.9) * 1.2;
    }
    if (this.cisternSurface) {
      this.cisternSurface.y = Math.sin(this.animPhase * 1.6) * 1.1;
    }

    for (const v of this.vesselGlows) {
      v.phase += dt * v.speed;
      v.dot.alpha = 0.42 + 0.5 * (0.5 + 0.5 * Math.sin(v.phase));
    }

    for (const m of this.warmMotes) {
      m.phase += dt * 1.5;
      m.shape.x += m.vx * dt;
      m.shape.y += m.vy * dt;
      m.shape.alpha = m.baseAlpha * (0.52 + 0.48 * Math.sin(m.phase));
      if (m.shape.y < 260) {
        m.shape.y = 758;
      }
    }
  }

  private createRootboundBackdrop(worldWidth: number, worldHeight: number): void {
    // Deep forest-charcoal & warm moss-emerald sky gradient inside the colossal hollow tree
    const sky = this.trackObj(this.scene.add.graphics().setDepth(-20));
    sky.fillGradientStyle(0x050b0e, 0x050b0e, 0x0f1f21, 0x091316, 1);
    sky.fillRect(0, 0, worldWidth, worldHeight);

    // Distant colossal hollow-trunk heartwood ribs (parallax 0.35)
    const farTrunks = this.trackObj(
      this.scene.add.graphics().setDepth(-15).setScrollFactor(0.35, 0.78)
    );
    for (let x = 90; x < worldWidth; x += 310) {
      farTrunks.fillStyle(0x0a1619, 0.72);
      farTrunks.fillEllipse(x, worldHeight * 0.58, 128, worldHeight * 1.05);
      farTrunks.lineStyle(2, 0x1a3033, 0.35);
      farTrunks.beginPath();
      farTrunks.moveTo(x - 14, 140);
      farTrunks.lineTo(x - 24, worldHeight);
      farTrunks.moveTo(x + 18, 160);
      farTrunks.lineTo(x + 28, worldHeight);
      farTrunks.strokePath();
    }

    // Mid-depth sweeping canopy root arches (parallax 0.6)
    const midRoots = this.trackObj(
      this.scene.add.graphics().setDepth(-10).setScrollFactor(0.6, 0.88)
    );
    midRoots.fillStyle(0x0d1b1d, 0.82);
    for (const archX of [320, 960, 1520, 2080]) {
      midRoots.fillEllipse(archX, 130, 520, 240);
      midRoots.lineStyle(5, 0x1f332e, 0.45);
      midRoots.beginPath();
      midRoots.moveTo(archX - 180, 120);
      midRoots.lineTo(archX - 240, 620);
      midRoots.moveTo(archX + 165, 110);
      midRoots.lineTo(archX + 230, 590);
      midRoots.strokePath();
    }

    // Dappled amber & pale-cyan light shafts filtering through upper canopy cracks
    const beams = this.trackObj(this.scene.add.graphics().setDepth(-7));
    for (const bx of [240, 740, 1020, 1380, 2120]) {
      beams.fillStyle(bx === 1020 || bx === 1380 ? 0xf59e0b : 0x5eead4, 0.045);
      beams.fillPoints(
        [
          new Phaser.Geom.Point(bx - 30, 40),
          new Phaser.Geom.Point(bx + 42, 40),
          new Phaser.Geom.Point(bx + 150, 760),
          new Phaser.Geom.Point(bx - 65, 760),
        ],
        true
      );
    }
  }

  private createSevenSanctuaryZones(
    worldHeight: number,
    waterZone?: { x: number; y: number; width: number; height: number }
  ): void {
    const g = this.trackObj(this.scene.add.graphics().setDepth(-5));

    // ZONE 1 — Main Entrance Hollow Arch (x: 40..250)
    g.fillStyle(0x16221f, 0.88);
    g.fillEllipse(135, 520, 220, 440);
    g.fillStyle(0x060c0f, 0.94);
    g.fillRoundedRect(62, 570, 130, 190, { tl: 64, tr: 64, bl: 0, br: 0 });
    g.lineStyle(3, 0x3b4d3f, 0.72);
    g.strokeRoundedRect(62, 570, 130, 190, { tl: 64, tr: 64, bl: 0, br: 0 });

    // ZONE 2 — Sanctuary Hearth Dome & Carved Tree Hollow Alcove (x: 740..1130)
    g.fillStyle(0x0b1417, 0.9);
    g.fillRoundedRect(745, 425, 415, 335, { tl: 195, tr: 195, bl: 0, br: 0 });
    g.lineStyle(4, 0x3b2c20, 0.72);
    g.strokeRoundedRect(745, 425, 415, 335, { tl: 195, tr: 195, bl: 0, br: 0 });
    // Sacred inlaid amber bark ring behind the hearth altar
    g.lineStyle(2, 0xf59e0b, 0.34);
    g.strokeCircle(920, 685, 62);
    g.strokeCircle(920, 685, 42);

    // ZONE 3 — Upper Root Canopy Vault & Hanging Moss Curtains (y: 160..540)
    for (const canopyX of [740, 1080, 1390, 2160]) {
      g.fillStyle(0x132622, 0.78);
      g.fillEllipse(canopyX, 220, 260, 130);
      g.lineStyle(2, 0x2dd4bf, 0.28);
      for (let vx = canopyX - 95; vx <= canopyX + 95; vx += 38) {
        g.lineBetween(vx, 220, vx + 4, 295 + (vx % 35));
      }
    }
    // Curved upper canopy root supports joining canopy bridges
    g.lineStyle(10, 0x281e17, 0.85);
    g.lineBetween(910, 550, 1045, 492);
    g.lineBetween(1180, 492, 1325, 448);
    g.lineBetween(1485, 448, 1630, 520);

    // ZONE 4 — Old Dormitory Ruined Alcoves & Crawl Cache (x: 185..615, y: 400..540)
    g.fillStyle(0x0b1518, 0.9);
    g.fillRoundedRect(190, 412, 315, 128, { tl: 36, tr: 36, bl: 0, br: 0 });
    // Weathered woven sleep nests / hanging cloth ribbons
    g.fillStyle(0x3a281d, 0.9);
    g.fillEllipse(245, 534, 62, 14);
    g.fillEllipse(455, 534, 58, 12);
    g.lineStyle(2, 0x78553a, 0.65);
    g.lineBetween(215, 430, 225, 488);
    g.lineBetween(475, 432, 466, 494);
    // Warm subtle crawl-duct glow under the Dormitory lintel (330..416, y 504..540)
    g.fillStyle(0xfbbf24, 0.09);
    g.fillRect(326, 504, 94, 36);
    g.lineStyle(1.5, 0xfbbf24, 0.42);
    g.lineBetween(332, 505, 414, 505);

    // ZONE 5 — Root Workshop Wall Timber & Hanging Vials Backdrop (x: 1150..1620)
    g.fillStyle(0x121c1d, 0.85);
    g.fillRoundedRect(1145, 520, 470, 240, { tl: 44, tr: 44, bl: 0, br: 0 });
    g.lineStyle(2, 0x3e2d20, 0.65);
    g.strokeRoundedRect(1145, 520, 470, 240, { tl: 44, tr: 44, bl: 0, br: 0 });

    // ZONE 6 — Lower Cistern Basin & Safe Traversable Drop Shaft (x: 340..635)
    g.fillStyle(0x050a0d, 0.94);
    g.fillRect(340, 760, 120, Math.max(200, worldHeight - 760));
    // Natural carved stone & gnarled root rings framing drop shaft so it clearly reads safe
    g.fillStyle(0x281e18, 0.95);
    g.fillRoundedRect(322, 748, 22, 26, 6);
    g.fillRoundedRect(456, 748, 22, 26, 6);
    g.lineStyle(2, 0x5eead4, 0.56);
    for (const guideY of [822, 898, 974]) {
      g.lineBetween(346, guideY, 358, guideY + 6);
      g.lineBetween(454, guideY, 442, guideY + 6);
    }
    // Luminous catch sill at bottom of drop shaft (y = 1055)
    g.fillStyle(0x164e63, 0.28);
    g.fillRect(342, 1020, 116, 35);
    g.lineStyle(2, 0x5eead4, 0.72);
    g.lineBetween(344, 1054, 456, 1054);

    // Lower Cistern glowing reflective pool inside x: 476..620
    if (waterZone) {
      const cistern = this.trackObj(this.scene.add.graphics().setDepth(3));
      cistern.fillStyle(0x0e4d57, 0.42);
      cistern.fillRect(waterZone.x, waterZone.y, waterZone.width, waterZone.height);

      this.cisternSurface = this.trackObj(this.scene.add.graphics().setDepth(5));
      this.cisternSurface.lineStyle(2, 0x67e8f9, 0.75);
      this.cisternSurface.lineBetween(
        waterZone.x + 2,
        waterZone.y,
        waterZone.x + waterZone.width - 2,
        waterZone.y
      );
      this.cisternSurface.lineStyle(1, 0xa5f3fc, 0.35);
      this.cisternSurface.lineBetween(
        waterZone.x + 16,
        waterZone.y + 12,
        waterZone.x + waterZone.width - 22,
        waterZone.y + 12
      );
    }

    // ZONE 7 — Forgotten Exit Stone & Root Colonnade (x: 1710..2340)
    g.lineStyle(8, 0x261d17, 0.85);
    g.lineBetween(1760, 760, 1810, 560);
    g.lineBetween(2005, 760, 1955, 620);
    g.lineStyle(2, 0x34d399, 0.38);
    g.strokeRoundedRect(2180, 345, 100, 150, { tl: 44, tr: 44, bl: 0, br: 0 });
  }

  private createRootboundTerrain(blocks: StoneBlockSpec[]): void {
    const g = this.trackObj(this.scene.add.graphics().setDepth(2));

    for (const b of blocks) {
      const isThinPlatform = b.height <= 40;
      const isDeepFloor = b.height >= 160 && b.width >= 200;

      if (isThinPlatform) {
        // Organic curved root bridge / carved ancient stone branch matching top collider edge!
        g.fillStyle(0x281c15, 0.98);
        g.fillRoundedRect(b.left, b.top, b.width, b.height, { tl: 6, tr: 6, bl: 12, br: 12 });
        // Twisting lower root under-knot contours
        g.fillStyle(0x1b130f, 0.95);
        g.fillEllipse(b.left + b.width * 0.28, b.top + b.height, b.width * 0.34, 14);
        g.fillEllipse(b.left + b.width * 0.72, b.top + b.height - 1, b.width * 0.3, 12);
        // Wood grain & root bark lines
        g.lineStyle(1.5, 0x4f3928, 0.78);
        g.strokeRoundedRect(b.left, b.top, b.width, b.height, { tl: 6, tr: 6, bl: 12, br: 12 });
        g.lineStyle(1, 0x6b4e37, 0.45);
        g.lineBetween(b.left + 10, b.top + 8, b.left + b.width - 14, b.top + 11);
      } else {
        // Massive rootbound earth & ancient stone foundation
        g.fillStyle(0x141d1c, 1);
        g.fillRect(b.left, b.top, b.width, b.height);
        g.lineStyle(2, 0x33473e, 0.82);
        g.strokeRect(b.left, b.top, b.width, b.height);

        // Interwoven organic root tendrils threading across large ground faces
        if (isDeepFloor) {
          g.lineStyle(6, 0x261a14, 0.75);
          for (let rx = b.left + 48; rx < b.left + b.width - 60; rx += 165) {
            g.beginPath();
            g.moveTo(rx, b.top + 18);
            g.lineTo(rx + 46, b.top + 68);
            g.lineTo(rx + 92, b.top + 115);
            g.strokePath();
          }
        }
      }

      if (b.mossyTop) {
        // Lush emerald & teal-kissed sanctuary moss fringe along walkable tops
        g.fillStyle(0x1f3d33, 0.88);
        g.fillRoundedRect(b.left + 3, b.top, Math.max(8, b.width - 6), 6, 3);
        g.fillStyle(0x34d399, 0.25);
        g.fillRect(b.left + 8, b.top, Math.max(4, b.width - 16), 2);
      }
    }
  }

  private createBraidedRootVine(vine: {
    x: number;
    y: number;
    width: number;
    height: number;
  }): void {
    const cx = vine.x + vine.width / 2;
    const g = this.trackObj(this.scene.add.graphics().setDepth(3));
    g.lineStyle(5, 0x3d2a1d, 0.96);
    g.lineBetween(cx - 5, vine.y, cx - 3, vine.y + vine.height);
    g.lineStyle(4, 0x563c29, 0.92);
    g.lineBetween(cx + 5, vine.y, cx + 3, vine.y + vine.height);

    // Subtle bioluminescent vine leaves/knots along the climbable root shaft
    g.fillStyle(0x5eead4, 0.55);
    for (let ry = vine.y + 18; ry < vine.y + vine.height - 10; ry += 28) {
      g.fillEllipse(cx - 9, ry, 10, 5);
      g.fillEllipse(cx + 9, ry + 13, 10, 5);
    }
  }

  private createHearthRestingBench(centerX: number, floorY: number): void {
    const g = this.trackObj(this.scene.add.graphics().setDepth(3));
    // Root-cradled sanctuary resting seat & brazier
    g.fillStyle(0x281b14, 1);
    g.fillRoundedRect(centerX - 48, floorY - 22, 16, 22, 4);
    g.fillRoundedRect(centerX + 32, floorY - 22, 16, 22, 4);
    g.fillStyle(0x3e2a1e, 1);
    g.fillRoundedRect(centerX - 60, floorY - 30, 120, 12, 5);
    g.lineStyle(1.5, 0x78583c, 0.78);
    g.strokeRoundedRect(centerX - 60, floorY - 30, 120, 12, 5);
    // Warm woven moss-gold resting cloth
    g.fillStyle(0x92400e, 0.92);
    g.fillRoundedRect(centerX - 42, floorY - 34, 52, 6, 3);
  }

  private createAmberRootLantern(x: number, ceilingY: number): void {
    this.lanternAura = this.trackObj(
      this.scene.add.ellipse(x, ceilingY + 215, 420, 310, 0xf59e0b, 0.14).setDepth(1)
    );

    const rig = this.trackObj(this.scene.add.container(x, ceilingY).setDepth(5));
    this.lanternRig = rig;

    const gfx = this.scene.add.graphics();
    // Braided hanging vine tether
    gfx.lineStyle(3, 0x4b3523, 0.95);
    gfx.lineBetween(0, 0, 0, 96);
    // Heartwood lantern cage & cap
    gfx.fillStyle(0x291c14, 1);
    gfx.fillTriangle(-17, 108, 0, 92, 17, 108);
    gfx.fillRect(-13, 136, 26, 6);
    gfx.lineStyle(2, 0x6b4e37, 0.92);
    gfx.strokeRect(-11, 108, 22, 28);

    const outerGlow = this.scene.add.circle(0, 122, 36, 0xf59e0b, 0.2);
    const coreGlow = this.scene.add.circle(0, 122, 9, 0xfde68a, 0.96);
    this.lanternCoreGlow = coreGlow;
    rig.add([outerGlow, gfx, coreGlow]);
  }

  private createRootWorkshopProps(benchX: number, floorY: number): void {
    const g = this.trackObj(this.scene.add.graphics().setDepth(3));

    // Curved Root Workshop workbench table (x ~ 1150..1235)
    g.fillStyle(0x2b1d15, 1);
    g.fillRect(benchX - 36, floorY - 38, 12, 38);
    g.fillRect(benchX + 24, floorY - 38, 12, 38);
    g.fillStyle(0x452f21, 1);
    g.fillRoundedRect(benchX - 46, floorY - 46, 92, 12, 4);
    g.lineStyle(1.5, 0x7c5a3c, 0.8);
    g.strokeRoundedRect(benchX - 46, floorY - 46, 92, 12, 4);

    // Amber sap vessels & carved tools resting on workbench
    g.fillStyle(0x164e63, 0.9);
    g.fillRoundedRect(benchX - 28, floorY - 62, 14, 16, 4);
    g.fillStyle(0x78350f, 0.9);
    g.fillRoundedRect(benchX + 10, floorY - 66, 16, 20, 5);

    // Root conduit running from Workshop to the East Lever at x=1480
    g.lineStyle(4, 0x6b4528, 0.85);
    g.lineBetween(benchX + 46, floorY - 8, 1480, floorY - 8);
    g.lineStyle(1.5, 0xf59e0b, 0.42);
    g.lineBetween(benchX + 46, floorY - 10, 1480, floorY - 10);

    const jarGlow1 = this.trackObj(
      this.scene.add.circle(benchX - 21, floorY - 56, 4, 0x5eead4, 0.8).setDepth(4)
    );
    const jarGlow2 = this.trackObj(
      this.scene.add.circle(benchX + 18, floorY - 58, 4.5, 0xfbbf24, 0.85).setDepth(4)
    );
    this.vesselGlows.push(
      { dot: jarGlow1, phase: 0.4, speed: 2.1 },
      { dot: jarGlow2, phase: 1.7, speed: 2.8 }
    );
  }

  private createCaretakerNpc(x: number, y: number): void {
    const rig = this.trackObj(this.scene.add.container(x, y).setDepth(7));
    rig.setData("baseY", y);
    this.caretakerRig = rig;

    const gfx = this.scene.add.graphics();
    // Moss-cloaked Rootbound Caretaker silhouette
    gfx.fillStyle(0x162624, 0.98);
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
    gfx.lineStyle(1.8, 0x4b6357, 0.85);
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

  private createWarmSanctuaryMotes(worldWidth: number): void {
    for (let i = 0; i < 24; i += 1) {
      const mx = Phaser.Math.Between(120, worldWidth - 140);
      const my = Phaser.Math.Between(280, 750);
      const isTeal = i % 3 === 0;
      const shape = this.trackObj(
        this.scene.add
          .circle(
            mx,
            my,
            Phaser.Math.FloatBetween(1.4, 2.8),
            isTeal ? 0x5eead4 : 0xfbbf24,
            0.3
          )
          .setDepth(6)
      );
      this.warmMotes.push({
        shape,
        vx: Phaser.Math.FloatBetween(-6, 6),
        vy: Phaser.Math.FloatBetween(-13, -5),
        phase: Phaser.Math.FloatBetween(0, Math.PI * 2),
        baseAlpha: Phaser.Math.FloatBetween(0.2, 0.45),
      });
    }
  }
}
