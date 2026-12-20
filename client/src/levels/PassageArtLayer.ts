import Phaser from "phaser";
import type { StoneBlockSpec } from "./AwakeningArtLayer";
import type { RoomBlueprint } from "./LevelTypes";
import {
  SHELTER_ASSET_KEYS,
  SHELTER_ASSET_MANIFEST,
  prepareShelterTextures,
  type ShelterAtlasFrameSpec,
} from "./ShelterAssetManifest";

type DriftingFx = {
  sprite: Phaser.GameObjects.Image;
  baseX: number;
  vy: number;
  phase: number;
  speed: number;
  baseAlpha: number;
  ampAlpha: number;
  minY: number;
  resetY: number;
  bobX: number;
};

type PulsingGlow = {
  sprite: Phaser.GameObjects.Image;
  baseAlpha: number;
  ampAlpha: number;
  baseScale: number;
  ampScale: number;
  phase: number;
  speed: number;
};

type SpinningGear = {
  sprite: Phaser.GameObjects.Image;
  speedDegPerSec: number;
};

const OCULUS_TEX_KEY = "passage-rose-oculus-v1";
const BANNER_TEX_KEY = "passage-crimson-banner-v1";
const GEAR_TEX_KEY = "passage-stone-gear-v1";
const CRIMSON_BLOOM_TEX_KEY = "passage-crimson-bloom-v1";

/**
 * Hand-painted atmospheric visual environment for Stage 3: THE FORGOTTEN PASSAGE (`room_03`).
 *
 * Recreates the attached concept direction using our uploaded hand-painted atlases tinted to
 * deep cerulean-teal subterranean ruin tones contrasted by warm amber lanterns, soaring Gothic
 * stonework, hanging crimson banners/cave blooms, the distant Rose Oculus window, turning
 * ancient gearwheels, misty waterfalls, and sunken teal cistern vaults.
 */
export class PassageArtLayer {
  private readonly ownedObjects: Phaser.GameObjects.GameObject[] = [];
  private readonly driftingFx: DriftingFx[] = [];
  private readonly pulsingGlows: PulsingGlow[] = [];
  private readonly spinningGears: SpinningGear[] = [];
  private readonly lanternRigs: Array<{
    container: Phaser.GameObjects.Container;
    glow: Phaser.GameObjects.Image;
    phaseOffset: number;
  }> = [];
  private readonly waterSurfaces: Phaser.GameObjects.Graphics[] = [];
  private readonly waterCaustics: Phaser.GameObjects.Graphics[] = [];
  private readonly waterfallStreams: Array<{
    inner: Phaser.GameObjects.Image;
    mist: Phaser.GameObjects.Image;
    baseY: number;
    baseAlpha: number;
    phase: number;
  }> = [];
  private readonly swayingVines: Array<{
    container: Phaser.GameObjects.Container;
    phase: number;
    ampDeg: number;
  }> = [];
  private readonly caveButterflies: Array<{
    wingL: Phaser.GameObjects.Ellipse;
    wingR: Phaser.GameObjects.Ellipse;
    glow: Phaser.GameObjects.Arc;
    anchorX: number;
    anchorY: number;
    ampX: number;
    ampY: number;
    speed: number;
    phase: number;
    scale: number;
  }> = [];
  private readonly frameLookup = new Map<string, ShelterAtlasFrameSpec>();
  private animPhase = 0;

  constructor(private readonly scene: Phaser.Scene) {
    for (const entry of SHELTER_ASSET_MANIFEST) {
      if (entry.frames) {
        for (const [name, spec] of Object.entries(entry.frames)) {
          this.frameLookup.set(`${entry.key}:${name}`, spec);
        }
      }
    }
  }

