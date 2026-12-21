import Phaser from "phaser";
import { SHELTER_ASSET_KEYS } from "./ShelterAssetManifest";
import { FinneasNpcView, type FinneasReactionKind } from "../shop/FinneasNpcView";
import type { ShopBreakablePropSpec } from "./LevelTypes";

type ShopBlockInput = {
  left: number;
  top: number;
  width: number;
  height: number;
  role?: string;
};

type GlowPulseRig = {
  sprite: Phaser.GameObjects.Image;
  baseAlpha: number;
  baseScale: number;
  phase: number;
  speed: number;
};

type SporeMote = {
  sprite: Phaser.GameObjects.Image;
  baseX: number;
  baseY: number;
  baseAlpha: number;
  driftX: number;
  riseSpeed: number;
  phase: number;
};

const SHOP_RADIAL_GLOW_KEY = "sh-shop-radial-glow-soft";
const SHOP_SOFT_SPORE_KEY = "sh-shop-soft-spore";

/**
 * Hand-painted atmospheric interior renderer for `room_02_shop`
 * ("Rootbound Curios"). Integrates the painted interior artwork seamlessly with
 * gameplay colliders, soft multi-stop radial lantern/hearth flickers (zero hard
 * circle borders), grounded rustic timber shelf supports, and Bramble the Collector.
 */
export class ShopArtLayer {
  private readonly objects: Phaser.GameObjects.GameObject[] = [];
  private readonly glowPulses: GlowPulseRig[] = [];
  private readonly spores: SporeMote[] = [];
  private readonly breakableVisuals = new Map<
    string,
    { container: Phaser.GameObjects.Container; kind: ShopBreakablePropSpec["kind"]; x: number; y: number; broken: boolean }
  >();
  private finneasNpc: FinneasNpcView | null = null;
  private portalGlow: Phaser.GameObjects.Image | null = null;
  private elapsedMs = 0;

  constructor(private readonly scene: Phaser.Scene) {}

  build(
    worldWidth: number,
    worldHeight: number,
    blocks: ShopBlockInput[],
    npcPos: { x: number; y: number },
    breakableProps: ShopBreakablePropSpec[] = []
  ): void {
    this.destroy();
    this.ensureSoftGlowTextures();

    // 1. Hand-painted Rootbound Curios interior backdrop
    if (this.scene.textures.exists(SHELTER_ASSET_KEYS.SHOP_INTERIOR)) {
      this.track(
        this.scene.add
          .image(worldWidth * 0.5, worldHeight * 0.5, SHELTER_ASSET_KEYS.SHOP_INTERIOR)
          .setDisplaySize(worldWidth + 28, worldHeight + 18)
          .setDepth(-16)
          .setTint(0xf5efe6)
      );
    } else if (this.scene.textures.exists(SHELTER_ASSET_KEYS.SAFE_ROOM)) {
      this.track(
        this.scene.add
          .image(worldWidth * 0.5, worldHeight * 0.5, SHELTER_ASSET_KEYS.SAFE_ROOM)
          .setDisplaySize(worldWidth + 24, worldHeight + 16)
          .setDepth(-16)
          .setTint(0xdccbb2)
      );
    }

    // 2. Subtle smooth radial hearth & painted-lantern light pools (zero hard circular orbs)
    this.createAmbientLighting(worldWidth, worldHeight);

    // 3. Grounded walkable floor + timber-braced elevated loft matching colliders
    this.createWalkableArchitecture(worldWidth, worldHeight, blocks);

    // 4. Soft teal exit shimmer tucked cleanly inside the painted stone archway (x = 135)
    this.createExitPortalCue(140, 515);

    // 5. Subtle mossy foliage, grounded breakable props & right-hand counter foreground occlusion
    this.createCuriosAndFoliage(worldWidth);
    this.createBreakableProps(breakableProps);
    this.createCounterForeground();

    // 6. Finneas the Rootmonger NPC (standing behind counter or seated on stump)
    this.createShopkeeperNpc(npcPos.x, npcPos.y);

    // 7. Gentle floating warm motes & perimeter vignette
    this.createAtmosphericMotes(worldWidth, worldHeight);
    this.createFrameVignette(worldWidth, worldHeight);
  }

  playReaction(kind: FinneasReactionKind = "shop_open"): void {
    this.finneasNpc?.triggerReaction(kind);
  }

  setMerchantMode(mode: "standing" | "seated", immediate = true): void {
    this.finneasNpc?.setMode(mode, immediate);
  }

