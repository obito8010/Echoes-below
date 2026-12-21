import Phaser from "phaser";
import type { RoomBlueprint, ShopBreakablePropSpec } from "./LevelTypes";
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

type DynamicWaterBody = {
  body: Phaser.GameObjects.Image;
  caustic: Phaser.GameObjects.TileSprite;
  crest: Phaser.GameObjects.TileSprite;
  subCrest: Phaser.GameObjects.TileSprite;
  x: number;
  y: number;
  width: number;
  height: number;
  drainedFlagId?: string;
  drainedTopOffset: number;
  oscillateMs?: number;
  oscillateOffset: number;
  hasCurrent: boolean;
};

type CurrentRibbon = {
  tile: Phaser.GameObjects.TileSprite;
  x: number;
  speed: number;
  activeFlagId?: string;
};

type AbyssalCreatureWisp = {
  bell: Phaser.GameObjects.Arc;
  baseX: number;
  baseY: number;
  phase: number;
};

type PulsingLight = {
  obj: Phaser.GameObjects.GameObject & { setAlpha: (a: number) => unknown; x: number };
  baseAlpha: number;
  amp: number;
  speed: number;
  phase: number;
};

type BreakableArchiveVisual = {
  id: string;
  container: Phaser.GameObjects.Container;
  x: number;
  y: number;
  broken: boolean;
};

const DA_WAVE_CREST_KEY = "da-wave-crest-v2";
const DA_WATER_GRAD_KEY = "da-water-grad-v1";
const DA_CAUSTIC_SHIMMER_KEY = "da-caustic-shimmer-v1";
const DA_CAUSTIC_RAY_KEY = "da-caustic-ray-v1";
const DA_CURRENT_CHEVRON_KEY = "da-current-chevron-v1";
const DA_WATERFALL_KEY = "da-waterfall-stream-v1";

type WaterfallStream = {
  tile: Phaser.GameObjects.TileSprite;
  splash: Phaser.GameObjects.Ellipse;
  x: number;
  speed: number;
};

/**
 * Hand-painted layered renderer for 05 • THE DROWNED ARCHIVES:
 * - Three seamless, bespoke panoramic murals (West: Archive Exchange & Aqueducts,
 *   Center: Clockwork Rotunda & Submerged Cathedral, East: Grand Library & Abyssal Vaults)
 *   replacing all repetitive tiled backgrounds and stamped arches
 * - Baked static ashlar masonry, antique brass trim, and gothic platform under-supports
 * - Depth-graded underwater volumes with scrolling caustics, dual wave crests, and light shafts
 * - Breakable archive jars/crates/relic urns synced with authoritative world state
 */
export class DrownedArchivesArtLayer {
  private readonly owned: Phaser.GameObjects.GameObject[] = [];
  private readonly staticGraphicsToBake: Phaser.GameObjects.Graphics[] = [];
  private astrolabeWheel: Phaser.GameObjects.Image | null = null;
  private observatoryWheel: Phaser.GameObjects.Image | null = null;
  private waterwheelSprites: Phaser.GameObjects.Image[] = [];
  private npcKeeper: Phaser.GameObjects.Image | null = null;
  private npcHalo: Phaser.GameObjects.Arc | null = null;
  private pulsingLights: PulsingLight[] = [];
  private creatures: AbyssalCreatureWisp[] = [];
  private bubbles: AnimatedBubble[] = [];
  private dynamicWaterList: DynamicWaterBody[] = [];
  private currentRibbons: CurrentRibbon[] = [];
  private waterfalls: WaterfallStream[] = [];
  private breakables: BreakableArchiveVisual[] = [];
  private activeFlags = new Set<string>();
  private phase = 0;

  constructor(private readonly scene: Phaser.Scene) {}

