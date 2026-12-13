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

type WaterfallRibbon = {
  rect: Phaser.GameObjects.Rectangle;
  baseY: number;
  speed: number;
  maxOffset: number;
};

/**
 * Hand-crafted atmospheric visual layer for Location 2: THE ROOTBOUND SANCTUARY.
 * A forgotten refuge woven inside the hollow remains of a colossal underground tree.
 * Combines deep parallax cavern architecture, distant ruins & waterfall, structural
 * curved root supports, moss-draped stone terraces, carved landmarks (Giant Sealed
 * Sanctuary Door, Broken Guardian Statue, Dormant Amber Root-Crystal, Old Dormitory,
 * Root Bridge), and warm amber safe-hearth illumination.
 *
 * Purely visual — contains zero physics colliders and zero embedded text.
 */
export class ShelterArtLayer {
  private readonly ownedObjects: Phaser.GameObjects.GameObject[] = [];
  private readonly ownedTweens: Phaser.Tweens.Tween[] = [];
  private readonly warmMotes: WarmMote[] = [];
  private readonly vesselGlows: AmberVesselGlow[] = [];
  private readonly waterfallRibbons: WaterfallRibbon[] = [];

  private lanternRig: Phaser.GameObjects.Container | null = null;
  private lanternCoreGlow: Phaser.GameObjects.Arc | null = null;
  private lanternAura: Phaser.GameObjects.Ellipse | null = null;
  private rootCrystalHalo: Phaser.GameObjects.Arc | null = null;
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
    this.waterfallRibbons.length = 0;
    this.lanternRig = null;
    this.lanternCoreGlow = null;
    this.lanternAura = null;
    this.rootCrystalHalo = null;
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
    this.createParallaxCavernBackdrop(worldWidth, worldHeight);
    this.createStorytellingLandmarks(worldHeight, waterZone);
    this.createPlatformStructuralSupports();
    this.createNaturalForegroundTerrain(blocks);
    this.createRestrainedFungiClusters();
    if (climbVine) {
      this.createBraidedRootVine(climbVine);
    }
    this.createHearthRestingBench(920, 760);
    this.createAmberRootLantern(945, 455);
    this.createRootWorkshopProps(1195, 760);
    this.createCaretakerNpc(npcPos.x, npcPos.y);
    this.createWarmSanctuaryEmbers(worldWidth);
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
    this.animPhase += dt * 1.8;

    if (this.lanternRig) {
      this.lanternRig.setAngle(Math.sin(this.animPhase * 0.8) * 2.8);
    }
    if (this.lanternCoreGlow) {
      this.lanternCoreGlow.setScale(0.88 + 0.12 * Math.sin(this.animPhase * 3.4));
    }
    if (this.lanternAura) {
      this.lanternAura.alpha = 0.13 + 0.03 * Math.sin(this.animPhase * 2.2);
    }
    if (this.rootCrystalHalo) {
      this.rootCrystalHalo.alpha = 0.16 + 0.06 * Math.sin(this.animPhase * 1.9);
      this.rootCrystalHalo.setScale(0.95 + 0.07 * Math.sin(this.animPhase * 1.9));
    }
    if (this.caretakerRig) {
      this.caretakerRig.y =
        this.caretakerRig.getData("baseY") + Math.sin(this.animPhase * 0.85) * 1.1;
    }
    if (this.cisternSurface) {
      this.cisternSurface.y = Math.sin(this.animPhase * 1.6) * 1.0;
    }

    for (const wf of this.waterfallRibbons) {
      wf.rect.y += wf.speed * dt;
      if (wf.rect.y > wf.baseY + wf.maxOffset) {
        wf.rect.y = wf.baseY;
      }
    }

    for (const v of this.vesselGlows) {
      v.phase += dt * v.speed;
      v.dot.alpha = 0.42 + 0.48 * (0.5 + 0.5 * Math.sin(v.phase));
    }