  triggerSeatedActivity(): void {
    this.finneasNpc?.triggerSeatedActivity("seat_read_book");
  }

  update(deltaMs: number, nearestPlayerDist = 999, isShopOpen = false): void {
    this.elapsedMs += deltaMs;
    const t = this.elapsedMs * 0.001;

    for (const rig of this.glowPulses) {
      const wave =
        Math.sin(t * rig.speed + rig.phase) * 0.14 +
        Math.sin(t * (rig.speed * 1.9) + rig.phase * 1.3) * 0.06;
      rig.sprite.setAlpha(Math.max(0.05, rig.baseAlpha * (1 + wave)));
      rig.sprite.setScale(rig.baseScale * (1 + wave * 0.25));
    }

    if (this.portalGlow) {
      this.portalGlow.setAlpha(0.2 + Math.sin(t * 2.1) * 0.05);
      this.portalGlow.setScale(0.76 + Math.sin(t * 1.7) * 0.04);
    }

    this.finneasNpc?.update(deltaMs, nearestPlayerDist, isShopOpen);

    for (const mote of this.spores) {
      mote.baseY -= mote.riseSpeed * (deltaMs * 0.001);
      if (mote.baseY < 115) {
        mote.baseY = 565;
      }
      mote.sprite.setPosition(
        mote.baseX + Math.sin(t * 0.9 + mote.phase) * mote.driftX,
        mote.baseY
      );
      mote.sprite.setAlpha(
        mote.baseAlpha * (0.65 + 0.35 * Math.sin(t * 1.7 + mote.phase))
      );
    }
  }

  destroy(): void {
    this.finneasNpc?.destroy();
    this.finneasNpc = null;
    this.breakableVisuals.clear();
    for (const obj of this.objects) {
      this.scene.tweens.killTweensOf(obj);
      if (obj.scene) {
        obj.destroy();
      }
    }
    this.objects.length = 0;
    this.glowPulses.length = 0;
    this.spores.length = 0;
    this.portalGlow = null;
  }

  private ensureSoftGlowTextures(): void {
    if (!this.scene.textures.exists(SHOP_RADIAL_GLOW_KEY)) {
      const size = 256;
      const canvasTex = this.scene.textures.createCanvas(
        SHOP_RADIAL_GLOW_KEY,
        size,
        size
      );
      if (canvasTex) {
        const ctx = canvasTex.getContext();
        const cx = size * 0.5;
        const grad = ctx.createRadialGradient(cx, cx, 0, cx, cx, cx);
        grad.addColorStop(0.0, "rgba(255, 255, 255, 0.92)");
        grad.addColorStop(0.24, "rgba(255, 255, 255, 0.45)");
        grad.addColorStop(0.54, "rgba(255, 255, 255, 0.14)");
        grad.addColorStop(0.82, "rgba(255, 255, 255, 0.025)");
        grad.addColorStop(1.0, "rgba(255, 255, 255, 0.0)");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, size, size);
        canvasTex.refresh();
      }
    }

    if (!this.scene.textures.exists(SHOP_SOFT_SPORE_KEY)) {
      const s = 32;
      const tex = this.scene.textures.createCanvas(SHOP_SOFT_SPORE_KEY, s, s);
      if (tex) {
        const ctx = tex.getContext();
        const c = s * 0.5;
        const g = ctx.createRadialGradient(c, c, 0, c, c, c);
        g.addColorStop(0.0, "rgba(255, 232, 165, 1.0)");
        g.addColorStop(0.35, "rgba(255, 210, 120, 0.45)");
        g.addColorStop(1.0, "rgba(255, 190, 90, 0.0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, s, s);
        tex.refresh();
      }
    }
  }

