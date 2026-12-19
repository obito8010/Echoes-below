import Phaser from "phaser";
import { SHELTER_ASSET_KEYS } from "./ShelterAssetManifest";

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
  private npcContainer: Phaser.GameObjects.Container | null = null;
  private npcHead: Phaser.GameObjects.Container | null = null;
  private npcLanternGlow: Phaser.GameObjects.Image | null = null;
  private npcBaseY = 580;
  private portalGlow: Phaser.GameObjects.Image | null = null;
  private elapsedMs = 0;

  constructor(private readonly scene: Phaser.Scene) {}

  build(
    worldWidth: number,
    worldHeight: number,
    blocks: ShopBlockInput[],
    npcPos: { x: number; y: number }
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

    // 5. Tactile painted curios, mossy trim, and subtle corner foliage
    this.createCuriosAndFoliage(worldWidth);

    // 6. Bramble the Collector NPC at merchant spot
    this.createShopkeeperNpc(npcPos.x, npcPos.y);

    // 7. Gentle floating warm motes & perimeter vignette
    this.createAtmosphericMotes(worldWidth, worldHeight);
    this.createFrameVignette(worldWidth, worldHeight);
  }

  playReaction(): void {
    if (!this.npcContainer) return;
    this.scene.tweens.killTweensOf(this.npcContainer);
    this.scene.tweens.add({
      targets: this.npcContainer,
      y: this.npcBaseY - 8,
      duration: 140,
      yoyo: true,
      ease: "Sine.Out",
    });

    if (this.npcHead) {
      this.scene.tweens.killTweensOf(this.npcHead);
      this.scene.tweens.add({
        targets: this.npcHead,
        angle: -6,
        duration: 180,
        yoyo: true,
        ease: "Sine.InOut",
      });
    }

    if (this.npcLanternGlow) {
      this.scene.tweens.killTweensOf(this.npcLanternGlow);
      this.scene.tweens.add({
        targets: this.npcLanternGlow,
        alpha: 0.65,
        scale: 0.62,
        duration: 180,
        yoyo: true,
        ease: "Quad.Out",
      });
    }
  }

  update(deltaMs: number): void {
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

    if (this.npcContainer && !this.scene.tweens.isTweening(this.npcContainer)) {
      this.npcContainer.y = this.npcBaseY + Math.sin(t * 2.0) * 1.6;
    }
    if (this.npcHead && !this.scene.tweens.isTweening(this.npcHead)) {
      this.npcHead.rotation = Math.sin(t * 1.25) * 0.028;
    }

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
    for (const obj of this.objects) {
      this.scene.tweens.killTweensOf(obj);
      if (obj.scene) {
        obj.destroy();
      }
    }
    this.objects.length = 0;
    this.glowPulses.length = 0;
    this.spores.length = 0;
    this.npcContainer = null;
    this.npcHead = null;
    this.npcLanternGlow = null;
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

  private createShopkeeperNpc(npcX: number, npcY: number): void {
    this.npcBaseY = npcY;
    const container = this.track(
      this.scene.add.container(npcX, npcY).setDepth(-1)
    );
    this.npcContainer = container;

    if (this.scene.textures.exists(SHOP_RADIAL_GLOW_KEY)) {
      this.npcLanternGlow = this.track(
        this.scene.add
          .image(-30, -24, SHOP_RADIAL_GLOW_KEY)
          .setScale(0.48)
          .setAlpha(0.32)
          .setTint(0xffc966)
          .setBlendMode(Phaser.BlendModes.ADD)
      );
      container.add(this.npcLanternGlow);
    }

    const bodyGfx = this.scene.add.graphics();
    // Soft ground shadow beneath Bramble
    bodyGfx.fillStyle(0x070607, 0.52);
    bodyGfx.fillEllipse(0, 0, 56, 12);

    // Moss-draped collector carapace / travel pack behind cloak
    bodyGfx.fillStyle(0x3a4a33, 1);
    bodyGfx.fillEllipse(12, -26, 36, 40);
    bodyGfx.lineStyle(2, 0x222c1e, 1);
    bodyGfx.strokeEllipse(12, -26, 36, 40);
    bodyGfx.fillStyle(0x6e854d, 0.75);
    bodyGfx.fillEllipse(15, -34, 22, 16);

    // Layered weathered bark-amber merchant cloak
    bodyGfx.fillStyle(0x553924, 1);
    bodyGfx.beginPath();
    bodyGfx.moveTo(-22, -4);
    bodyGfx.lineTo(-16, -42);
    bodyGfx.lineTo(14, -42);
    bodyGfx.lineTo(20, -4);
    bodyGfx.closePath();
    bodyGfx.fillPath();
    bodyGfx.lineStyle(2, 0x281a10, 1);
    bodyGfx.strokePath();

    // Warm wool scarf & satchel strap
    bodyGfx.fillStyle(0xa86432, 1);
    bodyGfx.fillRoundedRect(-16, -44, 30, 10, 5);
    bodyGfx.lineStyle(3, 0x7c552f, 1);
    bodyGfx.beginPath();
    bodyGfx.moveTo(-10, -35);
    bodyGfx.lineTo(12, -16);
    bodyGfx.strokePath();

    // Brass hand-lantern held toward customer
    bodyGfx.lineStyle(2, 0x8e6b3f, 1);
    bodyGfx.beginPath();
    bodyGfx.moveTo(-16, -32);
    bodyGfx.lineTo(-30, -38);
    bodyGfx.lineTo(-30, -28);
    bodyGfx.strokePath();
    bodyGfx.fillStyle(0xffc966, 1);
    bodyGfx.fillRoundedRect(-35, -28, 10, 13, 3);
    bodyGfx.lineStyle(1.5, 0x3b2814, 1);
    bodyGfx.strokeRoundedRect(-35, -28, 10, 13, 3);

    container.add(bodyGfx);

    const head = this.scene.add.container(-2, -52);
    this.npcHead = head;

    const headGfx = this.scene.add.graphics();
    headGfx.fillStyle(0x455a3b, 1);
    headGfx.fillCircle(0, 0, 16);
    headGfx.fillTriangle(-14, -4, 0, -25, 16, -4);
    headGfx.lineStyle(2, 0x222c1e, 1);
    headGfx.strokeCircle(0, 0, 16);

    headGfx.fillStyle(0x191518, 1);
    headGfx.fillEllipse(-2, 1, 20, 16);
    headGfx.fillStyle(0xffd275, 1);
    headGfx.fillCircle(-6, 0, 2.5);
    headGfx.fillCircle(2, 0, 2.5);

    headGfx.lineStyle(2, 0x6a4b2c, 1);
    headGfx.beginPath();
    headGfx.moveTo(-6, -15);
    headGfx.lineTo(-12, -25);
    headGfx.moveTo(6, -15);
    headGfx.lineTo(13, -24);
    headGfx.strokePath();

    head.add(headGfx);
    container.add(head);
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