  private track<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.owned.push(obj);
    return obj;
  }

  private ensureProceduralTextures(): void {
    if (!this.scene.textures.exists(DA_WATER_GRAD_KEY)) {
      const tex = this.scene.textures.createCanvas(DA_WATER_GRAD_KEY, 64, 256);
      if (tex) {
        const ctx = tex.getContext();
        const grad = ctx.createLinearGradient(0, 0, 0, 256);
        grad.addColorStop(0, "rgba(14, 116, 144, 0.30)");
        grad.addColorStop(0.25, "rgba(8, 76, 112, 0.38)");
        grad.addColorStop(0.7, "rgba(4, 38, 68, 0.48)");
        grad.addColorStop(1, "rgba(2, 18, 38, 0.62)");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 64, 256);
        tex.refresh();
      }
    }

    if (!this.scene.textures.exists(DA_CAUSTIC_SHIMMER_KEY)) {
      const tex = this.scene.textures.createCanvas(DA_CAUSTIC_SHIMMER_KEY, 256, 128);
      if (tex) {
        const ctx = tex.getContext();
        ctx.clearRect(0, 0, 256, 128);
        ctx.strokeStyle = "rgba(103, 232, 249, 0.14)";
        ctx.lineWidth = 2;
        for (let row = 0; row < 4; row++) {
          ctx.beginPath();
          for (let x = 0; x <= 256; x += 8) {
            const y = 20 + row * 28 + Math.sin((x / 256) * Math.PI * 4 + row * 1.3) * 8;
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
        tex.refresh();
      }
    }

    if (!this.scene.textures.exists(DA_WAVE_CREST_KEY)) {
      const tex = this.scene.textures.createCanvas(DA_WAVE_CREST_KEY, 256, 18);
      if (tex) {
        const ctx = tex.getContext();
        ctx.clearRect(0, 0, 256, 18);
        const grad = ctx.createLinearGradient(0, 0, 0, 18);
        grad.addColorStop(0, "rgba(165, 243, 252, 0.72)");
        grad.addColorStop(0.4, "rgba(34, 211, 238, 0.38)");
        grad.addColorStop(1, "rgba(8, 51, 68, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(0, 18);
        for (let x = 0; x <= 256; x += 8) {
          const y = 6 + Math.sin((x / 256) * Math.PI * 4) * 2.8 + Math.cos((x / 256) * Math.PI * 8) * 1.2;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(256, 18);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = "rgba(207, 250, 254, 0.88)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let x = 0; x <= 256; x += 8) {
          const y = 6 + Math.sin((x / 256) * Math.PI * 4) * 2.8 + Math.cos((x / 256) * Math.PI * 8) * 1.2;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        tex.refresh();
      }
    }

    if (!this.scene.textures.exists(DA_CAUSTIC_RAY_KEY)) {
      const tex = this.scene.textures.createCanvas(DA_CAUSTIC_RAY_KEY, 192, 256);
      if (tex) {
        const ctx = tex.getContext();
        ctx.clearRect(0, 0, 192, 256);
        const grad = ctx.createLinearGradient(0, 0, 48, 256);
        grad.addColorStop(0, "rgba(103, 232, 249, 0.25)");
        grad.addColorStop(0.55, "rgba(56, 189, 248, 0.10)");
        grad.addColorStop(1, "rgba(12, 74, 110, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(36, 0);
        ctx.lineTo(116, 0);
        ctx.lineTo(176, 256);
        ctx.lineTo(18, 256);
        ctx.closePath();
        ctx.fill();
        tex.refresh();
      }
    }

    if (!this.scene.textures.exists(DA_CURRENT_CHEVRON_KEY)) {
      const tex = this.scene.textures.createCanvas(DA_CURRENT_CHEVRON_KEY, 64, 24);
      if (tex) {
        const ctx = tex.getContext();
        ctx.clearRect(0, 0, 64, 24);
        ctx.strokeStyle = "rgba(103, 232, 249, 0.65)";
        ctx.lineWidth = 2;
        ctx.lineCap = "round";
        for (const cx of [14, 46]) {
          ctx.beginPath();
          ctx.moveTo(cx - 8, 6);
          ctx.lineTo(cx, 12);
          ctx.lineTo(cx - 8, 18);
          ctx.stroke();
        }
        tex.refresh();
      }
    }

    if (!this.scene.textures.exists(DA_WATERFALL_KEY)) {
      const tex = this.scene.textures.createCanvas(DA_WATERFALL_KEY, 48, 128);
      if (tex) {
        const ctx = tex.getContext();
        ctx.clearRect(0, 0, 48, 128);
        const grad = ctx.createLinearGradient(0, 0, 48, 0);
        grad.addColorStop(0, "rgba(14, 116, 144, 0.08)");
        grad.addColorStop(0.25, "rgba(56, 189, 248, 0.42)");
        grad.addColorStop(0.5, "rgba(186, 230, 253, 0.56)");
        grad.addColorStop(0.75, "rgba(56, 189, 248, 0.42)");
        grad.addColorStop(1, "rgba(14, 116, 144, 0.08)");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 48, 128);

        ctx.strokeStyle = "rgba(224, 242, 254, 0.55)";
        ctx.lineWidth = 1.6;
        for (const sx of [10, 18, 24, 31, 38]) {
          ctx.beginPath();
          ctx.moveTo(sx, 0);
          ctx.lineTo(sx, 128);
          ctx.stroke();
        }
        tex.refresh();
      }
    }
  }

  build(blueprint: RoomBlueprint): void {
    registerDrownedArchivesAtlasFrames(this.scene);
    this.ensureProceduralTextures();

    const { worldWidth, worldHeight } = blueprint;

    // 1. Deep Ocean Navy Abyss Backdrop + 3 Seamless Hand-Painted Panoramic Murals
    this.track(
      this.scene.add
        .rectangle(worldWidth * 0.5, worldHeight * 0.5, worldWidth + 320, worldHeight + 320, 0x041324)
        .setDepth(-19)
    );

    const murals: Array<[string, number, number]> = [
      [DROWNED_ARCHIVES_ASSET_KEYS.MURAL_WEST, 760, 1720],
      [DROWNED_ARCHIVES_ASSET_KEYS.MURAL_CENTER, 2120, 1760],
      [DROWNED_ARCHIVES_ASSET_KEYS.MURAL_EAST, 3460, 1680],
    ];
    for (const [mKey, cx, mw] of murals) {
      if (this.scene.textures.exists(mKey)) {
        this.track(
          this.scene.add
            .image(cx, worldHeight * 0.5, mKey)
            .setDisplaySize(mw, worldHeight + 40)
            .setAlpha(0.94)
            .setDepth(-14)
        );
      }
    }

    // Subtle deep-ocean atmospheric gradient band near the abyss floor
    this.track(
      this.scene.add
        .rectangle(worldWidth * 0.5, worldHeight - 160, worldWidth, 340, 0x030e1c, 0.34)
        .setDepth(-9.5)
    );

    const archKey = DROWNED_ARCHIVES_ASSET_KEYS.ARCH;
    const stackKey = DROWNED_ARCHIVES_ASSET_KEYS.STACKS;
    const propKey = DROWNED_ARCHIVES_ASSET_KEYS.PROPS;
    const shopKey = DROWNED_ARCHIVES_ASSET_KEYS.SHOP;
    const vaultKey = DROWNED_ARCHIVES_ASSET_KEYS.ABYSSAL_VAULTS;
    const detailKey = DROWNED_ARCHIVES_ASSET_KEYS.DETAILS;

    // 2. Compact 6-Area Landmarks (aligned to 4200x1360)

    // AREA 1: The Forgotten Entrance (3340..4152)
    this.placeFrame(detailKey, "da_inscribed_column", 3920, 260, 118, 170, -2.4, 0.96, 0.5, 1);
    this.placeFrame(detailKey, "da_ruined_bookshelf", 3620, 410, 152, 168, -2.6, 0.96, 0.5, 1);
    this.placeFrame(propKey, "da_book_lectern", 3510, 410, 102, 120, 1.5, 1, 0.5, 1);

    // AREA 2: The Clockwork Library (2100..3340)
    if (this.scene.textures.exists(stackKey)) {
      this.astrolabeWheel = this.track(
        this.scene.add
          .image(2680, 310, stackKey, "da_astrolabe_backdrop")
          .setDisplaySize(600, 600)
          .setAlpha(0.92)
          .setDepth(-5.8)
      );
    }
    this.placeFrame(detailKey, "da_brass_clockwork", 2385, 310, 165, 165, -5.2, 0.95);
    this.placeFrame(detailKey, "da_brass_clockwork", 2975, 310, 165, 165, -5.2, 0.95);
    this.placeFrame(detailKey, "da_ruined_bookshelf", 3140, 440, 150, 164, -2.6, 0.95, 0.5, 1);
    this.placeFrame(detailKey, "da_scholar_desk", 2180, 440, 128, 106, 1.5, 0.95, 0.5, 1);

    // AREA 3: The Flooded Reading Hall (1060..2080)
    this.placeFrame(detailKey, "da_ruined_bookshelf", 1260, 380, 142, 156, -2.6, 0.95, 0.5, 1);
    this.placeFrame(detailKey, "da_ruined_bookshelf", 1800, 520, 146, 162, -2.6, 0.95, 0.5, 1);
    this.placeFrame(detailKey, "da_scholar_desk", 1600, 520, 128, 106, 1.5, 0.95, 0.5, 1);
    this.placeFrame(detailKey, "da_scholar_desk", 1380, 760, 128, 106, 1.5, 0.94, 0.5, 1);

    // AREA 4: The Siphon Chambers (1380..2540)
    this.placeFrame(archKey, "da_sluice_gate", 2420, 760, 210, 300, -3.8, 1, 0.5, 1);
    const wheelD1 = this.placeFrame(archKey, "da_waterwheel", 1980, 650, 220, 220, -3.6);
    if (wheelD1) this.waterwheelSprites.push(wheelD1);
    this.placeFrame(detailKey, "da_brass_clockwork", 1980, 650, 136, 136, -3.8, 0.9);

    // AREA 5: The Submerged Cathedral & Vault (2540..4152, Lower)
    this.placeFrame(detailKey, "da_mural_archway", 3100, 1260, 210, 225, -3.5, 0.94, 0.5, 1);
    this.placeFrame(detailKey, "da_inscribed_column", 2820, 1260, 120, 180, -3.0, 0.94, 0.5, 1);
    this.placeFrame(detailKey, "da_inscribed_column", 3480, 1260, 120, 180, -3.0, 0.94, 0.5, 1);
    this.placeFrame(vaultKey, "da_vault_statue_giant", 3660, 1260, 320, 440, -4.2, 0.94, 0.5, 1);
    this.placeFrame(vaultKey, "da_vault_treasure_chest", 4040, 1260, 156, 140, 1.8, 1, 0.5, 1);
    this.placeFrame(detailKey, "da_relic_display_case", 3910, 1260, 124, 128, 1.7, 0.96, 0.5, 1);
    this.placeFrame(propKey, "da_fish_silhouette_school", 2950, 1020, 300, 150, -2.5, 0.72);
    this.placeFrame(propKey, "da_fish_silhouette_school", 3600, 1110, 280, 140, -2.5, 0.68);
    for (const [vx, vy] of [
      [2740, 1260], [3380, 1260], [3860, 1260],
    ] as Array<[number, number]>) {
      this.placeFrame(vaultKey, "da_vault_abyssal_flora", vx, vy, 124, 138, 2.75, 0.94, 0.5, 1);
    }
    for (let i = 0; i < 6; i++) {
      const wx = 2700 + i * 240;
      const wy = 900 + (i % 3) * 110;
      const bell = this.track(
        this.scene.add
          .circle(wx, wy, 6 + (i % 3) * 2, i % 2 === 0 ? 0xc084fc : 0x5eead4, 0.58)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(6.25)
      );
      this.creatures.push({ bell, baseX: wx, baseY: wy, phase: i * 1.4 });
    }

    // AREA 6: Nereid's Archive Exchange & The Abyssal Vault Exit (48..1260)
    this.placeFrame(shopKey, "da_shop_pavilion", 920, 1120, 560, 475, -2.4, 1, 0.5, 1);
    this.placeFrame(detailKey, "da_ruined_bookshelf", 580, 1120, 156, 174, -2.2, 0.96, 0.5, 1);
    this.placeFrame(detailKey, "da_scholar_desk", 700, 1120, 122, 102, -1.8, 0.94, 0.5, 1);
    this.placeFrame(detailKey, "da_relic_display_case", 1160, 1120, 130, 134, -2.0, 0.96, 0.5, 1);
    this.placeFrame(detailKey, "da_mural_archway", 340, 1120, 195, 210, -3.2, 0.94, 0.5, 1);

    if (this.scene.textures.exists(shopKey)) {
      this.npcHalo = this.track(
        this.scene.add
          .circle(920, 1030, 74, 0xfbbf24, 0.16)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(-1.2)
      );
      this.npcKeeper = this.track(
        this.scene.add
          .image(920, 1122, shopKey, "da_shop_keeper")
          .setOrigin(0.5, 1)
          .setDisplaySize(136, 208)
          .setDepth(-0.8)
      );
      this.npcKeeper.setData("baseY", 1122);
    }
    for (const lx of [720, 920, 1120, 2180, 3860]) {
      const ly = lx < 1200 ? 920 : lx > 3400 ? 210 : 390;
      const glow = this.track(
        this.scene.add
          .circle(lx, ly, 46, 0xfde68a, 0.22)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(-1.1)
      );
      this.pulsingLights.push({ obj: glow, baseAlpha: 0.2, amp: 0.08, speed: 2.6, phase: lx * 0.01 });
    }

    // 3. Dramatic Underwater Light Shafts
    for (const [rx, ry, rw, rh] of [
      [3560, 80, 260, 400],
      [2680, 80, 320, 500],
      [3100, 560, 340, 580],
      [1580, 120, 260, 480],
    ] as Array<[number, number, number, number]>) {
      const ray = this.track(
        this.scene.add
          .image(rx, ry, DA_CAUSTIC_RAY_KEY)
          .setOrigin(0.5, 0)
          .setDisplaySize(rw, rh)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(0.28)
          .setDepth(-3.0)
      );
      this.pulsingLights.push({ obj: ray, baseAlpha: 0.24, amp: 0.09, speed: 1.0, phase: rx * 0.004 });
    }

    // 4. Hand-Crafted Ashlar Masonry & Brass Trim for All Colliders (baked to RenderTextures!)
    this.buildArchitecturalMasonry(blueprint);

    // 5. Climbable hanging roots + selective lanterns & coral hazards
    for (const cz of blueprint.climbZones) {
      this.placeFrame(propKey, "da_hanging_drape_roots", cz.x + cz.width * 0.5, cz.y, cz.width + 58, cz.height + 16, 2.9, 0.96, 0.5, 0);
    }

    for (const [bx, by] of [
      [3200, 440], [2180, 760], [2680, 1260], [1120, 1120], [500, 1120],
    ] as Array<[number, number]>) {
      this.placeFrame(propKey, "da_lantern_brazier", bx, by, 76, 84, 2.8, 1, 0.5, 1);
    }

    for (const hz of blueprint.hazards) {
      if (hz.kind === "spikes" || hz.kind === "thorns") {
        this.placeFrame(propKey, "da_coral_thorn_cluster", hz.x + hz.width * 0.5, hz.y + hz.height, hz.width + 20, 72, 6.8, 0.95, 0.5, 1);
      }
    }

    // 6. Breakable Archive Props
    this.createBreakableProps(blueprint.breakableProps ?? []);

    // 7. Depth-Graded Multi-Layer Water Bodies + Animated Caustics (Zero per-frame Graphics!)
    const currentZones = blueprint.currentZones ?? [];
    for (const wz of blueprint.waterZones) {
      const hasCurrent = currentZones.some(
        (cz) => cz.x < wz.x + wz.width && cz.x + cz.width > wz.x && cz.y < wz.y + wz.height && cz.y + cz.height > wz.y
      );
      const body = this.track(
        this.scene.add.image(wz.x, wz.y, DA_WATER_GRAD_KEY).setOrigin(0, 0).setDisplaySize(wz.width, wz.height).setDepth(5.8)
      );
      const caustic = this.track(
        this.scene.add.tileSprite(wz.x, wz.y, wz.width, wz.height, DA_CAUSTIC_SHIMMER_KEY).setOrigin(0, 0).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.35).setDepth(5.9)
      );
      const subCrest = this.track(
        this.scene.add.tileSprite(wz.x, wz.y + 3, wz.width, 18, DA_WAVE_CREST_KEY).setOrigin(0, 0.5).setAlpha(0.45).setTint(0x2dd4bf).setDepth(6.05)
      );
      const crest = this.track(
        this.scene.add.tileSprite(wz.x, wz.y, wz.width, 18, DA_WAVE_CREST_KEY).setOrigin(0, 0.5).setAlpha(0.88).setDepth(6.1)
      );
      this.dynamicWaterList.push({
        body,
        caustic,
        crest,
        subCrest,
        x: wz.x,
        y: wz.y,
        width: wz.width,
        height: wz.height,
        drainedFlagId: wz.drainedFlagId,
        drainedTopOffset: wz.drainedTopOffset ?? wz.height,
        oscillateMs: wz.oscillateMs,
        oscillateOffset: wz.oscillateOffset ?? 0,
        hasCurrent,
      });

      const bubbleCount = Math.min(14, Math.max(4, Math.floor(wz.width / 150)));
      for (let i = 0; i < bubbleCount; i++) {
        const bx = wz.x + ((i + 0.5) / bubbleCount) * wz.width;
        const dot = this.track(
          this.scene.add.circle(bx, wz.y + wz.height * 0.5, 2 + (i % 3), 0xa5f3fc, 0.52).setDepth(6.2)
        );
        this.bubbles.push({
          dot,
          baseX: bx,
          minY: wz.y + 10,
          maxY: wz.y + wz.height - 10,
          speed: 22 + (i % 4) * 8,
          phase: i * 1.15,
        });
      }
    }

    // 8. Directional Tidal Current Streams (TileSprites)
    for (const cz of currentZones) {
      const isVertical = Math.abs(cz.vy) > Math.abs(cz.vx);
      if (isVertical) {
        const tile = this.track(
          this.scene.add
            .tileSprite(cz.x + cz.width * 0.5, cz.y + cz.height * 0.5, cz.height, 28, DA_CURRENT_CHEVRON_KEY)
            .setRotation(cz.vy < 0 ? -Math.PI / 2 : Math.PI / 2)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setAlpha(0.55)
            .setDepth(6.35)
        );
        this.currentRibbons.push({ tile, x: cz.x + cz.width * 0.5, speed: 125, activeFlagId: cz.activeFlagId });
      } else {
        const tile = this.track(
          this.scene.add
            .tileSprite(cz.x + cz.width * 0.5, cz.y + cz.height * 0.5, cz.width, 28, DA_CURRENT_CHEVRON_KEY)
            .setFlipX(cz.vx < 0)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setAlpha(0.55)
            .setDepth(6.35)
        );
        this.currentRibbons.push({ tile, x: cz.x + cz.width * 0.5, speed: cz.vx < 0 ? -130 : 130, activeFlagId: cz.activeFlagId });
      }
    }

    // 9. Connected Hydraulic Waterfalls (source weir/spout -> destination pool)
    const waterfallSpecs: Array<[number, number, number, number, number]> = [
      // Entrance Weir (3300, 325) -> Cathedral Pool (890)
      [3308, 325, 26, 565, 190],
      // Aqueduct Spout (1112, 415) -> Reading Hall Pool (615)
      [1112, 415, 24, 200, 175],
      // Reading Hall Weir (2068, 615) -> Siphon Basin (865)
      [2068, 615, 24, 250, 180],
      // Siphon Culvert East Face (2558, 865) -> Submerged Cathedral (915)
      [2558, 865, 24, 52, 160],
    ];
    for (const [wx, wy, ww, wh, spd] of waterfallSpecs) {
      const tile = this.track(
        this.scene.add
          .tileSprite(wx, wy, ww, wh, DA_WATERFALL_KEY)
          .setOrigin(0.5, 0)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(0.75)
          .setDepth(5.7)
      );
      const splash = this.track(
        this.scene.add
          .ellipse(wx, wy + wh, ww + 22, 12, 0xbae6fd, 0.58)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(6.15)
      );
      this.waterfalls.push({ tile, splash, x: wx, speed: spd });
    }

    this.bakeStaticGraphicsToRenderTextures(worldWidth, worldHeight);
    (window as unknown as { __DA_SCENE__?: Phaser.Scene }).__DA_SCENE__ = this.scene;
  }

  private buildArchitecturalMasonry(blueprint: RoomBlueprint): void {
    const propKey = DROWNED_ARCHIVES_ASSET_KEYS.PROPS;
    const g = this.scene.add.graphics().setDepth(2.2);
    this.staticGraphicsToBake.push(g);

    const findSupportingFloorY = (cx: number, startY: number): number => {
      let bestY = blueprint.worldHeight - 100;
      for (const other of blueprint.colliders) {
        if (other.top > startY + 8 && cx >= other.left - 8 && cx <= other.left + other.width + 8) {
          if (other.top < bestY) bestY = other.top;
        }
      }
      return bestY;
    };

    // Draw structural support pillars & stone corbel brackets beneath elevated platforms
    for (const col of blueprint.colliders) {
      if (col.top >= 180 && col.top < 1100 && col.width >= 160 && col.height <= 70) {
        const baseBottom = col.top + col.height;
        const pillarXs =
          col.width >= 600
            ? [col.left + 80, col.left + col.width * 0.5, col.left + col.width - 80]
            : [col.left + 44, col.left + col.width - 44];
        for (const px of pillarXs) {
          const floorY = findSupportingFloorY(px, baseBottom);
          const span = floorY - baseBottom;
          if (span > 24 && span < 760) {
            g.fillStyle(0x071522, 0.92);
            g.fillRect(px - 14, baseBottom, 28, span);
            g.lineStyle(1.4, 0x1e4a66, 0.75);
            g.strokeRect(px - 14, baseBottom, 28, span);
            // Capital & base plinth
            g.fillStyle(0x0c2336, 0.96);
            g.fillRect(px - 20, baseBottom, 40, 14);
            g.fillRect(px - 20, floorY - 14, 40, 14);
            // Subtle brass band
            g.fillStyle(0xb48a3e, 0.55);
            g.fillRect(px - 16, baseBottom + 14, 32, 3);
          }
        }
      }
    }

    // Draw stone aqueduct spouts & culvert frames for waterfalls
    g.fillStyle(0x0b2033, 0.98);
    g.fillRect(1040, 397, 72, 18);
    g.lineStyle(1.6, 0x387494, 0.85);
    g.strokeRect(1040, 397, 72, 18);
    g.fillStyle(0xb48a3e, 0.72);
    g.fillRect(1096, 411, 24, 4);

    for (const [sx, sy] of [
      [3300, 315],
      [2060, 605],
      [2548, 855],
    ] as Array<[number, number]>) {
      g.fillStyle(0x0b2033, 0.98);
      g.fillRect(sx - 18, sy - 8, 36, 18);
      g.lineStyle(1.6, 0x387494, 0.85);
      g.strokeRect(sx - 18, sy - 8, 36, 18);
      g.fillStyle(0xb48a3e, 0.72);
      g.fillRect(sx - 14, sy + 6, 28, 4);
    }

    for (const col of blueprint.colliders) {
      g.fillStyle(0x091a29, 0.98);
      g.fillRect(col.left, col.top, col.width, col.height);

      g.lineStyle(1.2, 0x163850, 0.65);
      const rowH = 34;
      for (let ry = col.top + rowH; ry < col.top + col.height - 6; ry += rowH) {
        g.lineBetween(col.left + 2, ry, col.left + col.width - 2, ry);
      }
      const stepW = 64;
      for (let r = 0, ry = col.top; ry < col.top + col.height - 6; ry += rowH, r++) {
        const offset = (r % 2) * 32;
        const maxY = Math.min(ry + rowH, col.top + col.height);
        for (let rx = col.left + offset + 24; rx < col.left + col.width - 12; rx += stepW) {
          g.lineBetween(rx, ry, rx, maxY);
        }
      }

      g.lineStyle(1.8, 0x2a6280, 0.8);
      g.strokeRect(col.left, col.top, col.width, col.height);

      if (col.width >= 100 && col.height <= 90) {
        g.fillStyle(0xb48a3e, 0.72);
        g.fillCircle(col.left + 8, col.top + 8, 2.4);
        g.fillCircle(col.left + col.width - 8, col.top + 8, 2.4);
      }

      if (col.mossyTop && col.width >= 80 && this.scene.textures.exists(propKey)) {
        const segs = Math.max(1, Math.round(col.width / 260));
        const segW = col.width / segs;
        for (let i = 0; i < segs; i++) {
          const mx = col.left + (i + 0.5) * segW;
          const isBuried = blueprint.colliders.some(
            (other) =>
              other !== col &&
              other.left <= mx &&
              other.left + other.width >= mx &&
              other.top < col.top &&
              other.top + other.height >= col.top - 4
          );
          if (isBuried) continue;
          this.placeFrame(
            propKey,
            "da_moss_platform",
            mx,
            col.top - 10,
            segW + 18,
            Math.min(72, Math.max(44, col.height + 16)),
            2.6,
            0.92,
            0.5,
            0.22
          );
        }
      }
    }
  }

  private createBreakableProps(props: ShopBreakablePropSpec[]): void {
    for (const p of props) {
      const container = this.track(this.scene.add.container(p.x, p.y).setDepth(3.1));
      const texKey =
        p.kind === "crate"
          ? "shop_prop_crate_wooden"
          : p.kind === "relic_urn"
          ? "shop_prop_relic_urn"
          : "shop_prop_jar_ceramic";
      if (this.scene.textures.exists(texKey)) {
        container.add(
          this.scene.add.image(0, 0, texKey).setOrigin(0.5, 1).setDisplaySize(p.width + 8, p.height + 8).setTint(0x93c5fd)
        );
      } else {
        const gfx = this.scene.add.graphics();
        gfx.fillStyle(p.kind === "crate" ? 0x5c4028 : 0x26596e, 1);
        gfx.fillRoundedRect(-p.width * 0.5, -p.height, p.width, p.height, 4);
        gfx.lineStyle(1.5, 0xd4a853, 0.85);
        gfx.strokeRoundedRect(-p.width * 0.5, -p.height, p.width, p.height, 4);
        container.add(gfx);
      }
      this.breakables.push({ id: p.id, container, x: p.x, y: p.y, broken: false });
    }
  }

  syncBreakableProps(brokenFlags: ReadonlySet<string>): void {
    for (const b of this.breakables) {
      const isBroken = brokenFlags.has(`broken_prop:${b.id}`);
      if (isBroken !== b.broken) {
        b.broken = isBroken;
        b.container.setVisible(!isBroken);
      }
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
          this.scene.add.renderTexture(cx, 0, w, worldHeight).setOrigin(0, 0).setDepth(depth)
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
    this.syncBreakableProps(this.activeFlags);
  }

  update(
    deltaMs: number,
    _currentZones?: RoomBlueprint["currentZones"],
    simTimeMs = 0
  ): void {
    const dt = Math.min(deltaMs, 50) / 1000;
    this.phase += dt;

    const cam = this.scene.cameras.main;
    const viewL = cam.scrollX - 280;
    const viewR = cam.scrollX + cam.width + 280;

    if (this.astrolabeWheel && this.astrolabeWheel.x + 360 >= viewL && this.astrolabeWheel.x - 360 <= viewR) {
      this.astrolabeWheel.rotation += dt * 0.14;
    }
    if (this.observatoryWheel && this.observatoryWheel.x + 260 >= viewL && this.observatoryWheel.x - 260 <= viewR) {
      this.observatoryWheel.rotation -= dt * 0.18;
    }
    for (let i = 0; i < this.waterwheelSprites.length; i++) {
      const ws = this.waterwheelSprites[i];
      if (ws.x + 150 >= viewL && ws.x - 150 <= viewR) {
        ws.rotation += dt * (i % 2 === 0 ? 0.52 : -0.45);
      }
    }
    for (const c of this.creatures) {
      if (c.baseX < viewL || c.baseX > viewR) continue;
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
    for (const pl of this.pulsingLights) {
      if (pl.obj.x + 200 < viewL || pl.obj.x - 200 > viewR) continue;
      pl.obj.setAlpha(pl.baseAlpha + Math.sin(this.phase * pl.speed + pl.phase) * pl.amp);
    }

    // Dynamic water zones (gradient volume + caustics + dual TileSprite waves)
    for (const wz of this.dynamicWaterList) {
      const drained = Boolean(wz.drainedFlagId && this.activeFlags.has(wz.drainedFlagId));
      let topOffset = drained ? wz.drainedTopOffset : 0;
      if (wz.oscillateMs && wz.oscillateOffset) {
        const wave = 0.5 - 0.5 * Math.cos((simTimeMs / wz.oscillateMs) * Math.PI * 2);
        topOffset += wz.oscillateOffset * wave;
      }
      const topY = wz.y + topOffset;
      const curH = Math.max(0, wz.height - topOffset);
      const vis = curH > 4;
      wz.body.setVisible(vis);
      wz.caustic.setVisible(vis);
      wz.crest.setVisible(vis);
      wz.subCrest.setVisible(vis);
      if (!vis) continue;

      wz.body.setPosition(wz.x, topY).setDisplaySize(wz.width, curH);
      wz.caustic.setPosition(wz.x, topY).setSize(wz.width, curH);
      wz.crest.setPosition(wz.x, topY);
      wz.subCrest.setPosition(wz.x, topY + 3);
      if (wz.x + wz.width >= viewL && wz.x <= viewR) {
        const waveSpd = wz.hasCurrent ? 58 : 26;
        wz.crest.tilePositionX -= dt * waveSpd;
        wz.subCrest.tilePositionX += dt * (waveSpd * 0.65);
        wz.caustic.tilePositionX += dt * 16;
        wz.caustic.tilePositionY += dt * 6;
      }
    }

    for (const b of this.bubbles) {
      if (b.baseX < viewL || b.baseX > viewR) continue;
      const span = Math.max(24, b.maxY - b.minY);
      const frac = ((this.phase * b.speed + b.phase * 40) % span) / span;
      b.dot.setPosition(
        b.baseX + Math.sin(this.phase * 2.6 + b.phase) * 5,
        b.maxY - frac * span
      );
    }

    for (const cr of this.currentRibbons) {
      const active = !cr.activeFlagId || this.activeFlags.has(cr.activeFlagId);
      cr.tile.setVisible(active);
      if (active && cr.x + 400 >= viewL && cr.x - 400 <= viewR) {
        cr.tile.tilePositionX -= dt * Math.abs(cr.speed);
      }
    }

    for (const wf of this.waterfalls) {
      if (wf.x + 120 >= viewL && wf.x - 120 <= viewR) {
        wf.tile.tilePositionY -= dt * wf.speed;
        wf.splash.setAlpha(0.45 + 0.2 * Math.sin(this.phase * 5.2 + wf.x));
      }
    }
  }

  destroy(): void {
    const win = window as unknown as { __DA_SCENE__?: Phaser.Scene };
    if (win.__DA_SCENE__ === this.scene) {
      delete win.__DA_SCENE__;
    }
    for (const obj of this.owned) {
      obj.destroy();
    }
    this.owned.length = 0;
    this.staticGraphicsToBake.length = 0;
    this.astrolabeWheel = null;
    this.observatoryWheel = null;
    this.waterwheelSprites.length = 0;
    this.npcKeeper = null;
    this.npcHalo = null;
    this.pulsingLights.length = 0;
    this.creatures.length = 0;
    this.bubbles.length = 0;
    this.dynamicWaterList.length = 0;
    this.currentRibbons.length = 0;
    this.waterfalls.length = 0;
    this.breakables.length = 0;
  }
}
