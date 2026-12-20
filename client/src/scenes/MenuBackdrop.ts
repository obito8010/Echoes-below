import Phaser from "phaser";

export type MenuBackdropTheme = "awakening" | "sanctuary" | "archives";

type ThemeConfig = {
  textureKey: string;
  assetUrl: string;
  tint: number;
  imageAlpha: number;
  glowColor: number;
  beamColor: number;
  fogColor: number;
};

const THEME_CONFIGS: Record<MenuBackdropTheme, ThemeConfig> = {
  awakening: {
    textureKey: "menu_bg_awakening",
    assetUrl: "/assets/awakening/awakening_bg_panoramic.png",
    tint: 0x7bc8d0,
    imageAlpha: 0.48,
    glowColor: 0x1a5a66,
    beamColor: 0x5eead4,
    fogColor: 0x143e48,
  },
  sanctuary: {
    textureKey: "menu_bg_sanctuary",
    assetUrl: "/assets/shelter/shelter_bg_far.png",
    tint: 0x78c4cc,
    imageAlpha: 0.44,
    glowColor: 0x17525e,
    beamColor: 0x67e8f9,
    fogColor: 0x113640,
  },
  archives: {
    textureKey: "menu_bg_archives",
    assetUrl: "/assets/drowned_archives/da_bg_far.png",
    tint: 0x74bfd0,
    imageAlpha: 0.46,
    glowColor: 0x154d60,
    beamColor: 0x38bdf8,
    fogColor: 0x0f3242,
  },
};

type FogBand = {
  shape: Phaser.GameObjects.Ellipse;
  speed: number;
  baseAlpha: number;
};

type DriftingParticle = {
  shape: Phaser.GameObjects.Arc;
  vy: number;
  vx: number;
  phase: number;
  baseAlpha: number;
};

type LightBeam = {
  shape: Phaser.GameObjects.Polygon;
  baseX: number;
  baseAlpha: number;
  phase: number;
  speed: number;
};

type MenuButterfly = {
  wingL: Phaser.GameObjects.Ellipse;
  wingR: Phaser.GameObjects.Ellipse;
  glow: Phaser.GameObjects.Arc;
  xRatio: number;
  yRatio: number;
  anchorX: number;
  anchorY: number;
  ampX: number;
  ampY: number;
  speed: number;
  phase: number;
  scale: number;
  baseGlowAlpha: number;
  baseWingAlpha: number;
};

/**
 * Shared atmospheric, layered underground backdrop for Main Menu,
 * Multiplayer Lobby, and Team Waiting Room scenes.
 * Uses the game's own hand-painted world art, volumetric light beams,
 * drifting fog, spores, dust motes, and subtle desktop pointer parallax.
 */
export class MenuBackdrop {
  private readonly cfg: ThemeConfig;
  private baseFill!: Phaser.GameObjects.Graphics;
  private bgImage: Phaser.GameObjects.Image | null = null;
  private vignetteGraphics!: Phaser.GameObjects.Graphics;
  private centerGlow: Phaser.GameObjects.Ellipse | null = null;
  private beams: LightBeam[] = [];
  private fogBands: FogBand[] = [];
  private particles: DriftingParticle[] = [];
  private butterflies: MenuButterfly[] = [];
  private readonly theme: MenuBackdropTheme;