  private createAmbientLighting(worldWidth: number, worldHeight: number): void {
    this.track(
      this.scene.add
        .rectangle(worldWidth * 0.5, 42, worldWidth, 88, 0x0c0b0e, 0.34)
        .setDepth(-12)
    );
    this.track(
      this.scene.add
        .rectangle(worldWidth * 0.5, worldHeight - 40, worldWidth, 95, 0x090a0d, 0.44)
        .setDepth(-10)
    );

    if (!this.scene.textures.exists(SHOP_RADIAL_GLOW_KEY)) return;

    // Aligned subtly over the painted fireplace & painted ceiling lanterns inside SHOP_INTERIOR
    const lightAnchors = [
      { x: 788, y: 448, scale: 1.45, alpha: 0.28, tint: 0xffb65c, speed: 3.8, phase: 0.4 },
      { x: 492, y: 205, scale: 0.72, alpha: 0.22, tint: 0xffcf78, speed: 2.3, phase: 1.2 },
      { x: 678, y: 278, scale: 0.68, alpha: 0.22, tint: 0xffcf78, speed: 2.6, phase: 2.1 },
      { x: 836, y: 222, scale: 0.66, alpha: 0.2, tint: 0xffcf78, speed: 2.2, phase: 3.0 },
      { x: 1128, y: 256, scale: 0.68, alpha: 0.22, tint: 0xffcf78, speed: 2.5, phase: 0.9 },
      { x: 965, y: 492, scale: 1.05, alpha: 0.16, tint: 0xffc66e, speed: 1.8, phase: 1.7 },
    ];

    for (const a of lightAnchors) {
      const glow = this.track(
        this.scene.add
          .image(a.x, a.y, SHOP_RADIAL_GLOW_KEY)
          .setScale(a.scale)
          .setAlpha(a.alpha)
          .setTint(a.tint)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(-11)
      );
      this.glowPulses.push({
        sprite: glow,
        baseAlpha: a.alpha,
        baseScale: a.scale,
        phase: a.phase,
        speed: a.speed,
      });
    }
  }

