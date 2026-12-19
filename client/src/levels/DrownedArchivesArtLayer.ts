import Phaser from "phaser";
import type { RoomBlueprint } from "./LevelTypes";
import type { WorldSnapshot } from "../network/GameplaySync";
import {
  DROWNED_ARCHIVES_ASSET_KEYS,
  registerDrownedArchivesAtlasFrames,
} from "./DrownedArchivesAssetManifest";

type AnimatedBubble = {
  dot: Phaser.GameObjects.Arc;
  baseX: number;
  minY: number;
  maxY: number;
  speed: number;
  phase: number;
};

type DynamicWaterRect = {
  gfx: Phaser.GameObjects.Rectangle;
  ripple: Phaser.GameObjects.Graphics;
  x: number;
  y: number;
  width: number;
  height: number;
  drainedFlagId?: string;
  drainedTopOffset: number;
  oscillateMs?: number;
  oscillateOffset: number;
};

type AbyssalCreatureWisp = {
  bell: Phaser.GameObjects.Arc;
  baseX: number;
  baseY: number;
  phase: number;
};

/**
 * Hand-painted layered renderer for 05 • THE DROWNED ARCHIVES:
 * - Gothic underwater cathedral depth & volumetric water light rays
 * - Giant rotating Astrolabe Library backdrop in B. The Rotating Stacks
 * - Animated swirling upward/horizontal Tidal Currents & multi-layer water surfaces
 * - Dynamic Sluice & Pressure drainage + oscillating tides
 * - The Abyssal Vaults: Observatory wheel, Colossus Statue, collapsed towers, & Treasure Vault
 * - Nereid's Archive Exchange velvet pavilion & aquatic scholar NPC in Section F
 */
export class DrownedArchivesArtLayer {
  private readonly owned: Phaser.GameObjects.GameObject[] = [];
  private astrolabeWheel: Phaser.GameObjects.Image | null = null;
  private observatoryWheel: Phaser.GameObjects.Image | null = null;
  private waterwheelSprites: Phaser.GameObjects.Image[] = [];
  private npcKeeper: Phaser.GameObjects.Image | null = null;
  private npcHalo: Phaser.GameObjects.Arc | null = null;
  private shopLanternGlows: Phaser.GameObjects.Arc[] = [];
  private creatures: AbyssalCreatureWisp[] = [];
  private bubbles: AnimatedBubble[] = [];
  private dynamicWaterList: DynamicWaterRect[] = [];
  private currentGfx: Phaser.GameObjects.Graphics | null = null;
  private activeFlags = new Set<string>();
  private phase = 0;

  constructor(private readonly scene: Phaser.Scene) {}