  private ambientEnabled = true;
  private reducedMotion = false;
  private pointerTargetX = 0;
  private pointerTargetY = 0;
  private parallaxX = 0;
  private parallaxY = 0;
  private onPointerMove: ((e: PointerEvent) => void) | null = null;
  private baseImgX = 0;
  private baseImgY = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    theme: MenuBackdropTheme
  ) {
    this.theme = theme;
    this.cfg = THEME_CONFIGS[theme];
    this.reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  }

  preload(): void {
    if (!this.scene.textures.exists(this.cfg.textureKey)) {
      this.scene.load.image(this.cfg.textureKey, this.cfg.assetUrl);
    }
  }

  create(ambientEnabled: boolean): void {
    this.ambientEnabled = ambientEnabled;
    const width = this.scene.scale.width;
    const height = this.scene.scale.height;

    this.baseFill = this.scene.add.graphics().setDepth(0);
    this.vignetteGraphics = this.scene.add.graphics().setDepth(3);

    this.rebuildBackdrop(width, height);
    this.createAtmosphere(width, height);
    this.setAmbientEnabled(ambientEnabled);

    if (
      !this.reducedMotion &&
      typeof window !== "undefined" &&
      !window.matchMedia?.("(pointer: coarse)").matches
    ) {
      this.onPointerMove = (event: PointerEvent) => {
        const nx = event.clientX / Math.max(1, window.innerWidth) - 0.5;
        const ny = event.clientY / Math.max(1, window.innerHeight) - 0.5;
        this.pointerTargetX = nx * 2;
        this.pointerTargetY = ny * 2;
      };
      window.addEventListener("pointermove", this.onPointerMove, {
        passive: true,
      });
    }
  }

  resize(width: number, height: number): void {
    this.rebuildBackdrop(width, height);
    for (const b of this.butterflies) {
      b.anchorX = width * b.xRatio;
      b.anchorY = height * b.yRatio;
    }
  }

  setAmbientEnabled(enabled: boolean): void {
    this.ambientEnabled = enabled;
    for (const beam of this.beams) {
      beam.shape.setVisible(enabled);
    }
    for (const band of this.fogBands) {
      band.shape.setVisible(enabled);
      band.shape.setAlpha(enabled ? band.baseAlpha : 0);
    }
    for (const p of this.particles) {
      p.shape.setVisible(enabled);
    }
    for (const b of this.butterflies) {
      b.glow.setVisible(enabled);
      b.wingL.setVisible(enabled);
      b.wingR.setVisible(enabled);
    }
  }

  update(deltaMs: number): void {
    if (!this.ambientEnabled || this.reducedMotion) {
      return;
    }

    const dt = deltaMs / 1000;
    const width = this.scene.scale.width;
    const height = this.scene.scale.height;

    if (this.onPointerMove && this.bgImage) {
      const blend = Math.min(1, dt * 3.5);
      this.parallaxX += (this.pointerTargetX * 14 - this.parallaxX) * blend;
      this.parallaxY += (this.pointerTargetY * 8 - this.parallaxY) * blend;
      this.bgImage.setPosition(
        this.baseImgX - this.parallaxX * 0.65,
        this.baseImgY - this.parallaxY * 0.65
      );
      this.centerGlow?.setPosition(
        width * 0.5 + this.parallaxX * 0.4,
        height * 0.48 + this.parallaxY * 0.4
      );
    }

    for (const beam of this.beams) {
      beam.phase += dt * beam.speed;
      beam.shape.x = beam.baseX + Math.sin(beam.phase) * 16 - this.parallaxX * 0.35;
      beam.shape.alpha =
        beam.baseAlpha * (0.72 + 0.28 * Math.sin(beam.phase * 1.4));
    }

    for (const band of this.fogBands) {
      band.shape.x += band.speed * dt;
      const halfW = band.shape.width / 2;
      if (band.speed > 0 && band.shape.x - halfW > width + 100) {
        band.shape.x = -halfW - 100;
      } else if (band.speed < 0 && band.shape.x + halfW < -100) {
        band.shape.x = width + halfW + 100;
      }
    }

    for (const p of this.particles) {
      p.phase += dt * 1.25;
      p.shape.y -= p.vy * dt;
      p.shape.x += (p.vx + Math.sin(p.phase) * 7) * dt;
      p.shape.alpha =
        p.baseAlpha * (0.58 + 0.42 * Math.sin(p.phase * 1.3));
      if (p.shape.y < -12) {
        p.shape.y = height + 12;
        p.shape.x = Phaser.Math.Between(0, Math.max(1, Math.floor(width)));
      }
    }

    for (const b of this.butterflies) {
      b.phase += dt * b.speed;
      const x =
        b.anchorX +
        Math.sin(b.phase) * b.ampX +
        Math.sin(b.phase * 0.43) * (b.ampX * 0.28) -
        this.parallaxX * (0.35 * b.scale);
      const y =
        b.anchorY +
        Math.sin(b.phase * 1.7 + 0.6) * b.ampY +
        Math.cos(b.phase * 0.61) * (b.ampY * 0.35) -
        this.parallaxY * (0.25 * b.scale);
      const flap = 0.35 + Math.abs(Math.sin(b.phase * 7.6)) * 0.85;

      // Subtle glow boost when drifting through a volumetric light beam
      let beamBoost = 0;
      for (const beam of this.beams) {
        const dist = Math.abs(x - beam.shape.x);
        if (dist < 120) {
          beamBoost = Math.max(beamBoost, (1 - dist / 120) * 0.16);
        }
      }

      b.glow
        .setPosition(x, y)
        .setAlpha(Math.min(0.48, b.baseGlowAlpha + beamBoost));
      b.wingL
        .setPosition(x - 3 * b.scale * flap, y)
        .setScale(flap * b.scale, b.scale)
        .setAlpha(Math.min(0.95, b.baseWingAlpha + beamBoost * 0.6));
      b.wingR
        .setPosition(x + 3 * b.scale * flap, y)
        .setScale(flap * b.scale, b.scale)
        .setAlpha(Math.min(0.95, b.baseWingAlpha + beamBoost * 0.6));
    }
  }

  destroy(): void {
    if (this.onPointerMove && typeof window !== "undefined") {
      window.removeEventListener("pointermove", this.onPointerMove);
      this.onPointerMove = null;
    }
    this.centerGlow?.destroy();
    this.centerGlow = null;
    this.bgImage?.destroy();
    this.bgImage = null;
    for (const b of this.beams) b.shape.destroy();
    for (const f of this.fogBands) f.shape.destroy();
    for (const p of this.particles) p.shape.destroy();
    for (const bf of this.butterflies) {
      bf.glow.destroy();
      bf.wingL.destroy();
      bf.wingR.destroy();
    }
    this.beams = [];
    this.fogBands = [];
    this.particles = [];
    this.butterflies = [];
  }

  private rebuildBackdrop(width: number, height: number): void {
    this.baseFill.clear();
    this.baseFill.fillGradientStyle(0x03070a, 0x03070a, 0x0a1c22, 0x071318, 1);
    this.baseFill.fillRect(0, 0, width, height);

    if (this.scene.textures.exists(this.cfg.textureKey)) {
      if (!this.bgImage) {
        this.bgImage = this.scene.add
          .image(width * 0.5, height * 0.5, this.cfg.textureKey)
          .setDepth(1)
          .setTint(this.cfg.tint)
          .setAlpha(this.cfg.imageAlpha);
      }
      const tex = this.bgImage.texture.getSourceImage() as {
        width: number;
        height: number;
      };
      const scale = Math.max(
        (width + 44) / Math.max(1, tex.width),
        (height + 32) / Math.max(1, tex.height)
      );
      this.bgImage.setScale(scale);
      this.baseImgX = width * 0.5;
      this.baseImgY = height * 0.5;
      this.bgImage.setPosition(this.baseImgX, this.baseImgY);
    }

    // Soft feathered atmospheric scrim so central UI stays crisp and readable
    this.vignetteGraphics.clear();
    this.vignetteGraphics.fillGradientStyle(
      0x03070a,
      0x03070a,
      0x040b0f,
      0x040b0f,
      0.52,
      0.52,
      0.66,
      0.66
    );
    this.vignetteGraphics.fillRect(0, 0, width, height);

    this.centerGlow?.destroy();
    const glowW = Math.max(460, width * 0.66);
    const glowH = Math.max(320, height * 0.56);
    this.centerGlow = this.scene.add
      .ellipse(width * 0.5, height * 0.48, glowW, glowH, this.cfg.glowColor, 0.16)
      .setDepth(2);

    if (!this.reducedMotion) {
      this.scene.tweens.add({
        targets: this.centerGlow,
        alpha: { from: 0.11, to: 0.21 },
        duration: 4600,
        yoyo: true,
        repeat: -1,
        ease: "Sine.easeInOut",
      });
    }
  }

  private createAtmosphere(width: number, height: number): void {
    const isCompact = width <= 768;

    // Volumetric soft light beams angling down into the cavern
    const beamSpecs = isCompact
      ? [{ xRatio: 0.26, topW: 70, botW: 190, alpha: 0.045, speed: 0.22 }]
      : [
          { xRatio: 0.22, topW: 90, botW: 260, alpha: 0.05, speed: 0.2 },
          { xRatio: 0.76, topW: 80, botW: 230, alpha: 0.045, speed: 0.16 },
        ];

    for (const spec of beamSpecs) {
      const bx = width * spec.xRatio;
      const poly = this.scene.add
        .polygon(
          bx,
          height * 0.5,
          [
            -spec.topW * 0.5,
            -height * 0.55,
            spec.topW * 0.5,
            -height * 0.55,
            spec.botW * 0.5 + 80,
            height * 0.55,
            -spec.botW * 0.5 + 80,
            height * 0.55,
          ],
          this.cfg.beamColor,
          spec.alpha
        )
        .setDepth(4);
      this.beams.push({
        shape: poly,
        baseX: bx,
        baseAlpha: spec.alpha,
        phase: Math.random() * Math.PI * 2,
        speed: spec.speed,
      });
    }

    // Layered drifting fog (including subtle lower-scene mist)
    const fogSpecs = [
      { yRatio: 0.82, w: 680, h: 160, speed: 12, alpha: 0.16 },
      { yRatio: 0.68, w: 540, h: 125, speed: -9, alpha: 0.11 },
      { yRatio: 0.93, w: Math.max(760, width * 0.9), h: 140, speed: 7, alpha: 0.14 },
    ];
    fogSpecs.forEach((f, idx) => {
      const shape = this.scene.add
        .ellipse(
          (width / fogSpecs.length) * (idx + 0.5),
          height * f.yRatio,
          f.w,
          f.h,
          this.cfg.fogColor,
          f.alpha
        )
        .setDepth(4);
      this.fogBands.push({ shape, speed: f.speed, baseAlpha: f.alpha });
    });

    // Cyan/teal spores + faint glowing dust motes
    const sporeCount = isCompact ? 14 : 26;
    for (let i = 0; i < sporeCount; i += 1) {
      const isMote = i % 3 === 0;
      const x = Phaser.Math.Between(0, Math.max(1, Math.floor(width)));
      const y = Phaser.Math.Between(0, Math.max(1, Math.floor(height)));
      const radius = isMote
        ? Phaser.Math.FloatBetween(1.0, 1.8)
        : Phaser.Math.FloatBetween(1.4, 3.0);
      const color = isMote ? 0xbaf3f7 : i % 2 === 0 ? 0x67e8f9 : 0x5eead4;
      const baseAlpha = isMote
        ? Phaser.Math.FloatBetween(0.12, 0.24)
        : Phaser.Math.FloatBetween(0.24, 0.56);

      const dot = this.scene.add
        .circle(x, y, radius, color, baseAlpha)
        .setDepth(5);
      this.particles.push({
        shape: dot,
        vy: isMote ? Phaser.Math.FloatBetween(5, 11) : Phaser.Math.FloatBetween(10, 22),
        vx: Phaser.Math.FloatBetween(-5, 5),
        phase: Phaser.Math.FloatBetween(0, Math.PI * 2),
        baseAlpha,
      });
    }

    // Awakening glowing butterflies in the underground forest (sides & lower half)
    const desktopSpecsByTheme: Record<
      MenuBackdropTheme,
      Array<{ xR: number; yR: number; c: number; s: number; ax: number; ay: number; sp: number }>
    > = {
      awakening: [
        { xR: 0.11, yR: 0.56, c: 0x67e8f9, s: 0.82, ax: 32, ay: 16, sp: 0.52 },
        { xR: 0.18, yR: 0.71, c: 0x99f6e4, s: 1.12, ax: 42, ay: 20, sp: 0.44 },
        { xR: 0.24, yR: 0.84, c: 0x5eead4, s: 0.74, ax: 28, ay: 14, sp: 0.62 },
        { xR: 0.36, yR: 0.86, c: 0x67e8f9, s: 0.95, ax: 36, ay: 14, sp: 0.49 },
        { xR: 0.54, yR: 0.89, c: 0x99f6e4, s: 0.76, ax: 30, ay: 12, sp: 0.58 },
        { xR: 0.68, yR: 0.84, c: 0x38bdf8, s: 1.08, ax: 38, ay: 16, sp: 0.46 },
        { xR: 0.77, yR: 0.69, c: 0x5eead4, s: 1.15, ax: 44, ay: 18, sp: 0.43 },
        { xR: 0.84, yR: 0.54, c: 0x67e8f9, s: 0.72, ax: 26, ay: 14, sp: 0.64 },
        { xR: 0.89, yR: 0.81, c: 0x99f6e4, s: 0.92, ax: 32, ay: 16, sp: 0.51 },
      ],
      sanctuary: [
        { xR: 0.09, yR: 0.48, c: 0x99f6e4, s: 0.86, ax: 34, ay: 18, sp: 0.48 },
        { xR: 0.16, yR: 0.76, c: 0x67e8f9, s: 1.08, ax: 40, ay: 16, sp: 0.55 },
        { xR: 0.22, yR: 0.61, c: 0x5eead4, s: 0.76, ax: 28, ay: 15, sp: 0.61 },
        { xR: 0.38, yR: 0.88, c: 0x67e8f9, s: 0.88, ax: 34, ay: 12, sp: 0.45 },
        { xR: 0.61, yR: 0.87, c: 0x99f6e4, s: 0.96, ax: 36, ay: 14, sp: 0.52 },
        { xR: 0.78, yR: 0.58, c: 0x38bdf8, s: 0.78, ax: 30, ay: 16, sp: 0.59 },
        { xR: 0.83, yR: 0.75, c: 0x5eead4, s: 1.12, ax: 42, ay: 18, sp: 0.44 },
        { xR: 0.91, yR: 0.63, c: 0x67e8f9, s: 0.84, ax: 28, ay: 14, sp: 0.54 },
      ],
      archives: [
        { xR: 0.07, yR: 0.64, c: 0x67e8f9, s: 0.94, ax: 30, ay: 16, sp: 0.47 },
        { xR: 0.13, yR: 0.82, c: 0x5eead4, s: 1.1, ax: 38, ay: 18, sp: 0.51 },
        { xR: 0.15, yR: 0.44, c: 0x99f6e4, s: 0.74, ax: 24, ay: 14, sp: 0.63 },
        { xR: 0.44, yR: 0.9, c: 0x38bdf8, s: 0.82, ax: 36, ay: 10, sp: 0.46 },
        { xR: 0.85, yR: 0.46, c: 0x67e8f9, s: 0.76, ax: 26, ay: 14, sp: 0.6 },
        { xR: 0.88, yR: 0.79, c: 0x99f6e4, s: 1.06, ax: 36, ay: 18, sp: 0.45 },
        { xR: 0.93, yR: 0.62, c: 0x5eead4, s: 0.88, ax: 28, ay: 16, sp: 0.53 },
      ],
    };

    const mobileSpecsByTheme: Record<
      MenuBackdropTheme,
      Array<{ xR: number; yR: number; c: number; s: number; ax: number; ay: number; sp: number }>
    > = {
      awakening: [
        { xR: 0.08, yR: 0.64, c: 0x67e8f9, s: 0.85, ax: 18, ay: 12, sp: 0.56 },
        { xR: 0.14, yR: 0.84, c: 0x99f6e4, s: 1.02, ax: 24, ay: 14, sp: 0.48 },
        { xR: 0.86, yR: 0.62, c: 0x5eead4, s: 0.82, ax: 18, ay: 12, sp: 0.61 },
        { xR: 0.91, yR: 0.83, c: 0x67e8f9, s: 1.0, ax: 22, ay: 14, sp: 0.52 },
        { xR: 0.5, yR: 0.9, c: 0x99f6e4, s: 0.78, ax: 28, ay: 10, sp: 0.45 },
      ],
      sanctuary: [
        { xR: 0.07, yR: 0.58, c: 0x99f6e4, s: 0.84, ax: 16, ay: 12, sp: 0.5 },
        { xR: 0.12, yR: 0.85, c: 0x67e8f9, s: 0.98, ax: 22, ay: 12, sp: 0.55 },
        { xR: 0.88, yR: 0.6, c: 0x5eead4, s: 0.86, ax: 16, ay: 12, sp: 0.58 },
        { xR: 0.92, yR: 0.84, c: 0x38bdf8, s: 0.94, ax: 20, ay: 12, sp: 0.47 },
      ],
      archives: [
        { xR: 0.06, yR: 0.66, c: 0x67e8f9, s: 0.86, ax: 14, ay: 12, sp: 0.52 },
        { xR: 0.1, yR: 0.86, c: 0x5eead4, s: 0.96, ax: 18, ay: 10, sp: 0.48 },
        { xR: 0.91, yR: 0.64, c: 0x99f6e4, s: 0.84, ax: 14, ay: 12, sp: 0.57 },
        { xR: 0.94, yR: 0.85, c: 0x67e8f9, s: 0.95, ax: 18, ay: 10, sp: 0.49 },
      ],
    };

    const specs = isCompact
      ? mobileSpecsByTheme[this.theme]
      : desktopSpecsByTheme[this.theme];

    for (const bf of specs) {
      const bx = width * bf.xR;
      const by = height * bf.yR;
      const baseGlowAlpha = bf.s > 0.95 ? 0.22 : 0.16;
      const baseWingAlpha = bf.s > 0.95 ? 0.86 : 0.68;

      const glow = this.scene.add
        .circle(bx, by, 9.5 * bf.s, bf.c, baseGlowAlpha)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(5.2);
      const wingL = this.scene.add
        .ellipse(bx - 3 * bf.s, by, 6 * bf.s, 3.8 * bf.s, bf.c, baseWingAlpha)
        .setAngle(-22)
        .setDepth(5.3);
      const wingR = this.scene.add
        .ellipse(bx + 3 * bf.s, by, 6 * bf.s, 3.8 * bf.s, bf.c, baseWingAlpha)
        .setAngle(22)
        .setDepth(5.3);

      this.butterflies.push({
        wingL,
        wingR,
        glow,
        xRatio: bf.xR,
        yRatio: bf.yR,
        anchorX: bx,
        anchorY: by,
        ampX: bf.ax,
        ampY: bf.ay,
        speed: bf.sp,
        phase: Phaser.Math.FloatBetween(0, Math.PI * 2),
        scale: bf.s,
        baseGlowAlpha,
        baseWingAlpha,
      });
    }

    // Faint distant glowing motes nestled among the left/right roots
    const rootMotes = isCompact ? 4 : 8;
    for (let i = 0; i < rootMotes; i += 1) {
      const onLeft = i % 2 === 0;
      const mx =
        width *
        (onLeft
          ? Phaser.Math.FloatBetween(0.05, 0.23)
          : Phaser.Math.FloatBetween(0.77, 0.95));
      const my = height * Phaser.Math.FloatBetween(0.62, 0.91);
      const dot = this.scene.add
        .circle(mx, my, Phaser.Math.FloatBetween(1.1, 1.9), 0x5eead4, 0.16)
        .setDepth(4.8);
      this.particles.push({
        shape: dot,
        vy: Phaser.Math.FloatBetween(2.5, 5.5),
        vx: Phaser.Math.FloatBetween(-2, 2),
        phase: Phaser.Math.FloatBetween(0, Math.PI * 2),
        baseAlpha: Phaser.Math.FloatBetween(0.11, 0.2),
      });
    }
  }
}
