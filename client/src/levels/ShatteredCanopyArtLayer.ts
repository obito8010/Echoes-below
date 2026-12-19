import Phaser from "phaser";
import type { RoomBlueprint } from "./LevelTypes";
import type { WorldSnapshot } from "../network/GameplaySync";
import {
  SHATTERED_CANOPY_ASSET_KEYS,
  registerShatteredCanopyAtlasFrames,
} from "./ShatteredCanopyAssetManifest";

type DriftingPetal = {
  dot: Phaser.GameObjects.Arc;
  baseX: number;
  baseY: number;
  radius: number;
  speed: number;
  phase: number;
};

type WaterfallRibbon = {
  crest: Phaser.GameObjects.Image;
  shimmerGfx: Phaser.GameObjects.Graphics;
  x: number;
  topY: number;
  height: number;
  phase: number;
};

/**
 * Hand-painted layered environment renderer for 06 • THE SHATTERED CANOPY:
 * - Twilight crimson-violet forest sky & Gothic ruin parallax silhouettes
 * - Towering World-Tree behind the Split Eclipse Arch & glowing circular Rune Plinth Arena
 * - Cyan entrance portal (west), warm amber-golden completion portal (east)
 * - Floating ruined stone islands, crimson canopy foliage boughs, amethyst crystal clusters
 * - Cascading arena & approach waterfalls with abyssal mist pools and drifting crimson embers
 *
 * Environment-only renderer: contains zero boss characters, boss sprites, or boss AI.
 */
export class ShatteredCanopyArtLayer {
  private readonly owned: Phaser.GameObjects.GameObject[] = [];
  private eclipseAura: Phaser.GameObjects.Arc | null = null;
  private eclipseRingAura: Phaser.GameObjects.Arc | null = null;
  private arenaRunesGlow: Phaser.GameObjects.Ellipse | null = null;
  private waterfallRibbons: WaterfallRibbon[] = [];
  private petals: DriftingPetal[] = [];
  private lightRays: Phaser.GameObjects.Rectangle[] = [];
  private poolSurfaceGfx: Phaser.GameObjects.Graphics | null = null;
  private activeFlags = new Set<string>();
  private echoBridgeSprites: Array<{ flagId: string; img: Phaser.GameObjects.Image }> = [];
  private phase = 0;

  constructor(private readonly scene: Phaser.Scene) {}

