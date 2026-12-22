import Phaser from "phaser";
import type { RoomBlueprint } from "./LevelTypes";
import type { WorldSnapshot } from "../network/GameplaySync";
import {
  SHATTERED_CANOPY_ASSET_KEYS,
  registerShatteredCanopyAtlasFrames,
} from "./ShatteredCanopyAssetManifest";

type FallingPetal = {
  petal: Phaser.GameObjects.Ellipse;
  baseX: number;
  startY: number;
  endY: number;
  fallSpeed: number;
  driftAmp: number;
  driftFreq: number;
  rotSpeed: number;
  baseAlpha: number;
  phase: number;
};

type WaterfallSplashAnim = {
  splash: Phaser.GameObjects.Image;
  ripple: Phaser.GameObjects.Image;
  x: number;
  phase: number;
};

type RisingBubble = {
  dot: Phaser.GameObjects.Arc;
  baseX: number;
  topY: number;
  bottomY: number;
  speed: number;
  phase: number;
};

/**
 * Reference-Driven Reconstruction of 05 • THE SHATTERED CANOPY (room_06)
 * Built directly from the 3 supplied 1024x576 sprite sheets:
 * - sc_sheet_platforms.png (floating platforms, circular boss arena, stairs, ledges, vines)
 * - sc_sheet_architecture.png (Eclipse Arch, Gothic arches, portals, banners, crimson canopy, crystals, props)
 * - sc_sheet_water.png (water surfaces, waterfalls, splashes, mist, seabed, submerged rocks & aquatic flora)
 */
export class ShatteredCanopyArtLayer {
  private readonly owned: Phaser.GameObjects.GameObject[] = [];
  private readonly staticGraphicsToBake: Phaser.GameObjects.Graphics[] = [];

  private eclipseAura: Phaser.GameObjects.Arc | null = null;
  private eclipseRingAura: Phaser.GameObjects.Arc | null = null;
  private arenaRunesGlow: Phaser.GameObjects.Ellipse | null = null;
  private waterfallAnims: WaterfallSplashAnim[] = [];
  private waterTile: Phaser.GameObjects.TileSprite | null = null;
  private petals: FallingPetal[] = [];
  private bubbles: RisingBubble[] = [];
  private lightRays: Phaser.GameObjects.Rectangle[] = [];
  private canopyBoughs: Phaser.GameObjects.Image[] = [];
  private phase = 0;

  constructor(private readonly scene: Phaser.Scene) {}