  private track<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.owned.push(obj);
    return obj;
  }

  build(blueprint: RoomBlueprint): void {
    registerDrownedArchivesAtlasFrames(this.scene);

    const { worldWidth, worldHeight } = blueprint;

    // 1. Far Cerulean-Indigo Underwater Cathedral Sky (tiles cleanly at gentle parallax)
    const skyFill = this.track(
      this.scene.add
        .rectangle(worldWidth * 0.5, worldHeight * 0.5, worldWidth + 240, worldHeight + 240, 0x05172b)
        .setDepth(-19)
    );
    void skyFill;

    if (this.scene.textures.exists(DROWNED_ARCHIVES_ASSET_KEYS.BG_FAR)) {
      const farTile = this.track(
        this.scene.add
          .tileSprite(0, 0, worldWidth, worldHeight, DROWNED_ARCHIVES_ASSET_KEYS.BG_FAR)
          .setOrigin(0, 0)
          .setScrollFactor(0.45, 0.72)
          .setAlpha(0.92)
          .setDepth(-15)
      );
      void farTile;
    }

    // 2. Monumental Landmarks across Areas A -> F
    const archKey = DROWNED_ARCHIVES_ASSET_KEYS.ARCH;
    const stackKey = DROWNED_ARCHIVES_ASSET_KEYS.STACKS;
    const propKey = DROWNED_ARCHIVES_ASSET_KEYS.PROPS;
    const shopKey = DROWNED_ARCHIVES_ASSET_KEYS.SHOP;
    const vaultKey = DROWNED_ARCHIVES_ASSET_KEYS.ABYSSAL_VAULTS;

    // A. Surface Vestige (Top-Right): Gothic Conservatory Arches & Sunlit Surface Vaults
    this.placeFrame(archKey, "da_gothic_arch", 6240, 270, 440, 400, -5, 1, 0.5, 1);
    this.placeFrame(archKey, "da_rose_window", 5540, 180, 320, 320, -6.5, 0.72);
    this.placeFrame(archKey, "da_library_alcove", 5060, 260, 360, 380, -4.5);
    this.placeFrame(propKey, "da_banner_archives", 5880, 145, 92, 196, -3.5);
    this.placeFrame(propKey, "da_book_lectern", 5240, 490, 110, 130, 1.5, 1, 0.5, 1);

    // B. The Rotating Stacks: Concentric Rotating Astrolabe Library + Upper Shelf Alcoves
    if (this.scene.textures.exists(stackKey)) {
      this.astrolabeWheel = this.track(
        this.scene.add
          .image(2740, 340, stackKey, "da_astrolabe_backdrop")
          .setDisplaySize(660, 660)
          .setAlpha(0.92)
          .setDepth(-5.8)
      );
    }
    this.placeFrame(archKey, "da_rose_window", 2110, 290, 290, 290, -6.5, 0.65);
    this.placeFrame(archKey, "da_library_alcove", 3220, 265, 340, 370, -4.5);
    this.placeFrame(propKey, "da_banner_archives", 2520, 155, 86, 180, -3.5);
    this.placeFrame(propKey, "da_banner_archives", 2960, 155, 86, 180, -3.5);
    this.placeFrame(propKey, "da_book_lectern", 2200, 470, 108, 126, 1.5, 1, 0.5, 1);

    // C. The Tidal Atrium: Towering Gothic Cathedral Arches + Waterwheel + Rose Glass
    this.placeFrame(archKey, "da_rose_window", 3840, 440, 420, 420, -7, 0.75);
    this.placeFrame(archKey, "da_gothic_arch", 4240, 590, 460, 410, -5, 1, 0.5, 1);
    this.placeFrame(archKey, "da_sluice_gate", 4510, 590, 230, 330, -3.8, 1, 0.5, 1);
    this.placeFrame(archKey, "da_ruin_pillar", 3310, 740, 180, 480, -3.2);
    this.placeFrame(archKey, "da_ruin_pillar", 4360, 740, 180, 480, -3.2);
    const wheelC = this.placeFrame(archKey, "da_waterwheel", 3470, 540, 240, 240, -3.6);
    if (wheelC) this.waterwheelSprites.push(wheelC);

    // D. The Siphon Halls: Double Waterwheels, Siphon Conduits, & Colossal Scholar Bust
    this.placeFrame(stackKey, "da_colossal_bust", 1560, 390, 440, 300, -6.2, 0.85);
    const wheelD1 = this.placeFrame(archKey, "da_waterwheel", 1960, 665, 230, 230, -3.6);
    const wheelD2 = this.placeFrame(archKey, "da_waterwheel", 2620, 725, 230, 230, -3.6);
    if (wheelD1) this.waterwheelSprites.push(wheelD1);
    if (wheelD2) this.waterwheelSprites.push(wheelD2);
    this.placeFrame(archKey, "da_library_alcove", 2290, 780, 320, 320, -4.5, 1, 0.5, 1);
    this.placeFrame(propKey, "da_banner_archives", 1740, 690, 88, 190, -3.5);
    this.placeFrame(propKey, "da_banner_archives", 2790, 710, 88, 190, -3.5);

    // E. The Sunken Archives: Sunken Cathedral Ribs, Submerged Stained Windows & Book Alcoves
    this.placeFrame(archKey, "da_sunken_ribs", 3080, 1280, 560, 290, -4.8, 0.88);
    this.placeFrame(archKey, "da_sunken_ribs", 3920, 1275, 580, 295, -4.8, 0.88);
    this.placeFrame(archKey, "da_rose_window", 3480, 1180, 320, 320, -7, 0.62);
    this.placeFrame(archKey, "da_library_alcove", 2540, 1220, 340, 360, -4.6);
    this.placeFrame(archKey, "da_library_alcove", 5140, 1240, 360, 360, -4.6);
    this.placeFrame(propKey, "da_fish_silhouette_school", 3360, 1120, 320, 160, -2.5, 0.72);
    this.placeFrame(propKey, "da_fish_silhouette_school", 4460, 1210, 300, 150, -2.5, 0.68);
    this.placeFrame(propKey, "da_book_lectern", 4980, 1420, 110, 130, 1.5, 1, 0.5, 1);

    // G. THE ABYSSAL VAULTS (Lower-Right Expansion): Deeper Navy Backdrop, Colossus, Observatory, Towers & Vault
    const abyssalBackdrop = this.track(
      this.scene.add
        .rectangle(5540, 1035, 1660, 960, 0x030c1a, 0.62)
        .setDepth(-9.5)
    );
    void abyssalBackdrop;
    const abyssalVioletMist = this.track(
      this.scene.add
        .circle(5940, 910, 380, 0x3b0764, 0.16)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(-8.2)
    );
    void abyssalVioletMist;

    // Towering Colossus Statue, Collapsed Library Towers & Pressure Mechanism Column
    this.placeFrame(vaultKey, "da_vault_statue_giant", 5540, 1420, 360, 500, -4.2, 0.94, 0.5, 1);
    this.placeFrame(vaultKey, "da_vault_collapsed_tower", 5160, 1420, 340, 410, -5.8, 0.76, 0.5, 1);
    this.placeFrame(vaultKey, "da_vault_collapsed_tower", 6220, 1210, 290, 350, -5.6, 0.82, 0.5, 1);
    this.placeFrame(vaultKey, "da_vault_pressure_piston", 5020, 1000, 165, 200, -3.5, 1, 0.5, 1);
    this.placeFrame(archKey, "da_ruin_pillar", 4845, 845, 130, 320, -4.1);
    this.placeFrame(archKey, "da_ruin_pillar", 5338, 845, 130, 320, -4.1);
    this.placeFrame(archKey, "da_gothic_arch", 5820, 635, 360, 320, -4.9, 0.9, 0.5, 1);

    // E. The Forgotten Observatory Astronomical Ring Mechanism (distinct dark violet-teal ring dial)
    if (this.scene.textures.exists(vaultKey)) {
      this.observatoryWheel = this.track(
        this.scene.add
          .image(5940, 910, vaultKey, "da_vault_observatory")
          .setDisplaySize(465, 465)
          .setAlpha(0.94)
          .setDepth(-5.4)
      );
    }

    // C. Sunken Treasure Vault Coffer & Environmental Clues outside breakable wall (5992, 1244..1420)
    this.placeFrame(vaultKey, "da_vault_treasure_chest", 6200, 1420, 168, 150, 1.8, 1, 0.5, 1);
    this.placeFrame(propKey, "da_lantern_brazier", 5935, 1420, 74, 84, 2.8, 1, 0.5, 1);
    this.placeFrame(propKey, "da_book_lectern", 5860, 1420, 96, 114, 1.5, 1, 0.5, 1);
    this.placeFrame(propKey, "da_banner_archives", 5810, 665, 76, 164, -3.5);
    this.placeFrame(propKey, "da_banner_archives", 6180, 920, 76, 160, -3.5);

    // Deep-sea Bioluminescent Abyssal Flora & drifting glowing sea wisps
    for (const [vx, vy] of [
      [5760, 635],
      [6260, 900],
      [5180, 1000],
      [5400, 1420],
      [5640, 1420],
      [6085, 1420],
    ] as Array<[number, number]>) {
      this.placeFrame(vaultKey, "da_vault_abyssal_flora", vx, vy, 132, 148, 2.75, 0.94, 0.5, 1);
    }
    for (let i = 0; i < 6; i++) {
      const wx = 4980 + i * 240;
      const wy = 980 + (i % 3) * 140;
      const bell = this.track(
        this.scene.add
          .circle(wx, wy, 6 + (i % 3) * 2, i % 2 === 0 ? 0xc084fc : 0x5eead4, 0.58)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(6.25)
      );
      this.creatures.push({ bell, baseX: wx, baseY: wy, phase: i * 1.4 });
    }

    // F. The Curio Shop (Archive Exchange) & Chasm Exit Portal
    this.placeFrame(archKey, "da_gothic_arch", 175, 1200, 400, 360, -3.6, 1, 0.5, 1);
    this.placeFrame(shopKey, "da_shop_pavilion", 860, 1200, 580, 495, -2.4, 1, 0.5, 1);
    if (this.scene.textures.exists(shopKey)) {
      this.npcHalo = this.track(
        this.scene.add
          .circle(840, 1110, 74, 0xfbbf24, 0.16)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(-1.2)
      );
      this.npcKeeper = this.track(
        this.scene.add
          .image(840, 1202, shopKey, "da_shop_keeper")
          .setOrigin(0.5, 1)
          .setDisplaySize(136, 208)
          .setDepth(-0.8)
      );
      this.npcKeeper.setData("baseY", 1202);
    }
    for (const lx of [655, 860, 1065]) {
      const glow = this.track(
        this.scene.add
          .circle(lx, 995, 42, 0xfde68a, 0.24)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(-1.1)
      );
      this.shopLanternGlows.push(glow);
    }

    // 3. Decorate Structural Platforms & Colliders cleanly with wet moss stone caps
    for (const col of blueprint.colliders) {
      if (col.width < 60 && col.height > 200) {
        // Vertical perimeter/pillar wall: textured stone silhouette
        const rect = this.track(
          this.scene.add
            .rectangle(col.left, col.top, col.width, col.height, 0x0b1d2b, 0.96)
            .setOrigin(0, 0)
            .setStrokeStyle(1.6, 0x26546d, 0.72)
            .setDepth(2.2)
        );
        void rect;
        continue;
      }

      const stoneBase = this.track(
        this.scene.add
          .rectangle(col.left, col.top, col.width, col.height, 0x091926, 0.96)
          .setOrigin(0, 0)
          .setStrokeStyle(1.5, 0x1d475f, 0.7)
          .setDepth(2.2)
      );
      void stoneBase;

      if (col.mossyTop && this.scene.textures.exists(propKey)) {
        const segs = Math.max(1, Math.round(col.width / 260));
        const segW = col.width / segs;
        for (let i = 0; i < segs; i++) {
          this.placeFrame(
            propKey,
            "da_moss_platform",
            col.left + (i + 0.5) * segW,
            col.top - 10,
            segW + 18,
            Math.min(72, Math.max(44, col.height + 16)),
            2.6,
            1,
            0.5,
            0.22
          );
        }
      }
    }

    // 4. Ceiling-anchored hanging roots + floral clusters + braziers
    for (const cz of blueprint.climbZones) {
      this.placeFrame(
        propKey,
        "da_hanging_drape_roots",
        cz.x + cz.width * 0.5,
        cz.y,
        cz.width + 58,
        cz.height + 16,
        2.9,
        0.96,
        0.5,
        0
      );
    }

    const ceilingVines: Array<[number, number, number]> = [
      [5740, 74, 240],
      [4860, 74, 260],
      [4050, 74, 220],
      [3040, 74, 250],
      [2120, 74, 230],
      [1240, 74, 250],
      [420, 82, 240],
    ];
    for (const [vx, vy, vh] of ceilingVines) {
      this.placeFrame(archKey, "da_hanging_vine_drape", vx, vy, 210, vh, -1.8, 0.88, 0.5, 0);
    }

    const floraSpots: Array<[number, number]> = [
      [6190, 270],
      [5400, 375],
      [4920, 490],
      [4320, 590],
      [3400, 540],
      [2840, 175],
      [2150, 470],
      [1820, 780],
      [4460, 1420],
      [3250, 1420],
      [2520, 1420],
      [1140, 1200],
      [490, 1200],
    ];
    for (const [fx, fy] of floraSpots) {
      this.placeFrame(propKey, "da_aquatic_flora_cluster", fx, fy, 118, 98, 2.75, 0.94, 0.5, 1);
    }

    const brazierSpots: Array<[number, number]> = [
      [5020, 490],
      [4240, 590],
      [2180, 470],
      [1260, 1200],
      [620, 1200],
      [1050, 1200],
    ];
    for (const [bx, by] of brazierSpots) {
      this.placeFrame(propKey, "da_lantern_brazier", bx, by, 76, 84, 2.8, 1, 0.5, 1);
    }

    // Coral spikes visual props matching hazards
    for (const hz of blueprint.hazards) {
      if (hz.kind === "spikes" || hz.kind === "thorns") {
        this.placeFrame(
          propKey,
          "da_coral_thorn_cluster",
          hz.x + hz.width * 0.5,
          hz.y + hz.height,
          hz.width + 20,
          72,
          6.8,
          0.95,
          0.5,
          1
        );
      }
    }

    // 5. Animated Water Bodies (supporting Sluice drain elevation!)
    for (const wz of blueprint.waterZones) {
      const rect = this.track(
        this.scene.add
          .rectangle(wz.x, wz.y, wz.width, wz.height, 0x0a4f70, 0.42)
          .setOrigin(0, 0)
          .setDepth(5.8)
      );
      const ripple = this.track(this.scene.add.graphics().setDepth(6.1));
      this.dynamicWaterList.push({
        gfx: rect,
        ripple,
        x: wz.x,
        y: wz.y,
        width: wz.width,
        height: wz.height,
        drainedFlagId: wz.drainedFlagId,
        drainedTopOffset: wz.drainedTopOffset ?? wz.height,
        oscillateMs: wz.oscillateMs,
        oscillateOffset: wz.oscillateOffset ?? 0,
      });

      const bubbleCount = Math.min(18, Math.max(5, Math.floor(wz.width / 120)));
      for (let i = 0; i < bubbleCount; i++) {
        const bx = wz.x + ((i + 0.5) / bubbleCount) * wz.width;
        const dot = this.track(
          this.scene.add
            .circle(bx, wz.y + wz.height * 0.5, 2 + (i % 3), 0xa5f3fc, 0.55)
            .setDepth(6.2)
        );
        this.bubbles.push({
          dot,
          baseX: bx,
          minY: wz.y + 8,
          maxY: wz.y + wz.height - 8,
          speed: 24 + (i % 4) * 9,
          phase: i * 1.15,
        });
      }
    }

    // 6. Current stream ribbons graphics layer
    this.currentGfx = this.track(
      this.scene.add
        .graphics()
        .setDepth(6.35)
        .setBlendMode(Phaser.BlendModes.ADD)
    );
  }

  private placeFrame(
    texKey: string,
    frame: string,
    x: number,
    y: number,
    w: number,
    h: number,
    depth: number,
    alpha = 1,
    ox = 0.5,
    oy = 0.5
  ): Phaser.GameObjects.Image | null {
    const tex = this.scene.textures.get(texKey);
    if (!tex || tex.key === "__MISSING" || !tex.has(frame)) {
      return null;
    }
    return this.track(
      this.scene.add
        .image(x, y, texKey, frame)
        .setOrigin(ox, oy)
        .setDisplaySize(w, h)
        .setAlpha(alpha)
        .setDepth(depth)
    );
  }

  applySnapshot(snapshot: WorldSnapshot): void {
    const ws = snapshot.worldState;
    if (!ws) {
      return;
    }
    this.activeFlags = new Set<string>([
      ...(ws.activatedLevers ?? []),
      ...(ws.openedShortcuts ?? []),
      ...(ws.unlockedPassages ?? []),
    ]);
  }

  update(
    deltaMs: number,
    currentZones?: RoomBlueprint["currentZones"],
    simTimeMs = 0
  ): void {
    const dt = Math.min(deltaMs, 50) / 1000;
    this.phase += dt;

    if (this.astrolabeWheel) {
      this.astrolabeWheel.rotation += dt * 0.14;
    }
    if (this.observatoryWheel) {
      this.observatoryWheel.rotation -= dt * 0.18;
    }
    for (let i = 0; i < this.waterwheelSprites.length; i++) {
      this.waterwheelSprites[i].rotation += dt * (i % 2 === 0 ? 0.52 : -0.45);
    }
    for (const c of this.creatures) {
      c.bell.setPosition(
        c.baseX + Math.sin(this.phase * 1.1 + c.phase) * 18,
        c.baseY + Math.cos(this.phase * 1.6 + c.phase) * 14
      );
      c.bell.setAlpha(0.42 + 0.28 * Math.sin(this.phase * 2.5 + c.phase));
    }

    if (this.npcKeeper) {
      const baseY = (this.npcKeeper.getData("baseY") as number) ?? 1202;
      this.npcKeeper.y = baseY + Math.sin(this.phase * 1.4) * 2.2;
    }
    if (this.npcHalo) {
      this.npcHalo.setAlpha(0.14 + Math.sin(this.phase * 2.2) * 0.05);
    }
    for (let i = 0; i < this.shopLanternGlows.length; i++) {
      this.shopLanternGlows[i].setAlpha(0.2 + Math.sin(this.phase * 2.9 + i) * 0.08);
    }

    // Dynamic water zones (sluice drainable + oscillating rising/falling tide)
    for (const wz of this.dynamicWaterList) {
      const drained = Boolean(wz.drainedFlagId && this.activeFlags.has(wz.drainedFlagId));
      let topOffset = drained ? wz.drainedTopOffset : 0;
      if (wz.oscillateMs && wz.oscillateOffset) {
        const wave = 0.5 - 0.5 * Math.cos((simTimeMs / wz.oscillateMs) * Math.PI * 2);
        topOffset += wz.oscillateOffset * wave;
      }
      const topY = wz.y + topOffset;
      const curH = Math.max(0, wz.height - topOffset);

      wz.gfx.setVisible(curH > 4);
      wz.ripple.setVisible(curH > 4);
      if (curH <= 4) {
        continue;
      }

      wz.gfx.setPosition(wz.x, topY);
      wz.gfx.setSize(wz.width, curH);

      wz.ripple.clear();
      wz.ripple.lineStyle(2.4, 0x67e8f9, 0.85);
      wz.ripple.beginPath();
      for (let rx = wz.x; rx <= wz.x + wz.width; rx += 22) {
        const wy = topY + Math.sin(rx * 0.045 + this.phase * 3.2) * 2.4;
        if (rx === wz.x) wz.ripple.moveTo(rx, wy);
        else wz.ripple.lineTo(rx, wy);
      }
      wz.ripple.strokePath();
    }

    // Floating bubbles inside water zones
    for (const b of this.bubbles) {
      const span = Math.max(24, b.maxY - b.minY);
      const frac = ((this.phase * b.speed + b.phase * 40) % span) / span;
      b.dot.setPosition(
        b.baseX + Math.sin(this.phase * 2.6 + b.phase) * 5,
        b.maxY - frac * span
      );
    }

    // Swirling Tidal Current ribbons
    if (this.currentGfx && currentZones && currentZones.length > 0) {
      const g = this.currentGfx;
      g.clear();
      for (const cz of currentZones) {
        if (cz.activeFlagId && !this.activeFlags.has(cz.activeFlagId)) {
          continue;
        }
        const isVertical = Math.abs(cz.vy) > Math.abs(cz.vx);
        if (isVertical) {
          const dir = cz.vy < 0 ? -1 : 1;
          for (let lane = 0; lane < 4; lane++) {
            const lx = cz.x + ((lane + 0.5) / 4) * cz.width;
            g.lineStyle(2.2, 0x67e8f9, 0.42);
            const prog = (this.phase * 180 + lane * 95) % cz.height;
            const sy = dir < 0 ? cz.y + cz.height - prog : cz.y + prog;
            const len = Math.min(72, cz.height * 0.35);
            g.beginPath();
            g.moveTo(lx + Math.sin(this.phase * 4 + lane) * 7, sy);
            g.lineTo(lx - Math.sin(this.phase * 4 + lane) * 7, sy + dir * len);
            g.strokePath();
          }
        } else {
          const dir = cz.vx >= 0 ? 1 : -1;
          for (let lane = 0; lane < 3; lane++) {
            const ly = cz.y + ((lane + 0.5) / 3) * cz.height;
            g.lineStyle(2.2, 0x38bdf8, 0.44);
            const prog = (this.phase * 190 + lane * 110) % cz.width;
            const sx = dir > 0 ? cz.x + prog : cz.x + cz.width - prog;
            const len = Math.min(82, cz.width * 0.3);
            g.beginPath();
            g.moveTo(sx, ly + Math.sin(this.phase * 3.8 + lane) * 5);
            g.lineTo(sx + dir * len, ly - Math.sin(this.phase * 3.8 + lane) * 5);
            g.strokePath();
          }
        }
      }
    }
  }

  destroy(): void {
    for (const obj of this.owned) {
      obj.destroy();
    }
    this.owned.length = 0;
    this.astrolabeWheel = null;
    this.observatoryWheel = null;
    this.waterwheelSprites.length = 0;
    this.npcKeeper = null;
    this.npcHalo = null;
    this.shopLanternGlows.length = 0;
    this.creatures.length = 0;
    this.bubbles.length = 0;
    this.dynamicWaterList.length = 0;
    this.currentGfx = null;
  }
}