  private track<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.owned.push(obj);
    return obj;
  }

  build(blueprint: RoomBlueprint): void {
    registerShatteredCanopyAtlasFrames(this.scene);

    const { worldWidth, worldHeight } = blueprint;
    const centerKey = SHATTERED_CANOPY_ASSET_KEYS.CENTERPIECE;
    const archKey = SHATTERED_CANOPY_ASSET_KEYS.ARCH;
    const propKey = SHATTERED_CANOPY_ASSET_KEYS.PROPS;

    // 1. Deep Twilight Indigo-Plum Sky & Abyss Mist
    this.track(
      this.scene.add
        .rectangle(worldWidth * 0.5, worldHeight * 0.5, worldWidth + 320, worldHeight + 320, 0x090514)
        .setDepth(-20)
    );

    if (this.scene.textures.exists(SHATTERED_CANOPY_ASSET_KEYS.BG_FAR)) {
      this.track(
        this.scene.add
          .tileSprite(0, 0, worldWidth, Math.min(worldHeight, 1280), SHATTERED_CANOPY_ASSET_KEYS.BG_FAR)
          .setOrigin(0, 0)
          .setScrollFactor(0.42, 0.72)
          .setAlpha(0.95)
          .setDepth(-16)
      );
    }

    // Subtle abyssal mist gradient near lower chasm floor
    const mistGfx = this.track(this.scene.add.graphics().setDepth(-14));
    mistGfx.fillGradientStyle(0x160b29, 0x160b29, 0x06030c, 0x06030c, 0.0, 0.0, 0.88, 0.88);
    mistGfx.fillRect(0, worldHeight - 460, worldWidth, 460);

    // Volumetric pale-lavender & rose forest rays slanting across the sanctuary
    const rayConfigs = [
      { x: 950, w: 120, angle: 16, color: 0xc084fc, alpha: 0.07 },
      { x: 2450, w: 150, angle: 13, color: 0xf472b6, alpha: 0.08 },
      { x: 3300, w: 220, angle: 4, color: 0xfda4af, alpha: 0.11 },
      { x: 4120, w: 150, angle: -13, color: 0xc084fc, alpha: 0.08 },
      { x: 5620, w: 130, angle: -15, color: 0xfbbf24, alpha: 0.07 },
    ];
    for (const rc of rayConfigs) {
      const ray = this.track(
        this.scene.add
          .rectangle(rc.x, 480, rc.w, 1240, rc.color, rc.alpha)
          .setAngle(rc.angle)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(-13)
      );
      this.lightRays.push(ray);
    }

    // 2. Central Boss Sanctuary Centerpiece (x = 3,300, Arena Deck y = 880) — ENVIRONMENT ONLY
    const hasCenter = this.scene.textures.exists(centerKey);
    if (hasCenter) {
      this.track(
        this.scene.add
          .image(3300, 960, centerKey, "sc_world_tree_canopy")
          .setOrigin(0.5, 1)
          .setDisplaySize(1460, 1260)
          .setAlpha(0.95)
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

      this.track(
        this.scene.add
          .image(3300, 886, centerKey, "sc_eclipse_arch")
          .setOrigin(0.5, 1)
          .setDisplaySize(860, 820)
          .setDepth(-9)
      );

      // Painted circular Rune Battlefield Plinth spanning center arena deck (y = 880)
      this.track(
        this.scene.add
          .image(3300, 838, centerKey, "sc_arena_rune_floor")
          .setOrigin(0.5, 0)
          .setDisplaySize(1020, 320)
          .setDepth(-2.4)
      );
      this.arenaRunesGlow = this.track(
        this.scene.add
          .ellipse(3300, 886, 760, 58, 0xf472b6, 0.14)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(-1.8)
      );
    }

    // 3. Portals, Colonnades, Stairs, Banners & Monumental Arches
    const hasArch = this.scene.textures.exists(archKey);
    const hasProps = this.scene.textures.exists(propKey);

    if (hasArch) {
      // Colossal Gothic Colonnades behind approach, wings & east sanctum
      const colonnades = [
        { x: 540, y: 760, w: 460, h: 460, flip: false, depth: -7 },
        { x: 1120, y: 690, w: 420, h: 420, flip: true, depth: -7 },
        { x: 2040, y: 880, w: 480, h: 480, flip: false, depth: -7 },
        { x: 4560, y: 880, w: 480, h: 480, flip: true, depth: -7 },
        { x: 5860, y: 760, w: 460, h: 460, flip: false, depth: -7 },
      ];
      for (const c of colonnades) {
        this.track(
          this.scene.add
            .image(c.x, c.y, archKey, "sc_gothic_colonnade")
            .setOrigin(0.5, 1)
            .setDisplaySize(c.w, c.h)
            .setFlipX(c.flip)
            .setAlpha(0.92)
            .setDepth(c.depth)
        );
      }

      // Left Entry Cyan Portal (back_portal -> room_05 at x=190, y=760)
      this.track(
        this.scene.add
          .image(190, 770, archKey, "sc_portal_cyan")
          .setOrigin(0.5, 1)
          .setDisplaySize(290, 355)
          .setDepth(-4)
      );

      // Right Completion Golden Portal (exit_portal -> room_07 at x=6545, y=760)
      this.track(
        this.scene.add
          .image(6545, 770, archKey, "sc_portal_golden")
          .setOrigin(0.5, 1)
          .setDisplaySize(300, 365)
          .setDepth(-4)
      );

      // Ruined staircases leading into Broken Path and Golden Completion Gate
      this.track(
        this.scene.add
          .image(660, 888, archKey, "sc_ruined_staircase")
          .setOrigin(0.5, 1)
          .setDisplaySize(340, 210)
          .setFlipX(true)
          .setDepth(-3.6)
      );
      this.track(
        this.scene.add
          .image(1990, 886, archKey, "sc_ruined_staircase")
          .setOrigin(0.5, 1)
          .setDisplaySize(300, 185)
          .setFlipX(true)
          .setDepth(-3.4)
      );
      this.track(
        this.scene.add
          .image(4620, 886, archKey, "sc_ruined_staircase")
          .setOrigin(0.5, 1)
          .setDisplaySize(300, 185)
          .setDepth(-3.4)
      );
      this.track(
        this.scene.add
          .image(6090, 868, archKey, "sc_ruined_staircase")
          .setOrigin(0.5, 1)
          .setDisplaySize(360, 220)
          .setDepth(-3.6)
      );

      // Twin Violet & Gold Royal Banners flanking the Eclipse Arch cleanly visible inside the central frame
      this.track(
        this.scene.add
          .image(2815, 595, archKey, "sc_banner_canopy")
          .setOrigin(0.5, 0)
          .setDisplaySize(130, 285)
          .setDepth(-6)
      );
      this.track(
        this.scene.add
          .image(3785, 595, archKey, "sc_banner_canopy")
          .setOrigin(0.5, 0)
          .setDisplaySize(130, 285)
          .setDepth(-6)
      );

      // Broken pillars framing approach & lower crypts
      for (const px of [380, 1520, 2280, 4320, 5040, 6280]) {
        this.track(
          this.scene.add
            .image(px, px === 1520 || px === 5040 ? 1160 : 880, archKey, "sc_broken_pillar")
            .setOrigin(0.5, 1)
            .setDisplaySize(130, 240)
            .setAlpha(0.86)
            .setDepth(-5.5)
        );
      }

      // Crimson canopy ceiling boughs framing upper rim across the stage
      for (let bx = 260; bx < worldWidth - 200; bx += 760) {
        const isFlip = Math.floor(bx / 760) % 2 === 1;
        this.track(
          this.scene.add
            .image(bx, 18, archKey, "sc_canopy_bough_left")
            .setOrigin(0.5, 0)
            .setDisplaySize(720, 310)
            .setFlipX(isFlip)
            .setAlpha(0.95)
            .setDepth(4.5)
        );
      }
    }

    // 4. Waterfalls pouring off entrance cliff, grand arena flanks & east sanctum
    if (hasArch) {
      const wfSpecs = [
        { x: 745, topY: 874, h: 490 },
        { x: 2150, topY: 878, h: 520 },
        { x: 2840, topY: 888, h: 480 },
        { x: 3760, topY: 888, h: 480 },
        { x: 4090, topY: 878, h: 520 },
        { x: 4450, topY: 878, h: 520 },
        { x: 5470, topY: 874, h: 490 },
      ];
      for (let i = 0; i < wfSpecs.length; i++) {
        const wf = wfSpecs[i];
        const crest = this.track(
          this.scene.add
            .image(wf.x, wf.topY, archKey, "sc_waterfall_crest")
            .setOrigin(0.5, 0)
            .setDisplaySize(160, wf.h)
            .setAlpha(0.82)
            .setDepth(-4.5)
        );
        const shimmerGfx = this.track(this.scene.add.graphics().setDepth(-4.2));
        this.waterfallRibbons.push({
          crest,
          shimmerGfx,
          x: wf.x,
          topY: wf.topY,
          height: wf.h,
          phase: i * 1.15,
        });
      }
    }

    // 5. Render hand-painted stone caps, floating island plinths, and misty craggy cliff skirts
    const stoneGfx = this.track(this.scene.add.graphics().setDepth(-3.1));
    for (const c of blueprint.colliders) {
      if (c.top <= 90 || c.height >= 400 || c.width <= 90) {
        if (c.top >= 700) {
          // Tall entrance/exit sanctuary cliff terraces: tapered rocky skirt fading into mist + stone buttress piers
          stoneGfx.fillGradientStyle(0x1b122b, 0x1b122b, 0x0b0616, 0x0b0616, 0.94, 0.94, 0.0, 0.0);
          stoneGfx.fillRect(c.left, c.top + 8, c.width, Math.min(280, c.height - 8));
          if (hasArch) {
            for (let px = c.left + 80; px < c.left + c.width - 40; px += 190) {
              this.track(
                this.scene.add
                  .image(px, c.top + 18, archKey, "sc_broken_pillar")
                  .setOrigin(0.5, 0)
                  .setDisplaySize(120, Math.min(360, c.height - 20))
                  .setFlipY(true)
                  .setAlpha(0.65)
                  .setDepth(-3.2)
              );
            }
          }
          if (hasProps) {
            const capSegW = 300;
            const count = Math.max(1, Math.ceil(c.width / capSegW));
            const tileW = c.width / count;
            for (let i = 0; i < count; i++) {
              this.track(
                this.scene.add
                  .image(c.left + tileW * (i + 0.5), c.top + 10, propKey, "sc_platform_crimson_stone")
                  .setOrigin(0.5, 0.5)
                  .setDisplaySize(tileW + 24, 72)
                  .setFlipX(i % 2 === 1)
                  .setDepth(-2.5)
              );
            }
          }
          continue;
        }
        // Vault ceiling / outer side bounds: subtle dark forest silhouette border
        stoneGfx.fillStyle(0x0b0616, 0.85);
        stoneGfx.fillRect(c.left, c.top, c.width, c.height);
        continue;
      }

      const isFloatingIsland =
        c.width <= 340 && c.height <= 46 && c.top < 860 && c.left > 780 && c.left < 5900;

      if (hasArch && isFloatingIsland) {
        this.track(
          this.scene.add
            .image(c.left + c.width * 0.5, c.top - 10, archKey, "sc_floating_island_ruin")
            .setOrigin(0.5, 0)
            .setDisplaySize(Math.max(c.width + 36, 190), Math.max(c.height + 115, 145))
            .setDepth(-2.6)
        );
      } else {
        // Tapered obsidian stone skirt fading gently instead of harsh solid box
        const skirtH = Math.min(180, Math.max(24, c.height - 8));
        stoneGfx.fillGradientStyle(0x1b122b, 0x1b122b, 0x0b0616, 0x0b0616, 0.92, 0.92, 0.08, 0.08);
        stoneGfx.fillRect(c.left + 4, c.top + 8, Math.max(16, c.width - 8), skirtH);
        stoneGfx.lineStyle(1.5, 0x4c2874, 0.38);
        stoneGfx.strokeRect(c.left + 4, c.top + 8, Math.max(16, c.width - 8), Math.min(skirtH, 72));

        if (hasProps) {
          // Tile hand-painted stone edge cap smoothly along top
          const capSegW = 300;
          const count = Math.max(1, Math.ceil(c.width / capSegW));
          const tileW = c.width / count;
          for (let i = 0; i < count; i++) {
            this.track(
              this.scene.add
                .image(c.left + tileW * (i + 0.5), c.top + 10, propKey, "sc_platform_crimson_stone")
                .setOrigin(0.5, 0.5)
                .setDisplaySize(tileW + 24, 72)
                .setFlipX(i % 2 === 1)
                .setDepth(-2.5)
            );
          }
        }
      }
    }

    // Render falling / crumbling platforms visually matching floating island pedestals
    if (hasProps && blueprint.fallingPlatforms) {
      for (const fp of blueprint.fallingPlatforms) {
        this.track(
          this.scene.add
            .image(fp.x + fp.width * 0.5, fp.y - 6, propKey, "sc_arena_plinth_pedestal")
            .setOrigin(0.5, 0)
            .setDisplaySize(fp.width + 24, 128)
            .setAlpha(0.55)
            .setTint(0xf472b6)
            .setDepth(-3.5)
        );
      }
    }

    // 6. Grounded climbable crimson vines aligned precisely to blueprint.climbZones
    if (hasProps) {
      for (const cz of blueprint.climbZones) {
        const cx = cz.x + cz.width * 0.5;
        this.track(
          this.scene.add
            .image(cx, cz.y - 12, propKey, "sc_hanging_roots_long")
            .setOrigin(0.5, 0)
            .setDisplaySize(Math.max(96, cz.width + 38), cz.height + 34)
            .setAlpha(0.95)
            .setDepth(-2.2)
        );
      }
    }

    // 7. Amethyst Crystal Clusters, Flora & Corrupted Thorn Hazards
    if (hasProps) {
      const crystalSpots = [
        { x: 430, y: 760, scale: 0.36 },
        { x: 1180, y: 1210, scale: 0.38 },
        { x: 2150, y: 880, scale: 0.42 },
        { x: 2740, y: 880, scale: 0.34 },
        { x: 3860, y: 880, scale: 0.34 },
        { x: 4440, y: 880, scale: 0.42 },
        { x: 5180, y: 1210, scale: 0.38 },
        { x: 6320, y: 760, scale: 0.36 },
      ];
      for (const cs of crystalSpots) {
        this.track(
          this.scene.add
            .image(cs.x, cs.y + 8, propKey, "sc_amethyst_cluster")
            .setOrigin(0.5, 1)
            .setScale(cs.scale)
            .setDepth(-2.1)
        );
      }

      for (const hz of blueprint.hazards) {
        const count = Math.max(1, Math.round(hz.width / 170));
        const segW = hz.width / count;
        for (let i = 0; i < count; i++) {
          this.track(
            this.scene.add
              .image(hz.x + segW * (i + 0.5), hz.y + hz.height + 4, propKey, "sc_corrupted_root_thorns")
              .setOrigin(0.5, 1)
              .setDisplaySize(segW + 18, Math.max(76, hz.height + 34))
              .setDepth(-1.5)
          );
        }
      }

      // Echo bridge stone art overlays aligned cleanly to echo_bridge shortcutWalls
      for (const sw of blueprint.shortcutWalls ?? []) {
        if (sw.kind !== "echo_bridge") continue;
        const img = this.track(
          this.scene.add
            .image(sw.x, sw.y + sw.height * 0.5, propKey, "sc_echo_bridge_stone")
            .setOrigin(0.5, 0.5)
            .setDisplaySize(sw.width + 26, Math.max(58, sw.height + 24))
            .setAlpha(0.18)
            .setDepth(-1.2)
        );
        this.echoBridgeSprites.push({ flagId: sw.flagId, img });
      }
    }

    // 8. Water surfaces & shimmering reflections over lower pools
    if (blueprint.waterZones.length > 0) {
      const wg = this.track(this.scene.add.graphics().setDepth(-3.5));
      for (const wz of blueprint.waterZones) {
        wg.fillGradientStyle(0x164e63, 0x164e63, 0x082f49, 0x082f49, 0.48, 0.48, 0.85, 0.85);
        wg.fillRect(wz.x, wz.y, wz.width, wz.height);
      }
      this.poolSurfaceGfx = this.track(this.scene.add.graphics().setDepth(-1.1));
    }

    // 9. Atmospheric drifting crimson petals & violet Echo embers
    for (let i = 0; i < 64; i++) {
      const bx = ((i * 217) % (worldWidth - 220)) + 110;
      const by = 140 + ((i * 139) % (worldHeight - 360));
      const isCrimson = i % 3 !== 0;
      const dot = this.track(
        this.scene.add
          .circle(bx, by, isCrimson ? 3.2 : 2.6, isCrimson ? 0xfb7185 : 0xd8b4fe, 0.52)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(5)
      );
      this.petals.push({
        dot,
        baseX: bx,
        baseY: by,
        radius: 16 + (i % 4) * 9,
        speed: 0.42 + (i % 5) * 0.14,
        phase: i * 0.58,
      });
    }
  }

  applySnapshot(snapshot: WorldSnapshot): void {
    const ws = snapshot.worldState;
    if (!ws) return;
    this.activeFlags.clear();
    for (const f of ws.activatedLevers) this.activeFlags.add(f);
    for (const f of ws.openedShortcuts) this.activeFlags.add(f);
    for (const f of ws.unlockedPassages) this.activeFlags.add(f);

    for (const eb of this.echoBridgeSprites) {
      const active = this.activeFlags.has(eb.flagId);
      eb.img.setAlpha(active ? 0.94 : 0.18);
    }
  }

  update(deltaMs: number, waterZones?: RoomBlueprint["waterZones"]): void {
    this.phase += deltaMs * 0.001;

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

    for (let i = 0; i < this.lightRays.length; i++) {
      const ray = this.lightRays[i];
      ray.setAlpha(0.065 + Math.sin(this.phase * 0.7 + i) * 0.025);
    }

    for (const p of this.petals) {
      p.dot.setPosition(
        p.baseX + Math.sin(this.phase * p.speed + p.phase) * p.radius * 1.4,
        p.baseY + Math.cos(this.phase * p.speed * 0.8 + p.phase) * p.radius
      );
    }

    for (const wf of this.waterfallRibbons) {
      wf.crest.setAlpha(0.76 + Math.sin(this.phase * 3.1 + wf.phase) * 0.08);
      const g = wf.shimmerGfx;
      g.clear();
      g.lineStyle(2, 0xbae6fd, 0.38);
      for (let s = 0; s < 3; s++) {
        const prog = ((this.phase * 185 + s * 140 + wf.phase * 60) % (wf.height - 40));
        const sx = wf.x - 36 + s * 36;
        g.beginPath();
        g.moveTo(sx, wf.topY + 24 + prog);
        g.lineTo(sx, Math.min(wf.topY + wf.height, wf.topY + 72 + prog));
        g.strokePath();
      }
    }

    if (this.poolSurfaceGfx && waterZones && waterZones.length > 0) {
      const g = this.poolSurfaceGfx;
      g.clear();
      g.lineStyle(2, 0x67e8f9, 0.56);
      for (const wz of waterZones) {
        g.beginPath();
        for (let wx = wz.x; wx <= wz.x + wz.width; wx += 28) {
          const wy = wz.y + Math.sin(this.phase * 2.7 + wx * 0.04) * 3;
          if (wx === wz.x) g.moveTo(wx, wy);
          else g.lineTo(wx, wy);
        }
        g.strokePath();
      }
    }
  }

  destroy(): void {
    for (const obj of this.owned) {
      obj.destroy();
    }
    this.owned.length = 0;
    this.waterfallRibbons.length = 0;
    this.petals.length = 0;
    this.lightRays.length = 0;
    this.echoBridgeSprites.length = 0;
    this.eclipseAura = null;
    this.eclipseRingAura = null;
    this.arenaRunesGlow = null;
    this.poolSurfaceGfx = null;
  }
}