  private track<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.owned.push(obj);
    return obj;
  }

  build(blueprint: RoomBlueprint): void {
    registerShatteredCanopyAtlasFrames(this.scene);

    const { worldWidth, worldHeight } = blueprint;
    this.buildDistantForestBackground(worldWidth, worldHeight);
    this.buildMidgroundSanctuary();
    this.buildGameplayArchitecture(blueprint, worldWidth, worldHeight);
    this.buildWaterAndUnderwater(worldWidth, worldHeight);
    this.buildAtmosphericEffects(worldWidth, worldHeight);

    this.bakeStaticGraphicsToRenderTextures(worldWidth, worldHeight);
    (window as unknown as { __SC_SCENE__?: Phaser.Scene }).__SC_SCENE__ = this.scene;
  }

  private buildDistantForestBackground(worldWidth: number, worldHeight: number): void {
    // Deep forest-to-abyss gradient backing (no black voids)
    const skyGfx = this.scene.add.graphics().setDepth(-20);
    this.staticGraphicsToBake.push(skyGfx);
    skyGfx.fillGradientStyle(0x160a28, 0x160a28, 0x072638, 0x072638, 1, 1, 1, 1);
    skyGfx.fillRect(-300, 0, worldWidth + 600, worldHeight + 400);

    // Pure distant crimson forest & Gothic ruins horizon (seamless mirror-alternating tiles with 0px gap/seam)
    if (this.scene.textures.exists(SHATTERED_CANOPY_ASSET_KEYS.BG_FAR)) {
      const segW = 1920;
      const segH = 1040;
      for (let i = 0; i < 4; i++) {
        this.track(
          this.scene.add
            .image(-120 + i * segW, 0, SHATTERED_CANOPY_ASSET_KEYS.BG_FAR)
            .setOrigin(0, 0)
            .setDisplaySize(segW, segH)
            .setFlipX(i % 2 === 1)
            .setAlpha(0.92)
            .setDepth(-16)
        );
      }
    }

    // Soft atmospheric purple mist bridging forest floor (y=760..1220) cleanly to waterline
    const mistGfx = this.scene.add.graphics().setDepth(-14);
    this.staticGraphicsToBake.push(mistGfx);
    mistGfx.fillGradientStyle(0x1e1036, 0x1e1036, 0x0b2a3c, 0x0b2a3c, 0.0, 0.0, 0.92, 0.92);
    mistGfx.fillRect(-200, 740, worldWidth + 400, 560);
    // Cover BG_FAR bottom edge (y=1040) seamlessly with a soft plum-indigo mist band
    const seamMist = this.scene.add.graphics().setDepth(-15);
    this.staticGraphicsToBake.push(seamMist);
    seamMist.fillGradientStyle(0x190d2e, 0x190d2e, 0x190d2e, 0x190d2e, 0.0, 0.0, 0.94, 0.94);
    seamMist.fillRect(-200, 860, worldWidth + 400, 210);
    seamMist.fillGradientStyle(0x190d2e, 0x190d2e, 0x082233, 0x082233, 0.94, 0.94, 0.94, 0.94);
    seamMist.fillRect(-200, 1070, worldWidth + 400, 220);

    // Volumetric lavender & rose forest light rays
    const rayConfigs = [
      { x: 960, w: 120, angle: 16, color: 0xc084fc, alpha: 0.06 },
      { x: 2450, w: 150, angle: 13, color: 0xf472b6, alpha: 0.07 },
      { x: 3300, w: 220, angle: 4, color: 0xfda4af, alpha: 0.09 },
      { x: 4120, w: 150, angle: -13, color: 0xc084fc, alpha: 0.07 },
      { x: 5620, w: 130, angle: -15, color: 0xfbbf24, alpha: 0.06 },
    ];
    for (const rc of rayConfigs) {
      this.lightRays.push(
        this.track(
          this.scene.add
            .rectangle(rc.x, 420, rc.w, 960, rc.color, rc.alpha)
            .setAngle(rc.angle)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setDepth(-13)
        )
      );
    }
  }

  private buildMidgroundSanctuary(): void {
    const centerKey = SHATTERED_CANOPY_ASSET_KEYS.CENTERPIECE;
    const archKey = SHATTERED_CANOPY_ASSET_KEYS.SHEET_ARCHITECTURE;

    if (this.scene.textures.exists(centerKey)) {
      this.track(
        this.scene.add
          .image(3300, 955, centerKey, "sc_world_tree_canopy")
          .setOrigin(0.5, 1)
          .setDisplaySize(1480, 1260)
          .setAlpha(0.96)
          .setDepth(-11)
      );
      this.eclipseAura = this.track(
        this.scene.add
          .circle(3300, 505, 210, 0xf43f5e, 0.16)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(-10)
      );
      this.eclipseRingAura = this.track(
        this.scene.add
          .circle(3300, 505, 128, 0xfbbf24, 0.12)
          .setStrokeStyle(3, 0xfb7185, 0.55)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(-9.5)
      );
    }

    if (this.scene.textures.exists(archKey)) {
      // Circular Eclipse Arch from supplied Architecture Sheet (255x171 -> ~780x523)
      this.track(
        this.scene.add
          .image(3300, 888, archKey, "arch_eclipse_ring")
          .setOrigin(0.5, 1)
          .setDisplaySize(780, 523)
          .setDepth(-9)
      );

      // Gothic arches matching reference placement
      const arches: Array<[string, number, number, number, number, boolean]> = [
        ["arch_gothic_left", 520, 765, 360, 415, false],
        ["arch_gothic_right", 2320, 882, 340, 365, false],
        ["arch_gothic_left", 5690, 765, 355, 410, true],
      ];
      for (const [frame, ax, ay, aw, ah, flip] of arches) {
        this.track(
          this.scene.add
            .image(ax, ay, archKey, frame)
            .setOrigin(0.5, 1)
            .setDisplaySize(aw, ah)
            .setFlipX(flip)
            .setAlpha(0.94)
            .setDepth(-7)
        );
      }

      // Twin purple banners flanking the Eclipse Arch
      this.track(
        this.scene.add
          .image(2835, 610, archKey, "banner_purple_1")
          .setOrigin(0.5, 0)
          .setDisplaySize(130, 232)
          .setDepth(-6)
      );
      this.track(
        this.scene.add
          .image(3765, 610, archKey, "banner_purple_2")
          .setOrigin(0.5, 0)
          .setDisplaySize(130, 234)
          .setDepth(-6)
      );
    }
  }

  private buildGameplayArchitecture(blueprint: RoomBlueprint, _worldWidth: number, _worldHeight: number): void {
    const platKey = SHATTERED_CANOPY_ASSET_KEYS.SHEET_PLATFORMS;
    const archKey = SHATTERED_CANOPY_ASSET_KEYS.SHEET_ARCHITECTURE;
    const cliffKey = SHATTERED_CANOPY_ASSET_KEYS.CLIFFS;

    const hasPlat = this.scene.textures.exists(platKey);
    const hasArch = this.scene.textures.exists(archKey);
    const hasCliffs = this.scene.textures.exists(cliffKey);

    // A & D: Outer Left & Right Natural Cliffs with Embedded Portals & Stairs
    if (hasCliffs) {
      this.track(
        this.scene.add
          .image(340, 1620, cliffKey, "sc_left_cliff")
          .setOrigin(0.5, 1)
          .setDisplaySize(1000, 1560)
          .setDepth(-4.8)
      );
      this.track(
        this.scene.add
          .image(6460, 1620, cliffKey, "sc_right_cliff")
          .setOrigin(0.5, 1)
          .setDisplaySize(1000, 1560)
          .setDepth(-4.8)
      );
    }

    if (hasArch) {
      // Cyan entrance portal embedded on Left Cliff (190, 760)
      this.track(
        this.scene.add
          .image(190, 766, archKey, "portal_cyan")
          .setOrigin(0.5, 1)
          .setDisplaySize(290, 290)
          .setDepth(-4)
      );
      // Golden exit portal embedded on Right Cliff (6545, 760)
      this.track(
        this.scene.add
          .image(6545, 766, archKey, "portal_golden")
          .setOrigin(0.5, 1)
          .setDisplaySize(265, 330)
          .setDepth(-4)
      );
      // Wolf statue, crystals & treasure chest from Architecture sheet
      this.track(
        this.scene.add
          .image(420, 764, archKey, "crystal_purple_med")
          .setOrigin(0.5, 1)
          .setDisplaySize(110, 124)
          .setDepth(-2.1)
      );
      this.track(
        this.scene.add
          .image(6310, 764, archKey, "crystal_purple_large")
          .setOrigin(0.5, 1)
          .setDisplaySize(136, 145)
          .setDepth(-2.1)
      );
      this.track(
        this.scene.add
          .image(2160, 884, archKey, "crystal_purple_large")
          .setOrigin(0.5, 1)
          .setDisplaySize(132, 140)
          .setDepth(-2.1)
      );
      this.track(
        this.scene.add
          .image(4430, 884, archKey, "crystal_purple_med")
          .setOrigin(0.5, 1)
          .setDisplaySize(118, 134)
          .setDepth(-2.1)
      );
      // Environmental storytelling accents grounded solidly on stone landings
      this.track(
        this.scene.add
          .image(330, 760, archKey, "runestone_tablet")
          .setOrigin(0.5, 1)
          .setDisplaySize(66, 86)
          .setAlpha(0.92)
          .setDepth(-2.2)
      );
      this.track(
        this.scene.add
          .image(6215, 760, archKey, "mushrooms_glowing")
          .setOrigin(0.5, 1)
          .setDisplaySize(96, 80)
          .setAlpha(0.92)
          .setDepth(-2.1)
      );
      this.track(
        this.scene.add
          .image(6120, 762, archKey, "statue_wolf")
          .setOrigin(0.5, 1)
          .setDisplaySize(88, 112)
          .setDepth(-2.1)
      );
      // Warm braziers flanking the Central Boss Arena & Golden Exit
      for (const [bx, by] of [[2740, 882], [3860, 882], [6405, 762]] as Array<[number, number]>) {
        this.track(
          this.scene.add
            .image(bx, by, archKey, "brazier_fire")
            .setOrigin(0.5, 1)
            .setDisplaySize(68, 120)
            .setDepth(-2.1)
        );
      }
      // Mid-cavern hanging roots & red ivy connecting platforms to cavern depth (depth -5)
      for (const [rx, ry, rw, rh, frame] of [
        [2080, 910, 260, 230, "roots_tangled"],
        [4520, 910, 260, 230, "roots_tangled"],
        [1140, 880, 140, 260, "vine_red_ivy"],
        [4995, 850, 140, 260, "vine_red_ivy"],
      ] as Array<[number, number, number, number, string]>) {
        this.track(
          this.scene.add
            .image(rx, ry, archKey, frame)
            .setOrigin(0.5, 0)
            .setDisplaySize(rw, rh)
            .setAlpha(0.58)
            .setDepth(-5.0)
        );
      }
      // Foreground weeping crimson branches framing the upper sanctuary & cliff entrances
      for (const [cx, cy, cw, ch, flip] of [
        [150, -10, 260, 265, false],
        [6650, -10, 260, 265, true],
        [2440, 20, 290, 295, false],
        [4160, 20, 290, 295, true],
      ] as Array<[number, number, number, number, boolean]>) {
        this.track(
          this.scene.add
            .image(cx, cy, archKey, "canopy_weeping_branch")
            .setOrigin(0.5, 0)
            .setDisplaySize(cw, ch)
            .setFlipX(flip)
            .setAlpha(0.92)
            .setDepth(4.4)
        );
      }
    }

    if (hasPlat) {
      // Solid walkable stone floor under Left Entrance (70..580, y=760) & Right Exit (5640..6730, y=760)
      for (const [wx, wy, ww] of [
        [325, 752, 510],
        [695, 872, 340],
        [5825, 752, 380],
        [6370, 752, 720],
      ] as Array<[number, number, number]>) {
        this.track(
          this.scene.add
            .image(wx, wy, platKey, "plat_wide_crimson")
            .setOrigin(0.5, 0)
            .setDisplaySize(ww, 138)
            .setDepth(-2.9)
        );
      }

      // West staircase aligned flush with upper landing (y=760) and lower terrace (y=880)
      this.track(
        this.scene.add
          .image(675, 882, platKey, "plat_stairs_right")
          .setOrigin(0.5, 1)
          .setDisplaySize(280, 128)
          .setDepth(-2.4)
      );
      // East staircase grounded cleanly on the right landing leading up toward the exit sanctuary
      this.track(
        this.scene.add
          .image(5975, 768, platKey, "plat_stairs_left")
          .setOrigin(0.5, 1)
          .setDisplaySize(220, 96)
          .setDepth(-2.4)
      );

      // C: Symmetrical Central Boss Sanctuary (1900..4700, 1400px each side of x=3300)
      for (const [wx, w, flip] of [
        [2065, 380, false],
        [2385, 380, true],
        [2690, 360, false],
        [3910, 360, true],
        [4215, 380, false],
        [4535, 380, true],
      ] as Array<[number, number, boolean]>) {
        this.track(
          this.scene.add
            .image(wx, 870, platKey, "plat_wide_crimson")
            .setOrigin(0.5, 0)
            .setDisplaySize(w, 162)
            .setFlipX(flip)
            .setDepth(-2.6)
        );
      }

      // Integrated Circular Boss Arena (hovering cleanly above lowered water y=1315 with clear air gap!)
      this.track(
        this.scene.add
          .image(3300, 796, platKey, "plat_central_arena")
          .setOrigin(0.5, 0)
          .setDisplaySize(1080, 505)
          .setDepth(-2.2)
      );
      this.arenaRunesGlow = this.track(
        this.scene.add
          .ellipse(3300, 886, 680, 52, 0xf472b6, 0.14)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(-1.9)
      );

      // Symmetrical Elevated Tactical Boss Arena Platforms (2420,680 and 3930,680)
      for (const [bx, flip] of [
        [2545, false],
        [4055, true],
      ] as Array<[number, number | boolean]>) {
        this.track(
          this.scene.add
            .image(bx, 670, platKey, "plat_carved_bridge")
            .setOrigin(0.5, 0)
            .setDisplaySize(295, 140)
            .setFlipX(Boolean(flip))
            .setDepth(-2.3)
        );
      }

      // B & D: Individual Floating Platforms (red-X tail removed, reduced gaps 70-200px)
      const floatingMap: Record<number, { frame: string; w: number; h: number; offsetY: number; flip?: boolean }> = {
        1000: { frame: "plat_root_island", w: 300, h: 205, offsetY: -12 }, // P1: Western lower
        1290: { frame: "plat_wide_crimson", w: 285, h: 120, offsetY: -10 }, // P2: Western upper-left
        1620: { frame: "plat_carved_bridge", w: 310, h: 145, offsetY: -10 }, // P3: Western upper
        1470: { frame: "plat_moss_round", w: 295, h: 185, offsetY: -12, flip: true }, // P4: Western inner
        4860: { frame: "plat_root_island", w: 300, h: 205, offsetY: -12, flip: true }, // P6: Eastern middle
        5250: { frame: "plat_wide_crimson", w: 285, h: 120, offsetY: -10, flip: true }, // P7: Eastern upper-right
      };

      for (const c of blueprint.colliders) {
        const spec = floatingMap[c.left];
        if (spec) {
          this.track(
            this.scene.add
              .image(c.left + c.width * 0.5, c.top + spec.offsetY, platKey, spec.frame)
              .setOrigin(0.5, 0)
              .setDisplaySize(spec.w, spec.h)
              .setFlipX(Boolean(spec.flip))
              .setDepth(-2.5)
          );
        }
      }

      // Climbable vines from Platforms Sheet aligned to blueprint.climbZones (including West & East water-drop vines)
      for (const cz of blueprint.climbZones) {
        const isLowerVine = cz.y >= 880;
        this.track(
          this.scene.add
            .image(cz.x + cz.width * 0.5, cz.y + (isLowerVine ? 10 : 18), platKey, "plat_vine_long")
            .setOrigin(0.5, 0)
            .setDisplaySize(isLowerVine ? 84 : 76, cz.height - (isLowerVine ? 4 : 6))
            .setDepth(isLowerVine ? -2.35 : -2.8)
        );
      }
    }
  }

  private buildWaterAndUnderwater(worldWidth: number, worldHeight: number): void {
    const waterKey = SHATTERED_CANOPY_ASSET_KEYS.SHEET_WATER;
    if (!this.scene.textures.exists(waterKey)) return;

    const basinTop = 1315;

    // 1. Lowered continuous seamless turquoise water body (clear air gap below central boss island!)
    const surfH = 340;
    const waterTexKey = this.scene.textures.exists(SHATTERED_CANOPY_ASSET_KEYS.WATER_SEAMLESS)
      ? SHATTERED_CANOPY_ASSET_KEYS.WATER_SEAMLESS
      : waterKey;
    const wt = this.track(
      this.scene.add
        .tileSprite(-120, basinTop - 14, worldWidth + 240, surfH, waterTexKey)
        .setOrigin(0, 0)
        .setAlpha(0.76)
        .setDepth(-1.2)
    );
    const wScale = surfH / 99;
    wt.tileScaleX = wScale;
    wt.tileScaleY = wScale;
    this.waterTile = wt;

    // Continuous deep underwater gradient below waterTile (eliminates sharp navy cutoff)
    const deepGfx = this.scene.add.graphics().setDepth(-1.9);
    this.staticGraphicsToBake.push(deepGfx);
    deepGfx.fillGradientStyle(0x0d4459, 0x0d4459, 0x041824, 0x041824, 0.92, 0.92, 1.0, 1.0);
    deepGfx.fillRect(-200, basinTop + 220, worldWidth + 400, 620);

    // Continuous underwater seabed along the bottom (water_seabed_strip)
    const bedW = 640;
    for (let bx = -100; bx < worldWidth + 200; bx += bedW - 30) {
      this.track(
        this.scene.add
          .image(bx, worldHeight + 85, waterKey, "water_seabed_strip")
          .setOrigin(0, 1)
          .setDisplaySize(bedW, 200)
          .setAlpha(0.92)
          .setDepth(-1.8)
      );
    }

    // 2. Source-grounded Waterfalls reaching lowered water surface (y=1315)
    const wfSpecs = [
      { x: 805, topY: 882, h: 438, w: 145, frame: "water_fall_straight" },
      { x: 1960, topY: 882, h: 438, w: 162, frame: "water_fall_straight" },
      { x: 4640, topY: 882, h: 438, w: 162, frame: "water_fall_straight" },
      { x: 5685, topY: 764, h: 556, w: 140, frame: "water_fall_straight" },
    ];
    for (let i = 0; i < wfSpecs.length; i++) {
      const wf = wfSpecs[i];
      this.track(
        this.scene.add
          .image(wf.x, wf.topY - 6, waterKey, wf.frame)
          .setOrigin(0.5, 0)
          .setDisplaySize(wf.w, wf.h + 18)
          .setAlpha(0.88)
          .setDepth(-3.0)
      );
      const ripple = this.track(
        this.scene.add
          .image(wf.x, wf.topY + wf.h, waterKey, "water_ripple_ring")
          .setOrigin(0.5, 0.5)
          .setDisplaySize(wf.w * 1.9, 54)
          .setAlpha(0.75)
          .setDepth(-0.9)
      );
      const splash = this.track(
        this.scene.add
          .image(wf.x, wf.topY + wf.h + 4, waterKey, "water_splash_crown")
          .setOrigin(0.5, 1)
          .setDisplaySize(wf.w * 1.4, 82)
          .setAlpha(0.85)
          .setDepth(-0.7)
      );
      // Soft waterfall reflection shimmer in the water
      this.track(
        this.scene.add
          .ellipse(wf.x, wf.topY + wf.h + 85, wf.w * 1.1, 150, 0x67e8f9, 0.14)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(-1.35)
      );
      this.waterfallAnims.push({ splash, ripple, x: wf.x, phase: i * 1.2 });
    }

    // 3. Varied submerged rocks, sunken ruins & glowing aquatic flora adjusted to lowered water (y=1315)
    const underwaterAccents: Array<[string, number, number, number, number, boolean]> = [
      ["water_coral_cyan", 490, 1625, 145, 138, false],
      ["water_submerged_rock", 1040, 1510, 240, 160, false],
      ["water_fern_purple", 1410, 1630, 165, 124, false],
      ["water_sunken_pillar", 1830, 1500, 200, 166, false],
      ["water_crystals_sub", 2390, 1635, 150, 132, false],
      ["water_submerged_roots", 2940, 1620, 290, 146, false],
      ["water_mushrooms_sub", 3620, 1630, 165, 128, true],
      ["water_sunken_bridge", 4120, 1515, 275, 145, false],
      ["water_kelp", 4710, 1635, 155, 136, false],
      ["water_submerged_rock", 5180, 1505, 235, 156, true],
      ["water_coral_cyan", 5540, 1630, 140, 132, true],
      ["water_crystals_sub", 6090, 1630, 150, 132, true],
    ];
    for (const [frame, ux, uy, uw, uh, flip] of underwaterAccents) {
      const isSubmergedStructure =
        frame === "water_submerged_rock" || frame === "water_sunken_pillar" || frame === "water_sunken_bridge";
      this.track(
        this.scene.add
          .image(ux, uy, waterKey, frame)
          .setOrigin(0.5, 1)
          .setDisplaySize(uw, uh)
          .setFlipX(flip)
          .setAlpha(isSubmergedStructure ? 0.78 : 0.88)
          .setDepth(isSubmergedStructure ? -1.6 : -1.05)
      );
    }
  }

  private buildAtmosphericEffects(worldWidth: number, _worldHeight: number): void {
    const archKey = SHATTERED_CANOPY_ASSET_KEYS.SHEET_ARCHITECTURE;
    if (this.scene.textures.exists(archKey)) {
      for (let bx = 260; bx < worldWidth - 200; bx += 820) {
        if (bx > 2650 && bx < 3950) continue;
        this.canopyBoughs.push(
          this.track(
            this.scene.add
              .image(bx, 0, archKey, "canopy_crimson_bough")
              .setOrigin(0.5, 0)
              .setDisplaySize(540, 340)
              .setFlipX(Math.floor(bx / 820) % 2 === 1)
              .setAlpha(0.95)
              .setDepth(4.5)
          )
        );
      }
      // Hanging mossy vine garlands along upper rim
      for (let vx = 680; vx < worldWidth - 400; vx += 1120) {
        if (vx > 2700 && vx < 3900) continue;
        this.track(
          this.scene.add
            .image(vx, 8, archKey, vx % 2 === 0 ? "vines_hanging_1" : "vines_hanging_2")
            .setOrigin(0.5, 0)
            .setDisplaySize(320, 175)
            .setAlpha(0.88)
            .setDepth(4.2)
        );
      }
    }

    // Gentle rising underwater bubbles
    for (let i = 0; i < 24; i++) {
      const bx = 540 + ((i * 239) % (worldWidth - 960));
      const dot = this.track(
        this.scene.add
          .circle(bx, 1480, 2.0 + (i % 3) * 0.8, 0xbae6fd, 0.36)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(-0.5)
      );
      this.bubbles.push({
        dot,
        baseX: bx,
        topY: 1330,
        bottomY: 1600,
        speed: 24 + (i % 4) * 7,
        phase: i * 0.83,
      });
    }

    // Clearly visible falling crimson canopy petals (varied sizes, rotation, speeds, sideways drift, two depths)
    const petalColors = [0xfb7185, 0xf43f5e, 0xff9eb5, 0xe11d48];
    for (let i = 0; i < 84; i++) {
      const bx = 90 + ((i * 193 + (i % 7) * 43) % (worldWidth - 180));
      const isForeground = i % 3 === 0;
      const pw = 9 + (i % 4) * 2.4;
      const ph = 4.6 + (i % 3) * 1.6;
      const baseAlpha = isForeground ? 0.92 : 0.76;
      const petal = this.track(
        this.scene.add
          .ellipse(bx, 120, pw, ph, petalColors[i % petalColors.length], baseAlpha)
          .setDepth(isForeground ? 4.8 : -1.5)
      );
      this.petals.push({
        petal,
        baseX: bx,
        startY: -20 + (i % 6) * 32,
        endY: 1300,
        fallSpeed: 28 + (i % 6) * 6.5,
        driftAmp: 24 + (i % 4) * 14,
        driftFreq: 0.75 + (i % 5) * 0.18,
        rotSpeed: (i % 2 === 0 ? 1 : -1) * (1.3 + (i % 4) * 0.5),
        baseAlpha,
        phase: i * 0.71,
      });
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
          this.scene.add.renderTexture(cx, 0, w, worldHeight + 400).setOrigin(0, 0).setDepth(depth)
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

  applySnapshot(_snapshot: WorldSnapshot): void {
    // No puzzle flags in room_06; pure exploration & confrontation.
  }

  update(deltaMs: number, _waterZones?: RoomBlueprint["waterZones"]): void {
    const dt = Math.min(deltaMs, 50) / 1000;
    this.phase += dt;

    const cam = this.scene.cameras.main;
    const viewL = cam.scrollX - 320;
    const viewR = cam.scrollX + cam.width + 320;

    if (3300 + 300 >= viewL && 3300 - 300 <= viewR) {
      if (this.eclipseAura) {
        this.eclipseAura.setAlpha(0.14 + Math.sin(this.phase * 1.45) * 0.06);
        this.eclipseAura.setScale(1 + Math.sin(this.phase * 1.1) * 0.04);
      }
      if (this.eclipseRingAura) {
        this.eclipseRingAura.setAlpha(0.12 + Math.cos(this.phase * 1.8) * 0.05);
      }
      if (this.arenaRunesGlow) {
        this.arenaRunesGlow.setAlpha(0.11 + Math.sin(this.phase * 1.65) * 0.05);
      }
    }

    for (let i = 0; i < this.lightRays.length; i++) {
      const ray = this.lightRays[i];
      if (ray.x + 240 < viewL || ray.x - 240 > viewR) continue;
      ray.setAlpha(0.06 + Math.sin(this.phase * 0.7 + i) * 0.02);
    }

    for (const p of this.petals) {
      if (p.baseX + 80 < viewL || p.baseX - 80 > viewR) continue;
      const span = p.endY - p.startY;
      const prog = ((this.phase * p.fallSpeed + p.phase * 130) % span) / span;
      const py = p.startY + prog * span;
      const px = p.baseX + Math.sin(this.phase * p.driftFreq + p.phase) * p.driftAmp;
      p.petal.setPosition(px, py);
      p.petal.setRotation(this.phase * p.rotSpeed + p.phase);
      const fade = prog < 0.08 ? prog / 0.08 : prog > 0.88 ? (1 - prog) / 0.12 : 1;
      p.petal.setAlpha(p.baseAlpha * fade);
    }

    for (const wf of this.waterfallAnims) {
      if (wf.x + 180 < viewL || wf.x - 180 > viewR) continue;
      wf.splash.setScale(1 + Math.sin(this.phase * 4.2 + wf.phase) * 0.05);
      wf.ripple.setAlpha(0.58 + Math.cos(this.phase * 3.1 + wf.phase) * 0.16);
    }

    if (this.waterTile) {
      this.waterTile.tilePositionX -= 10 * dt;
    }

    for (let i = 0; i < this.canopyBoughs.length; i++) {
      const b = this.canopyBoughs[i];
      if (b.x + 380 < viewL || b.x - 380 > viewR) continue;
      b.setAngle(Math.sin(this.phase * 0.65 + i * 0.9) * 0.55);
    }

    for (const b of this.bubbles) {
      if (b.baseX + 40 < viewL || b.baseX - 40 > viewR) continue;
      const span = b.bottomY - b.topY;
      const progress = ((this.phase * b.speed + b.phase * 37) % span) / span;
      b.dot.setPosition(
        b.baseX + Math.sin(this.phase * 1.8 + b.phase) * 7,
        b.bottomY - progress * span
      );
      b.dot.setAlpha(0.38 * Math.sin(progress * Math.PI));
    }
  }

  destroy(): void {
    const win = window as unknown as { __SC_SCENE__?: Phaser.Scene };
    if (win.__SC_SCENE__ === this.scene) {
      delete win.__SC_SCENE__;
    }
    for (const obj of this.owned) {
      obj.destroy();
    }
    this.owned.length = 0;
    this.staticGraphicsToBake.length = 0;
    this.waterfallAnims.length = 0;
    this.waterTile = null;
    this.petals.length = 0;
    this.bubbles.length = 0;
    this.lightRays.length = 0;
    this.canopyBoughs.length = 0;
  }
}