  private trackObj<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.ownedObjects.push(obj);
    return obj;
  }

  private getDeckFrac(textureKey: string, frameName: string, fallback = 0.12): number {
    return this.frameLookup.get(`${textureKey}:${frameName}`)?.deckOffsetFrac ?? fallback;
  }

  destroy(): void {
    for (const obj of this.ownedObjects) {
      obj.destroy();
    }
    this.ownedObjects.length = 0;
    this.driftingFx.length = 0;
    this.pulsingGlows.length = 0;
    this.spinningGears.length = 0;
    this.lanternRigs.length = 0;
    this.waterSurfaces.length = 0;
    this.waterCaustics.length = 0;
    this.waterfallStreams.length = 0;
    this.swayingVines.length = 0;
    this.caveButterflies.length = 0;
  }

  build(blueprint: RoomBlueprint): void {
    const ready = prepareShelterTextures(this.scene);
    this.ensurePassageTextures();

    const { worldWidth, worldHeight, colliders, climbZones, waterZones, metalZones } = blueprint;
    const blocks: StoneBlockSpec[] = colliders;

    this.createParallaxBackdrop(worldWidth, worldHeight, ready);
    this.createMonumentalBackgroundArchitecture(worldWidth, waterZones, ready);
    if (ready && this.scene.textures.exists(SHELTER_ASSET_KEYS.CLIMB_ROOTS)) {
      this.createStructuralPillarsAndClimbs(worldWidth, climbZones);
    }
    if (ready && this.scene.textures.exists(SHELTER_ASSET_KEYS.PLATFORM_TILES)) {
      this.createTerrainAndWater(worldWidth, worldHeight, blocks, waterZones, metalZones);
    }
    if (ready && this.scene.textures.exists(SHELTER_ASSET_KEYS.DECORATIONS)) {
      this.createPassageDetailsAndLanterns(blueprint);
    }
    if (ready && this.scene.textures.exists(SHELTER_ASSET_KEYS.FX_SHEET)) {
      this.createAmbientParticlesAndRays(blueprint);
    }
    if (ready && this.scene.textures.exists(SHELTER_ASSET_KEYS.FG_ROOTS)) {
      this.createForegroundFraming(worldWidth);
    }
  }

  update(deltaMs: number): void {
    const dt = Math.min(deltaMs, 50) / 1000;
    this.animPhase += dt * 1.55;

    for (const l of this.lanternRigs) {
      l.container.setAngle(Math.sin(this.animPhase * 0.78 + l.phaseOffset) * 2.4);
      l.glow.setAlpha(0.14 + 0.05 * Math.sin(this.animPhase * 2.2 + l.phaseOffset));
      l.glow.setScale(0.95 + 0.06 * Math.sin(this.animPhase * 1.8 + l.phaseOffset));
    }
    for (let i = 0; i < this.waterSurfaces.length; i += 1) {
      this.waterSurfaces[i].y = Math.sin(this.animPhase * 1.45 + i * 1.3) * 1.4;
    }
    for (let i = 0; i < this.waterCaustics.length; i += 1) {
      this.waterCaustics[i].setAlpha(0.72 + 0.28 * Math.sin(this.animPhase * 1.9 + i * 2.1));
    }
    for (const wf of this.waterfallStreams) {
      wf.phase += dt * 3.1;
      wf.inner.y = wf.baseY + Math.sin(wf.phase) * 3;
      wf.inner.setAlpha(wf.baseAlpha * (0.76 + 0.24 * Math.sin(wf.phase * 1.6)));
      wf.mist.setScale(1 + 0.06 * Math.sin(wf.phase * 0.9), 1 + 0.04 * Math.cos(wf.phase));
      wf.mist.setAlpha(0.18 + 0.06 * Math.sin(wf.phase * 1.2));
    }
    for (const sv of this.swayingVines) {
      sv.container.setAngle(Math.sin(this.animPhase * 0.65 + sv.phase) * sv.ampDeg);
    }
    for (const g of this.spinningGears) {
      g.sprite.angle += g.speedDegPerSec * dt;
    }
    for (const p of this.pulsingGlows) {
      p.phase += dt * p.speed;
      const s = 0.5 + 0.5 * Math.sin(p.phase);
      p.sprite.setAlpha(p.baseAlpha + p.ampAlpha * s);
      p.sprite.setScale(p.baseScale + p.ampScale * s);
    }
    for (const d of this.driftingFx) {
      d.phase += dt * d.speed;
      d.sprite.x = d.baseX + d.bobX * Math.sin(d.phase * 0.75);
      d.sprite.y += d.vy * dt;
      d.sprite.setAlpha(d.baseAlpha + d.ampAlpha * (0.5 + 0.5 * Math.sin(d.phase)));
      if (d.vy < 0 && d.sprite.y < d.minY) {
        d.sprite.y = d.resetY;
      } else if (d.vy > 0 && d.sprite.y > d.minY) {
        d.sprite.y = d.resetY;
      }
    }
    for (const b of this.caveButterflies) {
      b.phase += dt * b.speed;
      const x = b.anchorX + Math.sin(b.phase) * b.ampX;
      const y = b.anchorY + Math.sin(b.phase * 1.7 + 0.6) * b.ampY;
      const flap = 0.35 + Math.abs(Math.sin(b.phase * 7.6)) * 0.85;
      b.glow.setPosition(x, y);
      b.wingL.setPosition(x - 3 * b.scale * flap, y).setScale(flap * b.scale, b.scale);
      b.wingR.setPosition(x + 3 * b.scale * flap, y).setScale(flap * b.scale, b.scale);
    }
  }

  private ensurePassageTextures(): void {
    if (!this.scene.textures.exists(OCULUS_TEX_KEY)) {
      const tex = this.scene.textures.createCanvas(OCULUS_TEX_KEY, 440, 440);
      if (tex) {
        const ctx = tex.getContext();
        const cx = 220;
        const cy = 220;
        const grad = ctx.createRadialGradient(cx, cy, 18, cx, cy, 200);
        grad.addColorStop(0, "rgba(103, 232, 249, 0.88)");
        grad.addColorStop(0.52, "rgba(20, 148, 175, 0.44)");
        grad.addColorStop(0.84, "rgba(14, 72, 92, 0.22)");
        grad.addColorStop(1, "rgba(8, 22, 32, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, 200, 0, Math.PI * 2);
        ctx.fill();

        // Ornate Gothic stone tracery rings & spokes
        ctx.strokeStyle = "#17313d";
        ctx.lineWidth = 20;
        ctx.beginPath();
        ctx.arc(cx, cy, 168, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = "#2b5263";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(cx, cy, 158, 0, Math.PI * 2);
        ctx.stroke();

        ctx.lineWidth = 10;
        ctx.strokeStyle = "#122731";
        for (let i = 0; i < 8; i += 1) {
          const ang = (Math.PI * i) / 4;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(ang) * 32, cy + Math.sin(ang) * 32);
          ctx.lineTo(cx + Math.cos(ang) * 165, cy + Math.sin(ang) * 165);
          ctx.stroke();

          // Trefoil archlets around rim
          const px = cx + Math.cos(ang + Math.PI / 8) * 124;
          const py = cy + Math.sin(ang + Math.PI / 8) * 124;
          ctx.beginPath();
          ctx.arc(px, py, 24, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(cx, cy, 46, 0, Math.PI * 2);
        ctx.stroke();
        tex.refresh();
      }
    }

    if (!this.scene.textures.exists(BANNER_TEX_KEY)) {
      const tex = this.scene.textures.createCanvas(BANNER_TEX_KEY, 68, 140);
      if (tex) {
        const ctx = tex.getContext();
        // Hanging brass bar
        ctx.fillStyle = "#5c4328";
        ctx.fillRect(4, 4, 60, 7);
        ctx.fillStyle = "#a17c47";
        ctx.fillRect(6, 5, 56, 2);

        // Rich burgundy-plum banner body
        const bGrad = ctx.createLinearGradient(0, 12, 0, 134);
        bGrad.addColorStop(0, "#5b1c3e");
        bGrad.addColorStop(0.65, "#421534");
        bGrad.addColorStop(1, "#2a0e24");
        ctx.fillStyle = bGrad;
        ctx.beginPath();
        ctx.moveTo(10, 11);
        ctx.lineTo(58, 11);
        ctx.lineTo(58, 108);
        ctx.lineTo(34, 134);
        ctx.lineTo(10, 108);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = "#d9a94e";
        ctx.lineWidth = 2;
        ctx.stroke();

        // Woven gold labyrinth diamond crest
        ctx.strokeStyle = "#f5d078";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(34, 38);
        ctx.lineTo(46, 58);
        ctx.lineTo(34, 78);
        ctx.lineTo(22, 58);
        ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(34, 58, 5, 0, Math.PI * 2);
        ctx.stroke();
        tex.refresh();
      }
    }

    if (!this.scene.textures.exists(GEAR_TEX_KEY)) {
      const tex = this.scene.textures.createCanvas(GEAR_TEX_KEY, 196, 196);
      if (tex) {
        const ctx = tex.getContext();
        const cx = 98;
        const cy = 98;
        ctx.fillStyle = "#2b383d";
        ctx.strokeStyle = "#586e75";
        ctx.lineWidth = 3;

        for (let i = 0; i < 10; i += 1) {
          const ang = (Math.PI * 2 * i) / 10;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(ang);
          ctx.fillRect(-11, -90, 22, 20);
          ctx.strokeRect(-11, -90, 22, 20);
          ctx.restore();
        }
        ctx.beginPath();
        ctx.arc(cx, cy, 72, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.globalCompositeOperation = "destination-out";
        for (let i = 0; i < 6; i += 1) {
          const ang = (Math.PI * 2 * i) / 6;
          ctx.beginPath();
          ctx.arc(cx + Math.cos(ang) * 40, cy + Math.sin(ang) * 40, 13, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(cx, cy, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalCompositeOperation = "source-over";

        ctx.strokeStyle = "#7a959c";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(cx, cy, 20, 0, Math.PI * 2);
        ctx.stroke();
        tex.refresh();
      }
    }

    if (!this.scene.textures.exists(CRIMSON_BLOOM_TEX_KEY)) {
      const tex = this.scene.textures.createCanvas(CRIMSON_BLOOM_TEX_KEY, 132, 92);
      if (tex) {
        const ctx = tex.getContext();
        const spots = [
          { x: 26, y: 22, r: 16, c: "#6b1838" },
          { x: 48, y: 32, r: 19, c: "#881f47" },
          { x: 74, y: 26, r: 17, c: "#5e1633" },
          { x: 96, y: 36, r: 14, c: "#9d2856" },
          { x: 38, y: 54, r: 13, c: "#a83260" },
          { x: 64, y: 52, r: 16, c: "#781d40" },
          { x: 84, y: 60, r: 11, c: "#bf3b6e" },
        ];
        for (const s of spots) {
          const g = ctx.createRadialGradient(s.x - 3, s.y - 3, 2, s.x, s.y, s.r);
          g.addColorStop(0, s.c);
          g.addColorStop(1, "rgba(42, 10, 26, 0.25)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
        // Fine trailing vine tendrils
        ctx.strokeStyle = "#3e1d2e";
        ctx.lineWidth = 2;
        for (const vx of [28, 56, 86]) {
          ctx.beginPath();
          ctx.moveTo(vx, 34);
          ctx.quadraticCurveTo(vx + 6, 62, vx - 4, 86);
          ctx.stroke();
        }
        tex.refresh();
      }
    }
  }

  private createParallaxBackdrop(
    worldWidth: number,
    worldHeight: number,
    ready: boolean
  ): void {
    // Deep cerulean-slate cavern gradient base (zero flat pure-black areas)
    const sky = this.trackObj(this.scene.add.graphics().setDepth(-32));
    sky.fillGradientStyle(0x040b11, 0x040b11, 0x0c242e, 0x0c242e, 1);
    sky.fillRect(0, 0, worldWidth, worldHeight);

    if (!ready) {
      return;
    }

    // 1. Far hollow-ruins parallax span tinted cool ocean-teal across the full 5200px breadth
    const spanW = 1920;
    for (let i = 0; i < 3; i += 1) {
      this.trackObj(
        this.scene.add
          .image(-40 + i * (spanW - 40), 10, SHELTER_ASSET_KEYS.BG_FAR)
          .setOrigin(0, 0)
          .setCrop(0, 0, 2890, 1185)
          .setDisplaySize(spanW, 1080)
          .setFlipX(i % 2 === 1)
          .setTint(0x74b7c7)
          .setScrollFactor(0.16, 0.28)
          .setAlpha(0.95)
          .setDepth(-26)
      );
    }

    // Towering Rose Oculus Cathedral Window behind Broken Aqueduct
    this.trackObj(
      this.scene.add
        .image(1540, 295, OCULUS_TEX_KEY)
        .setDisplaySize(390, 390)
        .setScrollFactor(0.32, 0.44)
        .setAlpha(0.92)
        .setDepth(-22)
    );

    // 2. Midground stone arches & ancient aqueduct silhouettes
    const midKey = this.scene.textures.exists(SHELTER_ASSET_KEYS.BG_MID_SOFT)
      ? SHELTER_ASSET_KEYS.BG_MID_SOFT
      : SHELTER_ASSET_KEYS.BG_MID;
    for (let i = 0; i < 3; i += 1) {
      const mid = this.trackObj(
        this.scene.add
          .image(-40 + i * 1950, 95, midKey)
          .setOrigin(0, 0)
          .setDisplaySize(2040, 1040)
          .setFlipX(i % 2 === 1)
          .setTint(0x69a2af)
          .setScrollFactor(0.38, 0.56)
          .setAlpha(0.84)
          .setDepth(-18)
      );
      if (midKey === SHELTER_ASSET_KEYS.BG_MID) {
        mid.setCrop(0, 0, 2890, 1185);
      }
    }

    // Distant rotating ancient cogwheel silhouettes behind Mechanism Hall
    for (const bgGear of [
      { x: 2560, y: 690, size: 220, speed: -8, alpha: 0.24 },
      { x: 3580, y: 520, size: 255, speed: 9.5, alpha: 0.3 },
      { x: 3745, y: 605, size: 165, speed: -14, alpha: 0.26 },
    ]) {
      const sprite = this.trackObj(
        this.scene.add
          .image(bgGear.x, bgGear.y, GEAR_TEX_KEY)
          .setDisplaySize(bgGear.size, bgGear.size)
          .setTint(0x6fb1bd)
          .setAlpha(bgGear.alpha)
          .setDepth(-4)
      );
      this.spinningGears.push({ sprite, speedDegPerSec: bgGear.speed });
    }
  }

  private createMonumentalBackgroundArchitecture(
    worldWidth: number,
    waterZones: Array<{ x: number; y: number; width: number; height: number }>,
    ready: boolean
  ): void {
    if (!ready) {
      return;
    }

    // Background aqueduct arches, vaulted alcoves & tall ruined viaduct piers
    const landmarks = [
      // Entrance Portal & Ruined Sanctum (removed obsolete left-middle alcove doorway)
      { key: SHELTER_ASSET_KEYS.LANDMARKS, frame: "lm_portal_arch", x: 135, y: 904, w: 240, h: 215, d: 0.9, a: 0.98, flip: false },
      // West Cistern Vault Arch under Broken Aqueduct
      { key: SHELTER_ASSET_KEYS.LANDMARKS, frame: "lm_stone_bridge", x: 770, y: 1010, w: 310, h: 185, d: 1.8, a: 0.92, flip: false },
      { key: SHELTER_ASSET_KEYS.LANDMARKS, frame: "lm_sacred_arch", x: 865, y: 652, w: 225, h: 195, d: 0.85, a: 0.84, flip: false },
      // Broken Aqueduct Colonnade Arches beneath main viaduct
      { key: SHELTER_ASSET_KEYS.LANDMARKS, frame: "lm_sacred_arch", x: 1270, y: 952, w: 255, h: 250, d: 0.85, a: 0.82, flip: false },
      { key: SHELTER_ASSET_KEYS.LANDMARKS, frame: "lm_sacred_arch", x: 1680, y: 952, w: 265, h: 250, d: 0.85, a: 0.84, flip: true },
      // Hidden Sunken Vault Bridge (removed obsolete middle alcove doorway)
      { key: SHELTER_ASSET_KEYS.LANDMARKS, frame: "lm_stone_bridge", x: 2045, y: 1055, w: 350, h: 190, d: 1.8, a: 0.9, flip: true },
      // Vertical Labyrinth & High Rose Secret Shrine
      { key: SHELTER_ASSET_KEYS.LANDMARKS, frame: "lm_sacred_arch", x: 2610, y: 402, w: 230, h: 200, d: 0.85, a: 0.92, flip: false },
      { key: SHELTER_ASSET_KEYS.LANDMARKS, frame: "lm_knight_statue", x: 2875, y: 622, w: 145, h: 155, d: 0.95, a: 0.92, flip: false },
      // Mechanism Hall Workshop Alcoves & Radiant Crystal Shrine Atrium (middle arch at 2950 removed)
      { key: SHELTER_ASSET_KEYS.LANDMARKS, frame: "lm_workshop_alcove", x: 3255, y: 652, w: 205, h: 165, d: 0.85, a: 0.9, flip: false },
      { key: SHELTER_ASSET_KEYS.HEARTH, frame: "hearth_shrine", x: 3730, y: 387, w: 230, h: 190, d: 1.0, a: 0.94, flip: false },
      { key: SHELTER_ASSET_KEYS.LANDMARKS, frame: "lm_sacred_arch", x: 3895, y: 387, w: 185, h: 165, d: 0.8, a: 0.85, flip: true },
      { key: SHELTER_ASSET_KEYS.LANDMARKS, frame: "lm_workshop_alcove", x: 4370, y: 842, w: 215, h: 170, d: 0.8, a: 0.86, flip: true },
      // Far-Right Grand Passage Exit Portal
      { key: SHELTER_ASSET_KEYS.LANDMARKS, frame: "lm_portal_arch", x: 5065, y: 904, w: 245, h: 218, d: 0.9, a: 0.98, flip: true },
    ];
    for (const lm of landmarks) {
      const sprite = this.trackObj(
        this.scene.add
          .image(lm.x, lm.y, lm.key, lm.frame)
          .setOrigin(0.5, 1)
          .setDisplaySize(lm.w, lm.h)
          .setFlipX(lm.flip)
          .setTint(lm.frame === "lm_portal_arch" ? 0xb4e9f2 : 0x8cc6d4)
          .setAlpha(lm.a)
          .setDepth(lm.d)
      );
      if (lm.frame === "hearth_shrine") {
        sprite.setOrigin(0.5, this.getDeckFrac(SHELTER_ASSET_KEYS.HEARTH, "hearth_shrine", 0.96));
      }
    }

    // Remaining layered waterfalls with soft mist & splash glow (1475 & 3480 removed)
    for (const wf of [
      { x: 770, y: 965, w: 135, h: 315, a: 0.72 },
      { x: 1875, y: 1020, w: 165, h: 420, a: 0.8 },
    ]) {
      this.trackObj(
        this.scene.add
          .image(wf.x, wf.y, SHELTER_ASSET_KEYS.DECORATIONS, "dec_waterfall_prop")
          .setOrigin(0.5, 1)
          .setDisplaySize(wf.w, wf.h)
          .setTint(0x88e5ee)
          .setAlpha(wf.a)
          .setDepth(0.52)
      );
      const inner = this.trackObj(
        this.scene.add
          .image(wf.x + 2, wf.y - 4, SHELTER_ASSET_KEYS.DECORATIONS, "dec_waterfall_prop")
          .setOrigin(0.5, 1)
          .setDisplaySize(wf.w * 0.56, wf.h * 0.94)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setTint(0x67e8f9)
          .setAlpha(0.24)
          .setDepth(0.55)
      );
      const mist = this.trackObj(
        this.scene.add
          .image(wf.x, wf.y - 12, SHELTER_ASSET_KEYS.FX_SHEET, "fx_cyan_orb")
          .setDisplaySize(wf.w * 1.45, 78)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(0.2)
          .setDepth(4.12)
      );
      this.waterfallStreams.push({
        inner,
        mist,
        baseY: wf.y - 4,
        baseAlpha: 0.24,
        phase: wf.x * 0.01,
      });
    }

    // Hanging crimson-purple Passage heraldic banners (varied sizes & placement)
    for (const bx of [
      { x: 345, y: 690, w: 50, h: 104, a: 0.9 },
      { x: 1025, y: 678, w: 46, h: 96, a: 0.86 },
      { x: 2225, y: 685, w: 56, h: 118, a: 0.92 },
      { x: 2805, y: 650, w: 48, h: 100, a: 0.85 },
      { x: 3175, y: 678, w: 54, h: 110, a: 0.9 },
      { x: 4720, y: 785, w: 58, h: 122, a: 0.94 },
    ]) {
      if (bx.x > worldWidth - 60) continue;
      this.trackObj(
        this.scene.add
          .image(bx.x, bx.y, BANNER_TEX_KEY)
          .setOrigin(0.5, 0)
          .setDisplaySize(bx.w, bx.h)
          .setAlpha(bx.a)
          .setDepth(1.4)
      );
    }

    // Distant submerged arches & root silhouettes in the lower abyss (y = 980..1280)
    for (const sub of [
      { x: 520, y: 1245, w: 280, h: 240, flip: false, a: 0.28 },
      { x: 1320, y: 1260, w: 320, h: 260, flip: true, a: 0.26 },
      { x: 2460, y: 1255, w: 310, h: 250, flip: false, a: 0.28 },
      { x: 3560, y: 1265, w: 340, h: 265, flip: true, a: 0.26 },
      { x: 4480, y: 1250, w: 290, h: 245, flip: false, a: 0.28 },
    ]) {
      this.trackObj(
        this.scene.add
          .image(sub.x, sub.y, SHELTER_ASSET_KEYS.LANDMARKS, "lm_sacred_arch")
          .setOrigin(0.5, 1)
          .setDisplaySize(sub.w, sub.h)
          .setFlipX(sub.flip)
          .setTint(0x285a68)
          .setAlpha(sub.a)
          .setDepth(1.55)
      );
    }

    // Soft glowing pools under water zones
    for (const wz of waterZones) {
      this.trackObj(
        this.scene.add
          .image(wz.x + wz.width * 0.5, wz.y - 10, SHELTER_ASSET_KEYS.FX_SHEET, "fx_cyan_orb")
          .setDisplaySize(260, 170)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(0.18)
          .setDepth(4.05)
      );
    }
  }

  private createStructuralPillarsAndClimbs(
    worldWidth: number,
    climbZones: Array<{ x: number; y: number; width: number; height: number }>
  ): void {
    // Structural background pillars supporting viaducts and upper terraces
    for (const col of [
      { x: 705, y: 790, h: 250 },
      { x: 1125, y: 790, h: 310 },
      { x: 1525, y: 760, h: 360 },
      { x: 1895, y: 790, h: 340 },
      { x: 2520, y: 620, h: 430 },
      { x: 3145, y: 660, h: 370 },
      { x: 3960, y: 625, h: 440 },
      { x: 4085, y: 830, h: 295 },
      { x: 4145, y: 835, h: 290 },
      { x: 4655, y: 760, h: 310 },
    ]) {
      if (col.x > worldWidth - 50) continue;
      this.trackObj(
        this.scene.add
          .image(col.x, col.y, SHELTER_ASSET_KEYS.CLIMB_ROOTS, "climb_stone_roots")
          .setOrigin(0.5, 0.5)
          .setDisplaySize(102, col.h)
          .setTint(0x7ca7b3)
          .setAlpha(0.84)
          .setDepth(1.1)
      );
    }

    // Grounded stone & root buttress foundation under right-side upper platform (4025..4175, y=685..965)
    this.trackObj(
      this.scene.add
        .image(4115, 972, SHELTER_ASSET_KEYS.DECORATIONS, "dec_broken_pillar")
        .setOrigin(0.5, 1)
        .setDisplaySize(118, 285)
        .setTint(0x74a0ad)
        .setAlpha(0.92)
        .setDepth(1.25)
    );
    this.trackObj(
      this.scene.add
        .image(4110, 706, SHELTER_ASSET_KEYS.CLIMB_ROOTS, "climb_branch_horiz")
        .setOrigin(0.5, 0.5)
        .setDisplaySize(185, 62)
        .setTint(0x6e98a3)
        .setAlpha(0.9)
        .setDepth(1.35)
    );
    this.trackObj(
      this.scene.add
        .image(4115, 970, SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_moss_small")
        .setOrigin(0.5, 0.55)
        .setDisplaySize(165, 44)
        .setTint(0x6c96a2)
        .setAlpha(0.94)
        .setDepth(1.3)
    );

    // Grounding overhead root-stone beam above climbZones[3] (x: 2430) & vaulted lintel above Sealed Passage wall (x: 4540)
    this.trackObj(
      this.scene.add
        .image(2452, 392, SHELTER_ASSET_KEYS.CLIMB_ROOTS, "climb_branch_horiz")
        .setOrigin(0.5, 0.5)
        .setDisplaySize(210, 74)
        .setTint(0x6e98a3)
        .setAlpha(0.88)
        .setDepth(2.5)
    );
    this.trackObj(
      this.scene.add
        .image(4540, 128, SHELTER_ASSET_KEYS.LANDMARKS, "lm_sacred_arch")
        .setOrigin(0.5, 0)
        .setDisplaySize(240, 175)
        .setTint(0x558492)
        .setAlpha(0.75)
        .setDepth(2.3)
    );

    // Every climbable shaft gets an organic, gently curved vine anchored from top to bottom
    for (let i = 0; i < climbZones.length; i += 1) {
      const cz = climbZones[i];
      const cx = cz.x + cz.width * 0.5;
      const topY = cz.y;
      const len = Math.max(85, cz.height);

      const vineContainer = this.trackObj(
        this.scene.add.container(cx, topY).setDepth(2.75)
      );

      // Organic curved stem + side tendrils + leaves matching the full climbable length
      const stemGfx = this.scene.add.graphics();
      stemGfx.lineStyle(3.5, 0x224b45, 0.88);
      stemGfx.beginPath();
      stemGfx.moveTo(0, 0);
      const steps = Math.max(6, Math.floor(len / 48));
      for (let s = 1; s <= steps; s += 1) {
        const sy = (len * s) / steps;
        const sx = Math.sin(s * 1.15 + i) * 5;
        stemGfx.lineTo(sx, sy);
      }
      stemGfx.strokePath();

      // Subtle foliage accents along the vine
      stemGfx.fillStyle(0x2d6a5e, 0.9);
      for (let ly = 42; ly < len - 24; ly += 64) {
        const dir = ((ly / 64 + i) | 0) % 2 === 0 ? 1 : -1;
        stemGfx.fillEllipse(dir * 9, ly, 12, 5);
      }
      vineContainer.add(stemGfx);

      const twisted = this.scene.add
        .image(0, 0, SHELTER_ASSET_KEYS.CLIMB_ROOTS, "climb_vine_twisted")
        .setOrigin(0.5, 0)
        .setDisplaySize(46, len)
        .setFlipX(i % 2 === 1)
        .setTint(0x7fb5aa);
      const rope = this.scene.add
        .image(i % 2 === 0 ? 4 : -4, 4, SHELTER_ASSET_KEYS.CLIMB_ROOTS, "climb_rope_vine")
        .setOrigin(0.5, 0)
        .setDisplaySize(24, Math.max(80, len - 4))
        .setAlpha(0.92);

      vineContainer.add([twisted, rope]);
      this.swayingVines.push({
        container: vineContainer,
        phase: i * 1.35,
        ampDeg: 0.75,
      });
    }
  }

  private createTerrainAndWater(
    worldWidth: number,
    worldHeight: number,
    blocks: StoneBlockSpec[],
    waterZones: Array<{ x: number; y: number; width: number; height: number }>,
    metalZones: Array<{ x: number; y: number; width: number; height: number }>
  ): void {
    const terrainBack = this.trackObj(this.scene.add.graphics().setDepth(2));

    // Continuous sculpted natural cave ceiling across full width (replaces flat ceiling strip)
    const ceilingGfx = this.trackObj(this.scene.add.graphics().setDepth(2.18));
    ceilingGfx.fillStyle(0x061016, 1);
    ceilingGfx.beginPath();
    ceilingGfx.moveTo(0, 0);
    ceilingGfx.lineTo(worldWidth, 0);
    for (let cx = worldWidth; cx >= 0; cx -= 130) {
      const dip = 114 + Math.sin(cx * 0.009) * 18 + Math.cos(cx * 0.023) * 10;
      ceilingGfx.lineTo(cx, dip);
    }
    ceilingGfx.closePath();
    ceilingGfx.fillPath();

    // Inverted mossy cavern rock overhang tiles blended continuously into the ceiling & side walls
    let ceilX = -20;
    let cIdx = 0;
    while (ceilX < worldWidth + 40) {
      const frame = cIdx % 2 === 0 ? "plat_moss_long" : "plat_moss_med";
      const tileW = frame === "plat_moss_long" ? 410 : 300;
      const yOffset = 122 + (cIdx % 3) * 8;
      this.trackObj(
        this.scene.add
          .image(ceilX, yOffset, SHELTER_ASSET_KEYS.PLATFORM_TILES, frame)
          .setOrigin(0, 0.86)
          .setDisplaySize(tileW, 134)
          .setFlipY(true)
          .setFlipX(cIdx % 3 === 1)
          .setTint(0x527a87)
          .setAlpha(0.94)
          .setDepth(2.24)
      );
      ceilX += tileW - 42;
      cIdx += 1;
    }

    // Translucent submerged abyss below playable platforms
    terrainBack.fillGradientStyle(0x07161e, 0x07161e, 0x040a0f, 0x040a0f, 0.58, 0.58, 0.94, 0.94);
    terrainBack.fillRect(0, 995, worldWidth, worldHeight - 995);

    // Subtle abyssal water shimmer lines & distant cyan glow beneath platforms
    terrainBack.fillStyle(0x2dd4bf, 0.08);
    for (const rx of [420, 1280, 2060, 2940, 3860, 4640]) {
      terrainBack.fillEllipse(rx, 1085, 340, 16);
    }

    // Organic, varied overhead root boughs & sparse landmark crimson blooms (no repeating grid)
    const rootBoughs = [
      { x: 185, y: 108, w: 340, h: 104, flip: false, rot: -0.02 },
      { x: 640, y: 102, w: 310, h: 92, flip: true, rot: 0.03 },
      { x: 1080, y: 112, w: 370, h: 108, flip: false, rot: -0.01 },
      { x: 1560, y: 104, w: 330, h: 96, flip: true, rot: 0.02 },
      { x: 2040, y: 110, w: 350, h: 102, flip: false, rot: -0.02 },
      { x: 2560, y: 102, w: 380, h: 110, flip: true, rot: 0.01 },
      { x: 3060, y: 108, w: 320, h: 94, flip: false, rot: -0.03 },
      { x: 3590, y: 104, w: 360, h: 106, flip: true, rot: 0.02 },
      { x: 4120, y: 112, w: 340, h: 98, flip: false, rot: -0.01 },
      { x: 4680, y: 106, w: 380, h: 108, flip: true, rot: 0.02 },
    ];
    for (const rb of rootBoughs) {
      if (rb.x > worldWidth - 60) continue;
      this.trackObj(
        this.scene.add
          .image(rb.x, rb.y, SHELTER_ASSET_KEYS.CLIMB_ROOTS, "climb_branch_horiz")
          .setOrigin(0.5, 0.5)
          .setDisplaySize(rb.w, rb.h)
          .setFlipX(rb.flip)
          .setRotation(rb.rot)
          .setTint(0x63858e)
          .setAlpha(0.82)
          .setDepth(2.2)
      );
    }

    for (const bl of [
      { x: 420, y: 102, w: 120, h: 84, flip: false },
      { x: 1470, y: 106, w: 144, h: 98, flip: true },
      { x: 2630, y: 100, w: 136, h: 92, flip: false },
      { x: 3730, y: 104, w: 148, h: 100, flip: true },
      { x: 4860, y: 106, w: 124, h: 86, flip: false },
    ]) {
      if (bl.x > worldWidth - 60) continue;
      this.trackObj(
        this.scene.add
          .image(bl.x, bl.y, CRIMSON_BLOOM_TEX_KEY)
          .setOrigin(0.5, 0)
          .setDisplaySize(bl.w, bl.h)
          .setFlipX(bl.flip)
          .setAlpha(0.84)
          .setDepth(2.35)
      );
    }

    for (const b of blocks) {
      // 1. Vertical walls & divider columns (width <= 80 && height >= 90)
      if (b.width <= 80 && b.height >= 90) {
        terrainBack.fillStyle(0x101c22, 1);
        terrainBack.fillRect(b.left, b.top, b.width, b.height);
        const step = 120;
        const count = Math.max(1, Math.ceil(b.height / step));
        for (let i = 0; i < count; i += 1) {
          const segY = b.top + i * step;
          const remH = Math.min(144, b.top + b.height - segY + 10);
          this.trackObj(
            this.scene.add
              .image(b.left + b.width / 2, segY, SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_pillar_wall")
              .setOrigin(0.5, 0)
              .setDisplaySize(b.width + 14, remH)
              .setTint(0x88b0bd)
              .setDepth(2.6)
          );
        }
        continue;
      }

      // 2. Swim-out cistern stone steps
      if (b.width <= 56 && b.top >= 900 && b.height < 120) {
        terrainBack.fillStyle(0x122129, 1);
        terrainBack.fillRect(b.left, b.top, b.width, b.height);
        this.trackObj(
          this.scene.add
            .image(b.left + b.width / 2, b.top, SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_stone_steps")
            .setOrigin(0.5, this.getDeckFrac(SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_stone_steps", 0.097))
            .setDisplaySize(b.width + 14, 52)
            .setTint(0x8bb6c4)
            .setDepth(2.9)
        );
        continue;
      }

      // 3. Deep ground blocks & stone stair buttresses
      if (b.height >= 70) {
        if (b.width <= 135) {
          this.trackObj(
            this.scene.add
              .image(b.left + b.width / 2, b.top + 8, SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_pillar_wall")
              .setOrigin(0.5, 0)
              .setDisplaySize(b.width + 10, b.height - 8)
              .setTint(0x7099a6)
              .setDepth(2.4)
          );
        } else {
          terrainBack.fillStyle(0x0a141a, 1);
          terrainBack.fillRect(b.left, b.top + 18, b.width, Math.max(12, b.height - 18));
        }
        if (b.width >= 160 && b.height >= 160) {
          for (let sx = b.left + 85; sx < b.left + b.width - 25; sx += 175) {
            this.trackObj(
              this.scene.add
                .image(sx, b.top + 56, SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_pillar_wall")
                .setOrigin(0.5, 0)
                .setDisplaySize(220, Math.min(340, b.height - 56))
                .setTint(0x2d4854)
                .setAlpha(0.36)
                .setDepth(2.15)
            );
          }
        }
      }

      this.dressHorizontalStoneDeck(b);
    }

    // Metal echo grates in stealth vaults
    const metalGfx = this.trackObj(this.scene.add.graphics().setDepth(3.15));
    for (const m of metalZones) {
      metalGfx.fillStyle(0x1f2d36, 0.95);
      metalGfx.fillRect(m.x, m.y, m.width, 10);
      metalGfx.lineStyle(1.6, 0x64748b, 0.8);
      metalGfx.strokeRect(m.x, m.y, m.width, 10);
      for (let gx = m.x + 12; gx < m.x + m.width - 6; gx += 16) {
        metalGfx.lineBetween(gx, m.y + 1, gx, m.y + 9);
      }
    }

    // Reflective cyan subterranean water pools with caustic bands, illuminated edges & ripples
    for (const wz of waterZones) {
      this.trackObj(
        this.scene.add
          .rectangle(
            wz.x + wz.width / 2,
            wz.y + wz.height / 2 + 4,
            wz.width,
            wz.height - 4,
            0x093b4d,
            0.54
          )
          .setDepth(4.2)
      );
      // Soft turquoise inner depth glow
      this.trackObj(
        this.scene.add
          .ellipse(
            wz.x + wz.width / 2,
            wz.y + wz.height * 0.45,
            wz.width * 0.86,
            wz.height * 0.68,
            0x2dd4bf,
            0.14
          )
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(4.24)
      );
      // Animated caustic shimmer ribbons inside pool
      const caustics = this.trackObj(this.scene.add.graphics().setDepth(4.3));
      caustics.fillStyle(0x67e8f9, 0.14);
      for (let rx = wz.x + 28; rx < wz.x + wz.width - 28; rx += 54) {
        caustics.fillEllipse(rx, wz.y + wz.height * 0.36, 36, 6);
        caustics.fillEllipse(rx + 22, wz.y + wz.height * 0.64, 28, 5);
      }
      this.waterCaustics.push(caustics);

      const surface = this.trackObj(this.scene.add.graphics().setDepth(4.4));
      this.waterSurfaces.push(surface);
      surface.fillStyle(0x67e8f9, 0.28);
      surface.fillEllipse(wz.x + wz.width / 2, wz.y + 4, wz.width - 10, 9);
      surface.lineStyle(1.4, 0x99f6e4, 0.48);
      surface.lineBetween(wz.x + 8, wz.y + 2, wz.x + wz.width - 8, wz.y + 2);
    }
  }

  private dressHorizontalStoneDeck(b: StoneBlockSpec): void {
    if (b.width <= 156) {
      const frame = b.top >= 740 ? "plat_broken_stair" : "plat_moss_small";
      this.trackObj(
        this.scene.add
          .image(b.left + b.width / 2, b.top, SHELTER_ASSET_KEYS.PLATFORM_TILES, frame)
          .setOrigin(0.5, this.getDeckFrac(SHELTER_ASSET_KEYS.PLATFORM_TILES, frame, 0.115))
          .setDisplaySize(b.width + 18, 66)
          .setTint(0x90bbc7)
          .setDepth(3)
      );
      return;
    }

    let cursorX = b.left;
    let idx = 0;
    const endX = b.left + b.width;
    const tileH = b.height >= 120 ? 114 : 88;
    const seq = ["plat_moss_long", "plat_moss_med"];

    while (cursorX < endX - 6) {
      const rem = endX - cursorX;
      let frame = seq[idx % seq.length];
      let targetW = frame === "plat_moss_long" ? 390 : 285;
      let isLast = false;

      if (rem <= 290) {
        frame = "plat_moss_med";
        targetW = Math.max(84, rem + 12);
        isLast = true;
      }

      this.trackObj(
        this.scene.add
          .image(cursorX - 4, b.top, SHELTER_ASSET_KEYS.PLATFORM_TILES, frame)
          .setOrigin(0, this.getDeckFrac(SHELTER_ASSET_KEYS.PLATFORM_TILES, frame, 0.14))
          .setDisplaySize(targetW, tileH)
          .setTint(b.mossyTop ? 0x8ec3ce : 0x7a9da8)
          .setDepth(2.85 + (idx % 2) * 0.03)
      );
      if (isLast) break;
      cursorX += Math.max(48, targetW - 20);
      idx += 1;
    }
  }

  private createPassageDetailsAndLanterns(blueprint: RoomBlueprint): void {
    // Broken pillars, rune stones, mushrooms, ferns, mossy floor accents, and crimson cave blooms
    for (const p of [
      { x: 585, y: 750, w: 82, h: 175, flip: false },
      { x: 1035, y: 652, w: 78, h: 170, flip: true },
      { x: 1845, y: 567, w: 84, h: 185, flip: false },
      { x: 2375, y: 842, w: 86, h: 195, flip: true },
      { x: 4285, y: 662, w: 80, h: 180, flip: false },
      { x: 4840, y: 902, w: 88, h: 205, flip: true },
    ]) {
      this.trackObj(
        this.scene.add
          .image(p.x, p.y, SHELTER_ASSET_KEYS.DECORATIONS, "dec_broken_pillar")
          .setOrigin(0.5, 1)
          .setDisplaySize(p.w, p.h)
          .setFlipX(p.flip)
          .setTint(0x88b4c2)
          .setAlpha(0.88)
          .setDepth(1.4)
      );
    }

    // Crystal clusters, glowing mushrooms & cyan ferns across sunken & viaduct tiers
    for (const dec of [
      { frame: "dec_shrooms_cyan", x: 350, y: 903, w: 50, h: 62 },
      { frame: "dec_cyan_fern", x: 615, y: 903, w: 74, h: 72 },
      { frame: "dec_rune_stone", x: 705, y: 652, w: 66, h: 72 },
      { frame: "dec_shrooms_cyan", x: 915, y: 943, w: 48, h: 58 },
      { frame: "dec_cyan_fern", x: 1500, y: 913, w: 70, h: 66 },
      { frame: "dec_amber_crystal", x: 1620, y: 387, w: 48, h: 54 },
      { frame: "dec_rooted_vase", x: 2150, y: 968, w: 50, h: 60 },
      { frame: "dec_shrooms_cyan", x: 2350, y: 968, w: 50, h: 60 },
      { frame: "dec_rune_stone", x: 2660, y: 402, w: 66, h: 70 },
      { frame: "dec_amber_crystal", x: 3730, y: 368, w: 78, h: 86 },
      { frame: "dec_cyan_fern", x: 4110, y: 688, w: 66, h: 62 },
      { frame: "dec_shrooms_cyan", x: 4175, y: 842, w: 46, h: 56 },
      { frame: "dec_shrooms_amber", x: 4685, y: 763, w: 50, h: 62 },
      { frame: "dec_cyan_fern", x: 4930, y: 903, w: 78, h: 74 },
    ]) {
      const sp = this.trackObj(
        this.scene.add
          .image(dec.x, dec.y, SHELTER_ASSET_KEYS.DECORATIONS, dec.frame)
          .setOrigin(0.5, 1)
          .setDisplaySize(dec.w, dec.h)
          .setAlpha(0.92)
          .setDepth(2.9)
      );
      if (dec.x === 3730) {
        sp.setTint(0x67e8f9);
      }
    }

    // Swaying Warm Amber Lanterns contrasting against cool teal Passage ruins
    const lanternSpots = [
      { x: 235, y: 675 },
      { x: 755, y: 470 },
      { x: 1640, y: 390 },
      { x: 2050, y: 455 },
      { x: 2610, y: 210 },
      { x: 3210, y: 478 },
      { x: 3730, y: 195 },
      { x: 4390, y: 490 },
      { x: 4935, y: 695 },
    ];
    for (let i = 0; i < lanternSpots.length; i += 1) {
      const s = lanternSpots[i];
      if (s.x > blueprint.worldWidth - 40) continue;
      const glow = this.trackObj(
        this.scene.add
          .image(s.x, s.y + 88, SHELTER_ASSET_KEYS.FX_SHEET, "fx_amber_orb")
          .setDisplaySize(190, 190)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(0.16)
          .setDepth(3.6)
      );
      const rig = this.trackObj(this.scene.add.container(s.x, s.y).setDepth(4.5));
      const ch = this.scene.add.graphics();
      ch.lineStyle(2, 0x3b2c20, 0.95);
      ch.lineBetween(0, 0, 0, 34);
      const img = this.scene.add
        .image(0, 30, SHELTER_ASSET_KEYS.DECORATIONS, "dec_lantern")
        .setOrigin(0.5, 0)
        .setDisplaySize(44, 56);
      rig.add([ch, img]);
      this.lanternRigs.push({ container: rig, glow, phaseOffset: i * 1.15 });
    }
  }

  private createAmbientParticlesAndRays(blueprint: RoomBlueprint): void {
    const orbs = [
      { x: 135, y: 810, key: "fx_cyan_orb", size: 240, a: 0.2 },
      { x: 770, y: 950, key: "fx_cyan_orb", size: 220, a: 0.18 },
      { x: 2050, y: 990, key: "fx_cyan_orb", size: 250, a: 0.2 },
      { x: 2610, y: 340, key: "fx_cyan_orb", size: 210, a: 0.18 },
      { x: 3730, y: 335, key: "fx_cyan_orb", size: 260, a: 0.24 },
      { x: 5065, y: 810, key: "fx_cyan_orb", size: 240, a: 0.22 },
      { x: 3250, y: 615, key: "fx_amber_orb", size: 195, a: 0.16 },
    ];
    for (const o of orbs) {
      const sprite = this.trackObj(
        this.scene.add
          .image(o.x, o.y, SHELTER_ASSET_KEYS.FX_SHEET, o.key)
          .setDisplaySize(o.size, o.size)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(o.a)
          .setDepth(4.1)
      );
      this.pulsingGlows.push({
        sprite,
        baseAlpha: o.a * 0.78,
        ampAlpha: o.a * 0.28,
        baseScale: sprite.scaleX,
        ampScale: sprite.scaleX * 0.06,
        phase: o.x * 0.01,
        speed: 1.4,
      });
    }

    // Glowing cyan rune conduits linking co-op pressure plates (3340 & 4285) to Sealed Passage barrier (4540)
    const runeConduits = this.trackObj(this.scene.add.graphics().setDepth(3.05));
    runeConduits.lineStyle(2.5, 0x38bdf8, 0.32);
    runeConduits.lineBetween(3378, 838, 3430, 838);
    runeConduits.lineBetween(4323, 838, 4540, 838);
    runeConduits.lineBetween(4540, 838, 4540, 760);
    runeConduits.fillStyle(0x67e8f9, 0.5);
    for (const rx of [3405, 4360, 4445, 4520]) {
      runeConduits.fillCircle(rx, 838, 3);
    }

    // Soft volumetric light shafts & cave butterflies in Drowned Crossing & Resonance Chamber
    for (const bx of [480, 1540, 2610, 4920]) {
      const beam = this.trackObj(
        this.scene.add
          .polygon(bx, 480, [-55, -380, 55, -380, 175, 420, -95, 420], 0x5eead4, 0.045)
          .setDepth(3.8)
      );
      void beam;
    }

    for (const bf of [
      { x: 740, y: 890, c: 0x67e8f9, s: 0.9, ax: 32, ay: 14, sp: 0.65 },
      { x: 1990, y: 920, c: 0x99f6e4, s: 1.0, ax: 38, ay: 16, sp: 0.58 },
      { x: 2620, y: 355, c: 0x5eead4, s: 0.95, ax: 34, ay: 14, sp: 0.62 },
      { x: 3730, y: 335, c: 0x67e8f9, s: 1.05, ax: 30, ay: 12, sp: 0.55 },
      { x: 4920, y: 830, c: 0x99f6e4, s: 0.95, ax: 36, ay: 16, sp: 0.6 },
    ]) {
      const glow = this.trackObj(
        this.scene.add.circle(bf.x, bf.y, 9 * bf.s, bf.c, 0.2).setBlendMode(Phaser.BlendModes.ADD).setDepth(6.2)
      );
      const wingL = this.trackObj(
        this.scene.add.ellipse(bf.x - 3 * bf.s, bf.y, 6 * bf.s, 3.8 * bf.s, bf.c, 0.88).setAngle(-22).setDepth(6.3)
      );
      const wingR = this.trackObj(
        this.scene.add.ellipse(bf.x + 3 * bf.s, bf.y, 6 * bf.s, 3.8 * bf.s, bf.c, 0.88).setAngle(22).setDepth(6.3)
      );
      this.caveButterflies.push({
        wingL,
        wingR,
        glow,
        anchorX: bf.x,
        anchorY: bf.y,
        ampX: bf.ax,
        ampY: bf.ay,
        speed: bf.sp,
        phase: Math.random() * Math.PI * 2,
        scale: bf.s,
      });
    }

    for (let x = 220; x < blueprint.worldWidth - 150; x += 380) {
      const isAmber = Math.floor(x / 380) % 3 === 1;
      const sprite = this.trackObj(
        this.scene.add
          .image(
            x,
            660 + (Math.floor(x / 100) % 3) * 55,
            SHELTER_ASSET_KEYS.FX_SHEET,
            isAmber ? "fx_amber_spores" : "fx_cyan_spores"
          )
          .setDisplaySize(90, 90)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(0.28)
          .setDepth(6.2)
      );
      this.driftingFx.push({
        sprite,
        baseX: x,
        vy: -7.5,
        phase: Math.random() * Math.PI * 2,
        speed: 1.15,
        baseAlpha: 0.18,
        ampAlpha: 0.14,
        minY: 260,
        resetY: 880,
        bobX: 14,
      });
    }
  }

  private createForegroundFraming(worldWidth: number): void {
    this.trackObj(
      this.scene.add
        .image(-12, 0, SHELTER_ASSET_KEYS.FG_ROOTS)
        .setOrigin(0, 0)
        .setCrop(0, 0, 760, 1185)
        .setDisplaySize(400, 720)
        .setTint(0x6995a1)
        .setScrollFactor(0.95, 0.96)
        .setAlpha(0.7)
        .setDepth(12)
    );
    this.trackObj(
      this.scene.add
        .image(worldWidth + 14, 0, SHELTER_ASSET_KEYS.FG_ROOTS)
        .setOrigin(1, 0)
        .setCrop(2040, 0, 850, 740)
        .setDisplaySize(440, 420)
        .setTint(0x6995a1)
        .setScrollFactor(0.95, 0.96)
        .setAlpha(0.7)
        .setDepth(12)
    );
  }
}