    for (const m of this.warmMotes) {
      m.phase += dt * 1.4;
      m.shape.x += m.vx * dt;
      m.shape.y += m.vy * dt;
      m.shape.alpha = m.baseAlpha * (0.5 + 0.5 * Math.sin(m.phase));
      if (m.shape.y < 240) {
        m.shape.y = 758;
      }
    }
  }

  /**
   * Multi-layered parallax cavern background: deep blue-black, desaturated purple haze,
   * dusty blue ridges, far ruined stone spires, giant roots fading into darkness,
   * and a distant underground waterfall misting into the abyss.
   */
  private createParallaxCavernBackdrop(
    worldWidth: number,
    worldHeight: number
  ): void {
    const sky = this.trackObj(this.scene.add.graphics().setDepth(-24));
    sky.fillGradientStyle(0x0b0f1d, 0x0b0f1d, 0x13242b, 0x0f1b24, 1);
    sky.fillRect(0, 0, worldWidth, worldHeight);

    // Layer 1 (0.18 scroll): Desaturated purple mountain-cavern recesses & ancient sunken temple silhouette
    const farVoid = this.trackObj(
      this.scene.add.graphics().setDepth(-20).setScrollFactor(0.18, 0.55)
    );
    farVoid.fillStyle(0x16192c, 0.72);
    for (let x = -40; x < worldWidth; x += 290) {
      const peakY = 175 + ((x * 37) % 130);
      farVoid.fillTriangle(
        x - 130,
        worldHeight,
        x + 150,
        worldHeight,
        x + 20,
        peakY
      );
    }
    // Mysterious distant old structure barely visible in deep shadow
    farVoid.fillStyle(0x131a29, 0.85);
    farVoid.fillRect(920, 210, 220, 340);
    farVoid.fillTriangle(900, 210, 1160, 210, 1030, 128);
    farVoid.fillStyle(0x0b0f1d, 0.78);
    farVoid.fillRoundedRect(972, 278, 116, 190, { tl: 58, tr: 58, bl: 0, br: 0 });
    farVoid.lineStyle(1.5, 0x3b4863, 0.35);
    farVoid.strokeRoundedRect(972, 278, 116, 190, { tl: 58, tr: 58, bl: 0, br: 0 });

    // Distant shimmering underground waterfall & mist plume (parallax 0.24)
    const wfX = 1480;
    const wfGfx = this.trackObj(
      this.scene.add.graphics().setDepth(-18).setScrollFactor(0.24, 0.65)
    );
    wfGfx.fillStyle(0x1e3845, 0.32);
    wfGfx.fillRect(wfX - 28, 150, 56, 560);
    wfGfx.fillStyle(0x64748b, 0.16);
    wfGfx.fillEllipse(wfX, 710, 145, 42);
    for (let i = 0; i < 6; i += 1) {
      const r = this.trackObj(
        this.scene.add
          .rectangle(
            wfX - 18 + i * 7,
            175 + (i % 3) * 42,
            2.5,
            84,
            0x7dd3fc,
            0.16 + (i % 2) * 0.08
          )
          .setDepth(-17)
          .setScrollFactor(0.24, 0.65)
      );
      this.waterfallRibbons.push({
        rect: r,
        baseY: 175,
        speed: 135 + i * 18,
        maxOffset: 440,
      });
    }

    // Layer 2 (0.36 scroll): Giant ancient tree roots disappearing into cavern depth & broken stone pillars
    const farRoots = this.trackObj(
      this.scene.add.graphics().setDepth(-15).setScrollFactor(0.36, 0.75)
    );
    for (let rx = 120; rx < worldWidth; rx += 340) {
      farRoots.fillStyle(0x121d24, 0.85);
      farRoots.fillPoints(
        [
          new Phaser.Geom.Point(rx - 52, 0),
          new Phaser.Geom.Point(rx + 46, 0),
          new Phaser.Geom.Point(rx + 84, 480),
          new Phaser.Geom.Point(rx + 36, worldHeight),
          new Phaser.Geom.Point(rx - 68, worldHeight),
          new Phaser.Geom.Point(rx - 32, 420),
        ],
        true
      );
      farRoots.fillStyle(0x1b2b33, 0.45);
      farRoots.fillEllipse(rx + 8, 520, 42, 420);
    }

    // Broken fluted stone pillars & forgotten sanctuary arches swallowed by dusty-teal roots (scroll 0.52)
    const midRuins = this.trackObj(
      this.scene.add.graphics().setDepth(-11).setScrollFactor(0.52, 0.85)
    );
    for (const ax of [340, 860, 1460, 2020]) {
      // Stone vault arch
      midRuins.fillStyle(0x16242b, 0.82);
      midRuins.fillRoundedRect(ax - 110, 240, 220, 520, { tl: 105, tr: 105, bl: 0, br: 0 });
      midRuins.fillStyle(0x0c161e, 0.86);
      midRuins.fillRoundedRect(ax - 76, 285, 152, 475, { tl: 76, tr: 76, bl: 0, br: 0 });
      // Moss blanket along arch crown
      midRuins.fillStyle(0x274036, 0.55);
      midRuins.fillEllipse(ax, 244, 150, 22);
      // Coiling roots gripping the broken arch
      midRuins.lineStyle(9, 0x261c17, 0.82);
      midRuins.beginPath();
      midRuins.moveTo(ax - 118, 220);
      midRuins.lineTo(ax - 88, 390);
      midRuins.lineTo(ax - 102, 620);
      midRuins.moveTo(ax + 115, 250);
      midRuins.lineTo(ax + 82, 430);
      midRuins.strokePath();
    }

    // Layer 3 (0.72 scroll): Deep cavern canopy roof, hanging root curtains, dappled sanctuary light beams
    const nearCanopy = this.trackObj(
      this.scene.add.graphics().setDepth(-8).setScrollFactor(0.72, 0.92)
    );
    nearCanopy.fillStyle(0x101c1f, 0.88);
    for (let cx = 0; cx < worldWidth + 200; cx += 260) {
      nearCanopy.fillEllipse(cx + 80, 72, 340, 195);
      // Hanging vine/root curtains
      nearCanopy.lineStyle(3, 0x2a241f, 0.65);
      for (let vx = cx - 40; vx <= cx + 160; vx += 48) {
        const dropLen = 90 + ((vx * 19) % 140);
        nearCanopy.lineBetween(vx, 80, vx + (vx % 2 === 0 ? 6 : -6), 80 + dropLen);
      }
    }

    // Dappled warm amber rays around Hearth/Workshop & cool dusty blue wisps near Cistern/Canopy
    const beams = this.trackObj(this.scene.add.graphics().setDepth(-6));
    for (const beam of [
      { x: 540, color: 0x67e8f9, alpha: 0.035 },
      { x: 960, color: 0xf59e0b, alpha: 0.055 },
      { x: 1220, color: 0xfbbf24, alpha: 0.045 },
      { x: 2140, color: 0x5eead4, alpha: 0.035 },
    ]) {
      beams.fillStyle(beam.color, beam.alpha);
      beams.fillPoints(
        [
          new Phaser.Geom.Point(beam.x - 34, 40),
          new Phaser.Geom.Point(beam.x + 38, 40),
          new Phaser.Geom.Point(beam.x + 160, 760),
          new Phaser.Geom.Point(beam.x - 75, 760),
        ],
        true
      );
    }
  }

  /**
   * Landmarks anchored cleanly inside the Sanctuary world geometry (zero physics collision).
   */
  private createStorytellingLandmarks(
    worldHeight: number,
    waterZone?: { x: number; y: number; width: number; height: number }
  ): void {
    const g = this.trackObj(this.scene.add.graphics().setDepth(-4));

    // LANDMARK 1 — Giant Sealed Sanctuary Doorway tucked into the West Trunk Alcove (x: 195..325, y: 570..760)
    g.fillStyle(0x1e2932, 0.96);
    g.fillRoundedRect(195, 574, 126, 186, { tl: 63, tr: 63, bl: 0, br: 0 });
    g.fillStyle(0x141d24, 0.98);
    g.fillRoundedRect(211, 590, 94, 170, { tl: 47, tr: 47, bl: 0, br: 0 });
    // Carved interlocking circular Sanctuary seal & subtle dormant amber glyph lines
    g.lineStyle(2, 0x3b4a54, 0.72);
    g.strokeCircle(258, 668, 30);
    g.strokeCircle(258, 668, 17);
    g.lineBetween(258, 594, 258, 756);
    g.lineStyle(1.5, 0xd97706, 0.35);
    g.strokeCircle(258, 668, 9);
    // Ancient roots binding the sealed door edges
    g.lineStyle(7, 0x2c2019, 0.92);
    g.beginPath();
    g.moveTo(188, 610);
    g.lineTo(222, 650);
    g.lineTo(205, 760);
    g.moveTo(324, 600);
    g.lineTo(294, 680);
    g.lineTo(318, 760);
    g.strokePath();

    // LANDMARK 2 — Sanctuary Hearth Dome & Carved Faded Wall Carvings (x: 745..1160)
    g.fillStyle(0x10191f, 0.9);
    g.fillRoundedRect(745, 425, 415, 335, { tl: 195, tr: 195, bl: 0, br: 0 });
    g.lineStyle(3, 0x3b2c20, 0.65);
    g.strokeRoundedRect(745, 425, 415, 335, { tl: 195, tr: 195, bl: 0, br: 0 });
    // Subtle carved root-echo rune frieze
    g.lineStyle(1.6, 0xd97706, 0.25);
    g.strokeCircle(920, 680, 56);
    g.strokeCircle(920, 680, 36);

    // LANDMARK 3 — Broken Ancient Guardian Statue beside Hearth approach (x: 785, y: 760)
    g.fillStyle(0x28353d, 0.98);
    g.fillRoundedRect(755, 738, 60, 22, 3); // weathered stone pedestal
    g.fillPoints(
      [
        new Phaser.Geom.Point(764, 738),
        new Phaser.Geom.Point(768, 688),
        new Phaser.Geom.Point(782, 676),
        new Phaser.Geom.Point(796, 686),
        new Phaser.Geom.Point(804, 738),
      ],
      true
    );
    // Cracked stone halo fragment & creeping moss on broken statue shoulder
    g.lineStyle(2, 0x475569, 0.58);
    g.strokeCircle(784, 682, 16);
    g.fillStyle(0x2d4d3e, 0.85);
    g.fillEllipse(772, 692, 18, 9);
    g.fillEllipse(798, 738, 22, 8);

    // LANDMARK 4 — Dormant Amber Crystal Embedded in Colossal Tree Root (x: 1126, y: 702)
    this.rootCrystalHalo = this.trackObj(
      this.scene.add.circle(1126, 696, 56, 0xf59e0b, 0.18).setDepth(-2)
    );
    // Arching root cradling the amber crystal
    g.lineStyle(14, 0x2c1e16, 0.96);
    g.beginPath();
    g.moveTo(1090, 760);
    g.lineTo(1112, 704);
    g.lineTo(1148, 672);
    g.lineTo(1168, 760);
    g.strokePath();
    const crystalGfx = this.trackObj(this.scene.add.graphics().setDepth(-3));
    crystalGfx.fillStyle(0xb45309, 0.9);
    crystalGfx.fillPoints(
      [
        new Phaser.Geom.Point(1126, 668),
        new Phaser.Geom.Point(1139, 694),
        new Phaser.Geom.Point(1131, 718),
        new Phaser.Geom.Point(1114, 708),
        new Phaser.Geom.Point(1115, 684),
      ],
      true
    );
    crystalGfx.fillStyle(0xfbbf24, 0.85);
    crystalGfx.fillTriangle(1126, 671, 1134, 694, 1122, 708);

    // LANDMARK 5 — Old Dormitory Abandoned Sleeping Alcoves & Hollow Tree-Trunk Crawl Tunnel (x: 190..505, y: 412..540)
    g.fillStyle(0x101a1e, 0.88);
    g.fillRoundedRect(190, 412, 310, 128, { tl: 40, tr: 40, bl: 0, br: 0 });
    // Abandoned woven bedrolls & moss cushions
    g.fillStyle(0x473021, 0.92);
    g.fillEllipse(244, 534, 66, 14);
    g.fillEllipse(456, 534, 62, 13);
    g.fillStyle(0x284237, 0.75);
    g.fillEllipse(230, 531, 26, 8);
    // Warm guiding lantern glow through the hollow fallen log crawlspace (330..416, y: 504..540)
    g.fillStyle(0xd97706, 0.11);
    g.fillRect(326, 504, 94, 36);

    // LANDMARK 6 — Lower Cistern Basin & Natural Drop-Shaft Well (x: 340..635)
    g.fillStyle(0x091015, 0.94);
    g.fillRect(340, 760, 120, Math.max(200, worldHeight - 760));
    // Weathered stone chute rimstones & mossy guide notches (no harsh neon borders)
    g.fillStyle(0x27363c, 0.95);
    g.fillRoundedRect(320, 750, 24, 24, 5);
    g.fillRoundedRect(456, 750, 24, 24, 5);
    g.fillStyle(0x2b4a3e, 0.85);
    g.fillEllipse(332, 751, 22, 7);
    g.fillEllipse(468, 751, 22, 7);
    // Soft pale-cyan mineral catch mist at y = 1055
    g.fillStyle(0x164e63, 0.24);
    g.fillRect(342, 1018, 116, 37);
    g.lineStyle(2, 0x5eead4, 0.45);
    g.lineBetween(346, 1054, 454, 1054);

    if (waterZone) {
      const cistern = this.trackObj(this.scene.add.graphics().setDepth(3));
      cistern.fillStyle(0x0f4752, 0.46);
      cistern.fillRect(waterZone.x, waterZone.y, waterZone.width, waterZone.height);
      // Submerged mossy stones & mineral glow
      cistern.fillStyle(0x182b32, 0.8);
      cistern.fillEllipse(waterZone.x + 36, waterZone.y + waterZone.height - 6, 48, 14);
      cistern.fillEllipse(waterZone.x + 106, waterZone.y + waterZone.height - 4, 38, 12);

      this.cisternSurface = this.trackObj(this.scene.add.graphics().setDepth(5));
      this.cisternSurface.lineStyle(2, 0x67e8f9, 0.62);
      this.cisternSurface.lineBetween(
        waterZone.x + 2,
        waterZone.y,
        waterZone.x + waterZone.width - 2,
        waterZone.y
      );
      this.cisternSurface.lineStyle(1, 0xa5f3fc, 0.28);
      this.cisternSurface.lineBetween(
        waterZone.x + 18,
        waterZone.y + 11,
        waterZone.x + waterZone.width - 24,
        waterZone.y + 11
      );
    }

    // LANDMARK 7 — Forgotten Exit Archway & Overgrowth Loop Archway (East Wing, x: 2050..2340)
    g.fillStyle(0x1b282b, 0.92);
    g.fillRoundedRect(2090, 608, 108, 152, { tl: 54, tr: 54, bl: 0, br: 0 });
    g.fillStyle(0x0a1316, 0.95);
    g.fillRoundedRect(2106, 622, 76, 138, { tl: 38, tr: 38, bl: 0, br: 0 });
    g.lineStyle(1.8, 0x3b5954, 0.48);
    g.strokeRoundedRect(2180, 345, 100, 150, { tl: 44, tr: 44, bl: 0, br: 0 });
  }

  /**
   * Ensures every elevated platform in The Rootbound Sanctuary has an unmistakable
   * physical support (thick root trunks, stone corbels, or ceiling-bound root arches)
   * so nothing ever looks like a floating rectangular brick.
   */
  private createPlatformStructuralSupports(): void {
    const sup = this.trackObj(this.scene.add.graphics().setDepth(1));

    // Support for Stepping Root (130..245, y: 650) -> stout curving root sweeping from west trunk (x:52) to ground (y:760)
    sup.lineStyle(18, 0x261a14, 0.96);
    sup.beginPath();
    sup.moveTo(50, 610);
    sup.lineTo(132, 662);
    sup.lineTo(240, 662);
    sup.lineTo(295, 762);
    sup.strokePath();

    // Load-bearing ancient root pillars & stone corbels anchoring Old Dormitory loft (185..625, y: 540)
    for (const pillarX of [196, 606]) {
      sup.fillStyle(0x211916, 0.96);
      sup.fillRect(pillarX - 14, 566, 28, 194);
      sup.lineStyle(4, 0x36271e, 0.8);
      sup.lineBetween(pillarX - 8, 566, pillarX - 12, 760);
      sup.lineBetween(pillarX + 8, 566, pillarX + 12, 760);
    }

    // Root arch column supporting Upper Canopy landing (697..922, y: 540)
    sup.fillStyle(0x231a15, 0.95);
    sup.fillRect(706, 568, 26, 192);
    sup.fillTriangle(728, 568, 795, 568, 728, 635);

    // Sweeping canopy root trunks bracing high curved bridges (1015, y:482 & 1295, y:438) down to tree pillars & ceiling
    sup.lineStyle(14, 0x281c15, 0.96);
    sup.beginPath();
    sup.moveTo(912, 554);
    sup.lineTo(1030, 496);
    sup.moveTo(1190, 496);
    sup.lineTo(1312, 452);
    sup.lineTo(1505, 452);
    sup.lineTo(1642, 535);
    sup.strokePath();
    // Overhead canopy hanger roots anchoring high bridges directly into upper tree vault (y=120..440)
    sup.lineStyle(8, 0x221813, 0.9);
    sup.lineBetween(1085, 110, 1085, 484);
    sup.lineBetween(1410, 95, 1410, 440);

    // East Balcony stone corbels & root buttresses (1920, y: 620 & 2040, y: 495)
    sup.lineStyle(16, 0x261a14, 0.96);
    sup.beginPath();
    sup.moveTo(1926, 760);
    sup.lineTo(1940, 642);
    sup.lineTo(2052, 518);
    sup.lineTo(2348, 518);
    sup.strokePath();
    sup.fillStyle(0x233037, 0.92);
    sup.fillTriangle(2042, 526, 2118, 526, 2042, 588);
    sup.fillTriangle(2348, 526, 2270, 526, 2348, 588);
  }

  /**
   * Renders solid walkable terrain and cavern walls WITHOUT glowing rectangular box outlines.
   * Aligns strictly to the top surface and side bounds of each physics collider.
   */
  private createNaturalForegroundTerrain(blocks: StoneBlockSpec[]): void {
    const g = this.trackObj(this.scene.add.graphics().setDepth(2));

    for (const b of blocks) {
      const isCrawlLog = b.left === 330 && b.top === 420 && b.height === 84;
      const isThinLedge = b.height <= 40;
      const isDeepFloor = b.height >= 160 && b.width >= 200;

      if (isCrawlLog) {
        // Hollow fallen Sanctuary log lintel above the 36px crawl passage (330..416, y: 420..504)
        g.fillStyle(0x2d1f17, 1);
        g.fillRoundedRect(b.left - 4, b.top, b.width + 8, b.height, { tl: 18, tr: 18, bl: 4, br: 4 });
        g.lineStyle(2, 0x4c3527, 0.85);
        g.lineBetween(b.left + 8, b.top + 18, b.left + b.width - 10, b.top + 22);
        g.lineBetween(b.left + 12, b.top + 46, b.left + b.width - 8, b.top + 48);
        g.fillStyle(0x29483b, 0.9);
        g.fillEllipse(b.left + b.width * 0.5, b.top + 4, b.width * 0.82, 10);
        continue;
      }

      if (isThinLedge) {
        // Curved ancient tree-root & weathered stone terrace (no bright neon strokes!)
        g.fillStyle(0x2e2119, 1);
        g.fillRoundedRect(b.left, b.top, b.width, b.height, { tl: 5, tr: 5, bl: 12, br: 12 });
        // Hanging organic root belly lobes underneath
        g.fillStyle(0x1c1410, 0.96);
        g.fillEllipse(b.left + b.width * 0.25, b.top + b.height, b.width * 0.32, 14);
        g.fillEllipse(b.left + b.width * 0.74, b.top + b.height - 1, b.width * 0.28, 12);
        // Subtle weathered bark striations & dark underside shadow
        g.lineStyle(1.5, 0x4b3628, 0.72);
        g.lineBetween(b.left + 8, b.top + 7, b.left + b.width - 12, b.top + 9);
        g.lineStyle(1.2, 0x110c09, 0.9);
        g.lineBetween(b.left + 4, b.top + b.height - 2, b.left + b.width - 4, b.top + b.height - 2);
      } else {
        // Deep cavern limestone earth & weathered tree-root strata
        g.fillStyle(0x161f21, 1);
        g.fillRect(b.left, b.top, b.width, b.height);
        // Dark weathered top stone trim (subtle slate, never neon!)
        g.fillStyle(0x233136, 0.95);
        g.fillRect(b.left, b.top, b.width, Math.min(18, b.height));
        g.lineStyle(1.5, 0x0b1012, 0.9);
        g.lineBetween(b.left, b.top + Math.min(18, b.height), b.left + b.width, b.top + Math.min(18, b.height));

        // Vertical stone cracks & interwoven subterranean roots on wide ground beds
        if (isDeepFloor) {
          g.lineStyle(5, 0x261b15, 0.82);
          for (let rx = b.left + 52; rx < b.left + b.width - 70; rx += 160) {
            g.beginPath();
            g.moveTo(rx, b.top + 16);
            g.lineTo(rx + 42, b.top + 66);
            g.lineTo(rx + 96, b.top + 120);
            g.strokePath();
          }
          g.lineStyle(1.5, 0x0b1114, 0.75);
          for (let cx = b.left + 95; cx < b.left + b.width - 40; cx += 110) {
            g.lineBetween(cx, b.top + 2, cx - 6, b.top + 48);
          }
        }
      }

      if (b.mossyTop) {
        // Lush natural moss cushions hugging walkable stone/root top cleanly
        g.fillStyle(0x254437, 0.92);
        g.fillRoundedRect(b.left + 2, b.top, Math.max(8, b.width - 4), 5, 2);
        for (let mx = b.left + 16; mx < b.left + b.width - 18; mx += 44) {
          g.fillEllipse(mx, b.top + 3, 18, 6);
        }
      }
    }
  }

  private createRestrainedFungiClusters(): void {
    const g = this.trackObj(this.scene.add.graphics().setDepth(3));
    const spots = [
      { x: 162, y: 650, glow: 0x5eead4 },
      { x: 315, y: 760, glow: 0xd97706 },
      { x: 695, y: 760, glow: 0x5eead4 },
      { x: 845, y: 760, glow: 0xfbbf24 },
      { x: 1110, y: 482, glow: 0x5eead4 },
      { x: 1410, y: 438, glow: 0x5eead4 },
      { x: 1895, y: 760, glow: 0x34d399 },
      { x: 2265, y: 495, glow: 0x5eead4 },
    ];
    for (const s of spots) {
      g.fillStyle(s.glow, 0.14);
      g.fillCircle(s.x, s.y - 8, 18);
      g.fillStyle(0x64748b, 0.72);
      g.fillRect(s.x - 2, s.y - 10, 3, 10);
      g.fillRect(s.x + 6, s.y - 7, 2.5, 7);
      g.fillStyle(s.glow, 0.78);
      g.fillEllipse(s.x - 0.5, s.y - 11, 14, 7);
      g.fillEllipse(s.x + 7, s.y - 7.5, 9, 5);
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

    // Subtle moss leaves & amber sap buds along the climbable root route
    g.fillStyle(0x34d399, 0.62);
    for (let ry = vine.y + 18; ry < vine.y + vine.height - 10; ry += 28) {
      g.fillEllipse(cx - 9, ry, 10, 5);
      g.fillEllipse(cx + 9, ry + 13, 10, 5);
    }
  }

  private createHearthRestingBench(centerX: number, floorY: number): void {
    const g = this.trackObj(this.scene.add.graphics().setDepth(3));
    // Weathered stone legs & root-woven hearth bench
    g.fillStyle(0x2c1e16, 1);
    g.fillRoundedRect(centerX - 48, floorY - 22, 16, 22, 4);
    g.fillRoundedRect(centerX + 32, floorY - 22, 16, 22, 4);
    g.fillStyle(0x432e21, 1);
    g.fillRoundedRect(centerX - 60, floorY - 30, 120, 12, 5);
    // Resting woven amber-moss tapestry cushion
    g.fillStyle(0x92400e, 0.92);
    g.fillRoundedRect(centerX - 42, floorY - 34, 52, 6, 3);
  }

  private createAmberRootLantern(x: number, ceilingY: number): void {
    this.lanternAura = this.trackObj(
      this.scene.add.ellipse(x, ceilingY + 215, 440, 320, 0xf59e0b, 0.14).setDepth(1)
    );

    const rig = this.trackObj(this.scene.add.container(x, ceilingY).setDepth(5));
    this.lanternRig = rig;

    const gfx = this.scene.add.graphics();
    gfx.lineStyle(3, 0x4b3523, 0.95);
    gfx.lineBetween(0, 0, 0, 96);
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

    // Curved Root Workshop workbench table (x ~ 1150..1240)
    g.fillStyle(0x2b1d15, 1);
    g.fillRect(benchX - 36, floorY - 38, 12, 38);
    g.fillRect(benchX + 24, floorY - 38, 12, 38);
    g.fillStyle(0x452f21, 1);
    g.fillRoundedRect(benchX - 46, floorY - 46, 92, 12, 4);

    // Amber sap vessels & tools resting on workbench
    g.fillStyle(0x164e63, 0.85);
    g.fillRoundedRect(benchX - 28, floorY - 62, 14, 16, 4);
    g.fillStyle(0x78350f, 0.9);
    g.fillRoundedRect(benchX + 10, floorY - 66, 16, 20, 5);

    // Root conduit running cleanly to the East Lever at x=1480
    g.lineStyle(4, 0x6b4528, 0.85);
    g.lineBetween(benchX + 46, floorY - 8, 1480, floorY - 8);
    g.lineStyle(1.5, 0xd97706, 0.35);
    g.lineBetween(benchX + 46, floorY - 10, 1480, floorY - 10);

    const jarGlow1 = this.trackObj(
      this.scene.add.circle(benchX - 21, floorY - 56, 4, 0x5eead4, 0.72).setDepth(4)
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
    gfx.fillStyle(0x192826, 0.98);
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
    gfx.lineStyle(1.8, 0x4b6357, 0.75);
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

  private createWarmSanctuaryEmbers(worldWidth: number): void {
    for (let i = 0; i < 20; i += 1) {
      const mx = Phaser.Math.Between(140, worldWidth - 160);
      const my = Phaser.Math.Between(260, 750);
      const isAmber = i % 3 !== 0;
      const shape = this.trackObj(
        this.scene.add
          .circle(
            mx,
            my,
            Phaser.Math.FloatBetween(1.4, 2.5),
            isAmber ? 0xfbbf24 : 0x5eead4,
            0.28
          )
          .setDepth(6)
      );
      this.warmMotes.push({
        shape,
        vx: Phaser.Math.FloatBetween(-5, 5),
        vy: Phaser.Math.FloatBetween(-12, -4),
        phase: Phaser.Math.FloatBetween(0, Math.PI * 2),
        baseAlpha: Phaser.Math.FloatBetween(0.18, 0.4),
      });
    }
  }
}