  private createWalkableArchitecture(
    worldWidth: number,
    worldHeight: number,
    blocks: ShopBlockInput[]
  ): void {
    const hasPlatformTiles = this.scene.textures.exists(
      SHELTER_ASSET_KEYS.PLATFORM_TILES
    );
    const hasDecorations = this.scene.textures.exists(
      SHELTER_ASSET_KEYS.DECORATIONS
    );

    const floorGfx = this.track(this.scene.add.graphics().setDepth(-4));
    // Ground floor masonry skirt so y = 580 walkable line reads cleanly
    floorGfx.fillStyle(0x161413, 0.92);
    floorGfx.fillRect(0, 586, worldWidth, worldHeight - 586);
    floorGfx.fillStyle(0x3a2e22, 0.55);
    floorGfx.fillRect(0, 579, worldWidth, 5);
    floorGfx.lineStyle(1, 0xc39c67, 0.22);
    floorGfx.beginPath();
    floorGfx.moveTo(52, 581);
    floorGfx.lineTo(worldWidth - 52, 581);
    floorGfx.strokePath();

    floorGfx.lineStyle(1, 0x0b0b0c, 0.55);
    for (let sx = 40; sx < worldWidth - 40; sx += 96) {
      floorGfx.strokeRect(sx, 586, 94, 34);
      floorGfx.strokeRect(sx - 44, 620, 94, 36);
    }

    if (hasPlatformTiles) {
      const tileW = 148;
      for (let tx = 58; tx < worldWidth - 40; tx += tileW) {
        this.track(
          this.scene.add
            .image(tx + tileW * 0.5, 594, SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_moss_small")
            .setDisplaySize(tileW + 18, 54)
            .setDepth(-3.5)
            .setTint(0x9a8c78)
            .setAlpha(0.76)
        );
      }
    }

    // Elevated central loft ledge (left: 520, top: 440, width: 215) supported organically by painted-tone root pillars
    const hasClimbRoots = this.scene.textures.exists(
      SHELTER_ASSET_KEYS.CLIMB_ROOTS
    );
    for (const block of blocks) {
      if (block.top >= 580 || block.top < 120 || block.width <= 60) continue;
      const cx = block.left + block.width * 0.5;
      const topY = block.top;

      if (hasClimbRoots) {
        // Tapered natural root support pillars grounding both sides cleanly into the floor (no sharp vector boxes)
        this.track(
          this.scene.add
            .image(block.left + 32, 514, SHELTER_ASSET_KEYS.CLIMB_ROOTS, "climb_rope_vine")
            .setDisplaySize(28, 136)
            .setDepth(-4.2)
            .setTint(0x7c5b3e)
            .setAlpha(0.92)
        );
        this.track(
          this.scene.add
            .image(block.left + block.width - 34, 514, SHELTER_ASSET_KEYS.CLIMB_ROOTS, "climb_rope_vine")
            .setDisplaySize(28, 136)
            .setFlipX(true)
            .setDepth(-4.2)
            .setTint(0x7c5b3e)
            .setAlpha(0.92)
        );
      }

      if (hasPlatformTiles) {
        this.track(
          this.scene.add
            .image(cx, topY + 18, SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_root_supported")
            .setDisplaySize(block.width + 26, 62)
            .setDepth(-3)
            .setTint(0xcab69b)
        );
      }

      if (hasDecorations) {
        this.track(
          this.scene.add
            .image(cx - 52, topY - 12, SHELTER_ASSET_KEYS.DECORATIONS, "dec_amber_crystal")
            .setDisplaySize(34, 42)
            .setDepth(-2.5)
        );
        this.track(
          this.scene.add
            .image(cx + 56, topY - 10, SHELTER_ASSET_KEYS.DECORATIONS, "dec_rooted_vase")
            .setDisplaySize(32, 38)
            .setDepth(-2.5)
        );
      }
    }
  }

  private createExitPortalCue(portalX: number, portalY: number): void {
    // Let the grand painted stone arch in SHOP_INTERIOR stand unoccluded; add soft cyan threshold shimmer
    if (!this.scene.textures.exists(SHOP_RADIAL_GLOW_KEY)) return;
    this.portalGlow = this.track(
      this.scene.add
        .image(portalX, portalY, SHOP_RADIAL_GLOW_KEY)
        .setScale(0.76)
        .setAlpha(0.22)
        .setTint(0x67e8f9)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(-4.8)
    );
  }

  private createCuriosAndFoliage(worldWidth: number): void {
    const hasDecorations = this.scene.textures.exists(
      SHELTER_ASSET_KEYS.DECORATIONS
    );
    if (!hasDecorations) return;

    const mossPlacements = [
      { x: 255, y: 579, w: 92, h: 28, flip: false },
      { x: 465, y: 579, w: 84, h: 26, flip: true },
      { x: 770, y: 579, w: 90, h: 26, flip: false },
      { x: 1125, y: 579, w: 96, h: 28, flip: true },
    ];
    for (const m of mossPlacements) {
      this.track(
        this.scene.add
          .image(m.x, m.y, SHELTER_ASSET_KEYS.DECORATIONS, "dec_moss_floor")
          .setDisplaySize(m.w, m.h)
          .setFlipX(m.flip)
          .setAlpha(0.84)
          .setDepth(-2.6)
      );
    }

    // Corner vines neatly framing outer rafters (avoiding center painted lanterns)
    const vineSpots = [
      { x: 82, y: 126, w: 66, h: 98, flip: false },
      { x: worldWidth - 88, y: 128, w: 68, h: 100, flip: true },
    ];
    for (const v of vineSpots) {
      this.track(
        this.scene.add
          .image(v.x, v.y, SHELTER_ASSET_KEYS.DECORATIONS, "dec_hanging_vines")
          .setDisplaySize(v.w, v.h)
          .setFlipX(v.flip)
          .setAlpha(0.78)
          .setDepth(-2.8)
      );
    }

    // Painted floor curios flanking left apothecary shelves and Bramble's counter
    this.track(
      this.scene.add
        .image(328, 560, SHELTER_ASSET_KEYS.DECORATIONS, "dec_rooted_vase")
        .setDisplaySize(42, 50)
        .setDepth(-2.5)
    );
    this.track(
      this.scene.add
        .image(378, 564, SHELTER_ASSET_KEYS.DECORATIONS, "dec_shrooms_amber")
        .setDisplaySize(46, 40)
        .setDepth(-2.5)
    );
    this.track(
      this.scene.add
        .image(830, 562, SHELTER_ASSET_KEYS.DECORATIONS, "dec_amber_crystal")
        .setDisplaySize(38, 46)
        .setDepth(-2.4)
    );
    this.track(
      this.scene.add
        .image(1045, 562, SHELTER_ASSET_KEYS.DECORATIONS, "dec_rooted_vase")
        .setDisplaySize(44, 52)
        .setFlipX(true)
        .setDepth(-2.4)
    );
  }

  syncBreakableProps(brokenFlags: ReadonlySet<string>): void {
    for (const [id, entry] of this.breakableVisuals.entries()) {
      const isBroken = brokenFlags.has(`broken_prop:${id}`);
      if (isBroken && !entry.broken) {
        entry.broken = true;
        entry.container.setVisible(false);
        this.spawnBreakParticles(entry.x, entry.y - 16, entry.kind);
      }
    }
  }

  private spawnBreakParticles(
    x: number,
    y: number,
    kind: ShopBreakablePropSpec["kind"]
  ): void {
    const color =
      kind === "bottle"
        ? 0x67e8f9
        : kind === "jar"
          ? 0xd97706
          : kind === "relic_urn"
            ? 0x38bdf8
            : 0xa16207;
    for (let i = 0; i < 8; i += 1) {
      const p = this.scene.add
        .rectangle(x + Phaser.Math.Between(-8, 8), y + Phaser.Math.Between(-10, 4), 4, 4, color, 0.92)
        .setDepth(8);
      this.scene.tweens.add({
        targets: p,
        x: p.x + Phaser.Math.Between(-36, 36),
        y: p.y + Phaser.Math.Between(-28, 18),
        angle: Phaser.Math.Between(-120, 120),
        alpha: 0,
        duration: 380,
        onComplete: () => p.destroy(),
      });
    }
  }

  private createBreakableProps(props: ShopBreakablePropSpec[]): void {
    for (const p of props) {
      const c = this.track(this.scene.add.container(p.x, p.y).setDepth(-0.5));
      const texKey =
        p.kind === "bottle"
          ? p.id.endsWith("_2")
            ? "shop_prop_bottle_amber"
            : "shop_prop_bottle_emerald"
          : p.kind === "jar"
            ? "shop_prop_jar_ceramic"
            : p.kind === "relic_urn"
              ? "shop_prop_relic_urn"
              : "shop_prop_crate_wooden";

      const dispW =
        p.kind === "bottle"
          ? 34
          : p.kind === "jar"
            ? 44
            : p.kind === "relic_urn"
              ? 48
              : 54;
      const dispH =
        p.kind === "bottle"
          ? 44
          : p.kind === "jar"
            ? 48
            : p.kind === "relic_urn"
              ? 54
              : 52;

      if (this.scene.textures.exists(texKey)) {
        const img = this.scene.add
          .image(0, 2, texKey)
          .setOrigin(0.5, 1)
          .setDisplaySize(dispW, dispH);
        c.add(img);
      }

      this.breakableVisuals.set(p.id, {
        container: c,
        kind: p.kind,
        x: p.x,
        y: p.y,
        broken: false,
      });
    }
  }

  getFinneasDebug(): { mode: string; frame: string; seq: string | null } | null {
    return this.finneasNpc?.getDebugInfo() ?? null;
  }

  private createCounterForeground(): void {
    if (!this.scene.textures.exists("shop_counter_fg")) return;
    // Frames left & right counter edges while leaving a clean central opening so Finneas's full body & feet are visible on the floor
    this.track(
      this.scene.add
        .image(1082.5, 554, "shop_counter_fg")
        .setDisplaySize(265, 68)
        .setDepth(-0.6)
    );
  }

  private createShopkeeperNpc(_npcX: number, _npcY: number): void {
    let initialMode: "standing" | "seated" | undefined;
    if (typeof window !== "undefined") {
      const m = new URLSearchParams(window.location.search).get("testFinneasMode");
      if (m === "standing" || m === "seated") initialMode = m;
    }
    this.finneasNpc = new FinneasNpcView(this.scene, 1090, 580, 1005, 582, initialMode);
    this.objects.push(this.finneasNpc.getDisplayObject());
    const stumpObj = this.finneasNpc.getStumpDisplayObject();
    if (stumpObj) {
      this.objects.push(stumpObj);
    }
  }

  private createAtmosphericMotes(worldWidth: number, worldHeight: number): void {
    if (!this.scene.textures.exists(SHOP_SOFT_SPORE_KEY)) return;
    for (let i = 0; i < 14; i += 1) {
      const bx = 95 + ((i * 193) % (worldWidth - 190));
      const by = 145 + ((i * 89) % (worldHeight - 290));
      const sz = 10 + (i % 3) * 4;
      const sprite = this.track(
        this.scene.add
          .image(bx, by, SHOP_SOFT_SPORE_KEY)
          .setDisplaySize(sz, sz)
          .setAlpha(0.3)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(14)
      );
      this.spores.push({
        sprite,
        baseX: bx,
        baseY: by,
        baseAlpha: 0.24 + (i % 4) * 0.08,
        driftX: 9 + (i % 4) * 4,
        riseSpeed: 6 + (i % 5) * 2.2,
        phase: i * 0.85,
      });
    }
  }

  private createFrameVignette(worldWidth: number, worldHeight: number): void {
    const vig = this.track(this.scene.add.graphics().setDepth(18));
    vig.fillStyle(0x060708, 0.72);
    vig.fillRect(0, 0, 44, worldHeight);
    vig.fillRect(worldWidth - 44, 0, 44, worldHeight);
    vig.fillRect(0, 0, worldWidth, 62);
  }

  private track<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.objects.push(obj);
    return obj;
  }
}
