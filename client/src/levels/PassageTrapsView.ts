import Phaser from "phaser";
import { GameSoundEffects } from "../audio/GameSoundEffects";
import type {
  LevelBouncePadSpec,
  LevelFallingPlatformSpec,
  LevelGearSwitchSpec,
  LevelMovingPlatformSpec,
  LevelTimedTrapSpec,
  RectBounds,
  RoomBlueprint,
} from "./LevelTypes";
import type { WorldSnapshot } from "../network/GameplaySync";
import type { PlatformCollision } from "../physics/PlatformCollision";
import { SHELTER_ASSET_KEYS } from "./ShelterAssetManifest";

type FallingState = "solid" | "shaking" | "fallen";

type MovingRuntime = {
  spec: LevelMovingPlatformSpec;
  zone: Phaser.GameObjects.Zone;
  body: Phaser.Physics.Arcade.Body;
  visual: Phaser.GameObjects.Container;
  chainGfx: Phaser.GameObjects.Graphics;
  prevLeft: number;
  prevTop: number;
  curLeft: number;
  curTop: number;
};

type FallingRuntime = {
  spec: LevelFallingPlatformSpec;
  zone: Phaser.GameObjects.Zone;
  body: Phaser.Physics.Arcade.Body;
  visual: Phaser.GameObjects.Container;
  state: FallingState;
  timerMs: number;
  jitterPhase: number;
};

type TimedSpikeRuntime = {
  spec: Extract<LevelTimedTrapSpec, { kind: "timed_spikes" }>;
  gfx: Phaser.GameObjects.Graphics;
  dangerous: boolean;
  wasDangerous: boolean;
};

type CrushingGateRuntime = {
  spec: Extract<LevelTimedTrapSpec, { kind: "crushing_gate" }>;
  zone: Phaser.GameObjects.Zone;
  body: Phaser.Physics.Arcade.Body;
  visual: Phaser.GameObjects.Container;
  chainGfx: Phaser.GameObjects.Graphics;
  countdownGfx: Phaser.GameObjects.Graphics;
  countdownLabel: Phaser.GameObjects.Text;
  lastWarnSec: number;
  curTop: number;
  crushingActive: boolean;
  wasSlammed: boolean;
};

type BladeRuntime = {
  spec: Extract<LevelTimedTrapSpec, { kind: "rotating_blade" }>;
  wheel: Phaser.GameObjects.Container;
  curX: number;
  curY: number;
};

type GearSwitchRuntime = {
  spec: LevelGearSwitchSpec;
  cog: Phaser.GameObjects.Container;
  halo: Phaser.GameObjects.Arc;
  activeRemainingMs: number;
};

type WaterJetRuntime = {
  spec: Extract<LevelTimedTrapSpec, { kind: "water_jet" | "spore_burst" }>;
  gfx: Phaser.GameObjects.Graphics;
  wasActive: boolean;
};

type BouncePadRuntime = {
  spec: LevelBouncePadSpec;
  visual: Phaser.GameObjects.Container;
  cooldownByActor: Map<Phaser.Physics.Arcade.Sprite, number>;
};

const SPIKE_FLOOR_TEX = "passage-static-spikes-v1";

/**
 * Renders and simulates Forgotten Passage traversal traps, moving chain platforms,
 * crumbling/false stone slabs, timed retractable spikes, crushing gates,
 * rotating cogwheel blades, and Echo Claw gear switches cleanly without touching
 * unrelated rooms.
 */
export class PassageTrapsView {
  private readonly ownedObjects: Phaser.GameObjects.GameObject[] = [];
  private readonly movings: MovingRuntime[] = [];
  private readonly fallings: FallingRuntime[] = [];
  private readonly timedSpikes: TimedSpikeRuntime[] = [];
  private readonly crushers: CrushingGateRuntime[] = [];
  private readonly blades: BladeRuntime[] = [];
  private readonly gears: GearSwitchRuntime[] = [];
  private readonly waterJets: WaterJetRuntime[] = [];
  private readonly bouncePads: BouncePadRuntime[] = [];
  private readonly actorSupport = new Map<Phaser.Physics.Arcade.Sprite, MovingRuntime>();
  private simTimeMs = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly blueprint: RoomBlueprint,
    private readonly collision: PlatformCollision
  ) {
    this.ensureSpikeTexture();
    this.buildStaticSpikeArt();
    this.buildMovingPlatforms();
    this.buildFallingPlatforms();
    this.buildTimedTraps();
    this.buildGearSwitches();
    this.buildBouncePads();
  }

  isGearFlagActive(flagId: string): boolean {
    return this.gears.some((g) => g.spec.flagId === flagId && g.activeRemainingMs > 0);
  }

  private track<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.ownedObjects.push(obj);
    return obj;
  }

  private ensureSpikeTexture(): void {
    if (this.scene.textures.exists(SPIKE_FLOOR_TEX)) {
      return;
    }
    const tex = this.scene.textures.createCanvas(SPIKE_FLOOR_TEX, 48, 28);
    if (!tex) {
      return;
    }
    const ctx = tex.getContext();
    // Carved iron & slate hazard curb with subtle crimson warning trim
    ctx.fillStyle = "#16242b";
    ctx.fillRect(0, 20, 48, 8);
    ctx.fillStyle = "rgba(225, 95, 95, 0.55)";
    ctx.fillRect(0, 20, 48, 2);
    ctx.strokeStyle = "#5b7f8c";
    ctx.lineWidth = 1.2;
    ctx.strokeRect(0.5, 20.5, 47, 7);

    for (const sx of [8, 24, 40]) {
      const grad = ctx.createLinearGradient(sx - 6, 3, sx + 6, 22);
      grad.addColorStop(0, "#f0fdff");
      grad.addColorStop(0.35, "#7dd3fc");
      grad.addColorStop(0.75, "#476978");
      grad.addColorStop(1, "#1e2f38");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(sx, 1);
      ctx.lineTo(sx + 7, 22);
      ctx.lineTo(sx - 7, 22);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#111c22";
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    tex.refresh();
  }

  private buildStaticSpikeArt(): void {
    if (this.blueprint.theme.artStyle !== "passage") {
      return;
    }
    for (const hz of this.blueprint.hazards) {
      if (hz.kind !== "spikes" && hz.kind !== "thorns") {
        continue;
      }
      const tile = this.track(
        this.scene.add
          .tileSprite(hz.x, hz.y - 4, hz.width, 28, SPIKE_FLOOR_TEX)
          .setOrigin(0, 0)
          .setDepth(6.9)
      );
      void tile;
    }
  }

  private buildMovingPlatforms(): void {
    const hasTileAtlas =
      this.scene.textures.exists(SHELTER_ASSET_KEYS.PLATFORM_TILES) &&
      this.scene.textures.get(SHELTER_ASSET_KEYS.PLATFORM_TILES).has("plat_moss_small");

    for (const mp of this.blueprint.movingPlatforms ?? []) {
      const zone = this.collision.addDynamicRect(mp.x, mp.y, mp.width, mp.height);
      const body = zone.body as Phaser.Physics.Arcade.Body;
      const chainGfx = this.track(this.scene.add.graphics().setDepth(2.5));
      const visual = this.track(
        this.scene.add.container(mp.x + mp.width / 2, mp.y + mp.height / 2).setDepth(3.2)
      );

      const hasStacksAtlas =
        this.scene.textures.exists("drowned-archives-rotating-stacks") &&
        this.scene.textures.get("drowned-archives-rotating-stacks").has("da_orbit_bookshelf");

      if ((mp.style === "archive_bookshelf" || mp.style === "archive_ring") && hasStacksAtlas) {
        const frameKey = mp.style === "archive_bookshelf" ? "da_orbit_bookshelf" : "da_ring_platform";
        const art = this.scene.add
          .image(0, 0, "drowned-archives-rotating-stacks", frameKey)
          .setOrigin(0.5, mp.style === "archive_bookshelf" ? 0.42 : 0.35)
          .setDisplaySize(mp.width + 18, mp.style === "archive_bookshelf" ? 86 : 58);
        visual.add(art);
      } else if (hasTileAtlas) {
        const deck = this.scene.add
          .image(0, 0, SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_moss_small")
          .setOrigin(0.5, 0.32)
          .setDisplaySize(mp.width + 14, 52)
          .setTint(mp.style === "gear_lift" ? 0xc4a472 : 0x89bcc7);
        visual.add(deck);
      } else {
        const slab = this.scene.add
          .rectangle(0, 0, mp.width, mp.height, 0x1d343e)
          .setStrokeStyle(2, 0x5eead4, 0.85);
        visual.add(slab);
      }

      const trim = this.scene.add.graphics();
      const accent =
        mp.style === "gear_lift" || mp.style === "archive_bookshelf" ? 0xfbbf24 : 0x5eead4;
      trim.lineStyle(2, accent, 0.7);
      trim.strokeRoundedRect(-mp.width / 2 + 2, -mp.height / 2 + 1, mp.width - 4, 8, 3);
      trim.fillStyle(accent, 0.85);
      trim.fillCircle(-mp.width / 2 + 10, 0, 3);
      trim.fillCircle(mp.width / 2 - 10, 0, 3);
      visual.add(trim);

      this.movings.push({
        spec: mp,
        zone,
        body,
        visual,
        chainGfx,
        prevLeft: mp.x,
        prevTop: mp.y,
        curLeft: mp.x,
        curTop: mp.y,
      });
    }
  }

  private buildFallingPlatforms(): void {
    const hasTileAtlas =
      this.scene.textures.exists(SHELTER_ASSET_KEYS.PLATFORM_TILES) &&
      this.scene.textures.get(SHELTER_ASSET_KEYS.PLATFORM_TILES).has("plat_broken_stair");

    for (const fp of this.blueprint.fallingPlatforms ?? []) {
      const zone = this.collision.addDynamicRect(fp.x, fp.y, fp.width, fp.height);
      const body = zone.body as Phaser.Physics.Arcade.Body;
      const visual = this.track(
        this.scene.add.container(fp.x + fp.width / 2, fp.y + fp.height / 2).setDepth(3.15)
      );

      if (hasTileAtlas) {
        const img = this.scene.add
          .image(0, 0, SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_broken_stair")
          .setOrigin(0.5, 0.34)
          .setDisplaySize(fp.width + 16, 54)
          .setTint(fp.variant === "false_floor" ? 0x998e7c : 0x8db2bd);
        visual.add(img);
      }

      const crack = this.scene.add.graphics();
      crack.lineStyle(2, fp.variant === "false_floor" ? 0xfbbf24 : 0x94a3b8, 0.72);
      crack.beginPath();
      crack.moveTo(-fp.width * 0.28, -fp.height * 0.45);
      crack.lineTo(-4, 0);
      crack.lineTo(10, -3);
      crack.lineTo(fp.width * 0.25, fp.height * 0.4);
      crack.strokePath();
      visual.add(crack);

      this.fallings.push({
        spec: fp,
        zone,
        body,
        visual,
        state: "solid",
        timerMs: 0,
        jitterPhase: 0,
      });
    }
  }

  private buildTimedTraps(): void {
    for (const tr of this.blueprint.timedTraps ?? []) {
      if (tr.kind === "timed_spikes") {
        const gfx = this.track(this.scene.add.graphics().setDepth(7));
        this.timedSpikes.push({
          spec: tr,
          gfx,
          dangerous: false,
          wasDangerous: false,
        });
      } else if (tr.kind === "crushing_gate") {
        const zone = this.collision.addDynamicRect(tr.x, tr.y, tr.width, tr.height);
        const body = zone.body as Phaser.Physics.Arcade.Body;
        const chainGfx = this.track(this.scene.add.graphics().setDepth(2.6));
        const visual = this.track(
          this.scene.add.container(tr.x + tr.width / 2, tr.y + tr.height / 2).setDepth(5.6)
        );
        const block = this.scene.add
          .rectangle(0, 0, tr.width, tr.height, 0x1e2c33)
          .setStrokeStyle(2.2, 0x64748b, 0.92);
        const runes = this.scene.add.graphics();
        runes.lineStyle(2, 0xf59e0b, 0.72);
        runes.strokeRect(-tr.width * 0.28, -tr.height * 0.34, tr.width * 0.56, tr.height * 0.68);
        runes.fillStyle(0xfbbf24, 0.85);
        runes.fillCircle(0, 0, 5);
        // Bottom crusher teeth
        for (let tx = -tr.width / 2 + 8; tx < tr.width / 2 - 4; tx += 14) {
          runes.fillStyle(0x94a3b8, 0.95);
          runes.fillTriangle(tx - 5, tr.height / 2, tx + 5, tr.height / 2, tx, tr.height / 2 + 8);
        }
        visual.add([block, runes]);

        const countdownGfx = this.track(this.scene.add.graphics().setDepth(6.3));
        const countdownLabel = this.track(
          this.scene.add
            .text(tr.x + tr.width / 2, tr.y - 34, "", {
              fontSize: "12px",
              fontFamily: "system-ui, sans-serif",
              fontStyle: "bold",
              color: "#a5f3fc",
            })
            .setOrigin(0.5, 0.5)
            .setDepth(6.4)
            .setVisible(false)
        );
        this.crushers.push({
          spec: tr,
          zone,
          body,
          visual,
          chainGfx,
          countdownGfx,
          countdownLabel,
          lastWarnSec: -1,
          curTop: tr.y,
          crushingActive: false,
          wasSlammed: false,
        });
      } else if (tr.kind === "rotating_blade") {
        // Carved stone rail groove behind blade path
        const rail = this.track(this.scene.add.graphics().setDepth(2.5));
        rail.lineStyle(6, 0x0c171c, 0.95);
        rail.lineBetween(tr.x, tr.y, tr.endX, tr.endY);
        rail.lineStyle(2, 0x4b6873, 0.78);
        rail.lineBetween(tr.x, tr.y, tr.endX, tr.endY);

        const wheel = this.track(this.scene.add.container(tr.x, tr.y).setDepth(6.8));
        const g = this.scene.add.graphics();
        const teeth = 10;
        const rOuter = tr.radius;
        const rInner = Math.max(12, tr.radius - 10);
        g.fillStyle(0x3a4a52, 1);
        g.lineStyle(2, 0xcbd5e1, 0.9);
        for (let i = 0; i < teeth; i += 1) {
          const a = (Math.PI * 2 * i) / teeth;
          const a1 = a - 0.16;
          const a2 = a + 0.16;
          g.fillTriangle(
            Math.cos(a1) * rInner,
            Math.sin(a1) * rInner,
            Math.cos(a2) * rInner,
            Math.sin(a2) * rInner,
            Math.cos(a) * (rOuter + 4),
            Math.sin(a) * (rOuter + 4)
          );
        }
        g.fillStyle(0x1f2b33, 1);
        g.fillCircle(0, 0, rInner + 2);
        g.strokeCircle(0, 0, rInner + 2);
        g.lineStyle(2, 0xf59e0b, 0.85);
        g.strokeCircle(0, 0, rInner * 0.52);
        g.fillStyle(0xfbbf24, 0.9);
        g.fillCircle(0, 0, 5);
        wheel.add(g);

        this.blades.push({
          spec: tr,
          wheel,
          curX: tr.x,
          curY: tr.y,
        });
      } else if (tr.kind === "water_jet") {
        const gfx = this.track(this.scene.add.graphics().setDepth(6.9));
        // Bronze siphon nozzle housing at origin edge of the jet box
        const hasNozzle =
          this.scene.textures.exists("drowned-archives-props") &&
          this.scene.textures.get("drowned-archives-props").has("da_water_jet_nozzle");
        if (hasNozzle) {
          const nx = tr.dirX > 0 ? tr.x + 8 : tr.dirX < 0 ? tr.x + tr.width - 8 : tr.x + tr.width * 0.5;
          const ny = tr.dirY < 0 ? tr.y + tr.height - 6 : tr.dirY > 0 ? tr.y + 6 : tr.y + tr.height * 0.5;
          const nozzle = this.track(
            this.scene.add
              .image(nx, ny, "drowned-archives-props", "da_water_jet_nozzle")
              .setDisplaySize(44, 44)
              .setDepth(6.95)
          );
          if (tr.dirY > 0) nozzle.setAngle(180);
          else if (tr.dirX > 0) nozzle.setAngle(90);
          else if (tr.dirX < 0) nozzle.setAngle(-90);
        }
        this.waterJets.push({
          spec: tr,
          gfx,
          wasActive: false,
        });
      } else if (tr.kind === "spore_burst") {
        const gfx = this.track(this.scene.add.graphics().setDepth(6.9));
        // Bioluminescent spore pod base
        const pod = this.track(this.scene.add.graphics().setDepth(4.4));
        pod.fillStyle(0x4c1d95, 0.96);
        pod.fillEllipse(tr.x + tr.width * 0.5, tr.y + tr.height - 6, 36, 16);
        pod.lineStyle(2, 0xe879f9, 0.85);
        pod.strokeEllipse(tr.x + tr.width * 0.5, tr.y + tr.height - 6, 36, 16);
        this.waterJets.push({
          spec: tr,
          gfx,
          wasActive: false,
        });
      }
    }
  }

  private buildBouncePads(): void {
    for (const pad of this.blueprint.bouncePads ?? []) {
      const container = this.track(
        this.scene.add.container(pad.x + pad.width / 2, pad.y - 6).setDepth(5.4)
      );
      const gfx = this.scene.add.graphics();
      if (pad.kind === "mushroom_cap") {
        // Springy bioluminescent violet-pink mushroom cap
        gfx.fillStyle(0x701a75, 0.95);
        gfx.fillEllipse(0, 4, pad.width * 0.34, 16);
        gfx.fillStyle(0xd946ef, 0.96);
        gfx.fillEllipse(0, -4, pad.width, 22);
        gfx.lineStyle(2, 0xf5d0fe, 0.92);
        gfx.strokeEllipse(0, -4, pad.width, 22);
        gfx.fillStyle(0xfef08a, 0.78);
        gfx.fillCircle(-pad.width * 0.22, -6, 3.2);
        gfx.fillCircle(pad.width * 0.16, -8, 4);
        gfx.fillCircle(pad.width * 0.3, -3, 2.5);
      } else {
        // Updraft cyan-teal Bloom Vent
        gfx.fillStyle(0x134e4a, 0.95);
        gfx.fillRoundedRect(-pad.width * 0.42, -2, pad.width * 0.84, 12, 4);
        gfx.lineStyle(2, 0x5eead4, 0.9);
        gfx.strokeRoundedRect(-pad.width * 0.42, -2, pad.width * 0.84, 12, 4);
        gfx.fillStyle(0x99f6e4, 0.38);
        gfx.fillEllipse(0, -16, pad.width * 0.72, 24);
      }
      container.add(gfx);
      this.bouncePads.push({
        spec: pad,
        visual: container,
        cooldownByActor: new Map(),
      });
    }
  }

  private buildGearSwitches(): void {
    for (const gs of this.blueprint.gearSwitches ?? []) {
      const isBloomRes = gs.flagId.startsWith("bloom_res");
      const ped = this.track(this.scene.add.graphics().setDepth(4.2));
      ped.fillStyle(isBloomRes ? 0x1e1b4b : 0x1b2930, 1);
      ped.fillRoundedRect(gs.x - 22, gs.y - 26, 44, 26, 5);
      ped.lineStyle(1.8, isBloomRes ? 0xe879f9 : 0xf59e0b, 0.78);
      ped.strokeRoundedRect(gs.x - 22, gs.y - 26, 44, 26, 5);

      const halo = this.track(
        this.scene.add
          .circle(gs.x, gs.y - 42, 26, isBloomRes ? 0xe879f9 : 0xf59e0b, 0.18)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(4.3)
      );
      const cog = this.track(this.scene.add.container(gs.x, gs.y - 42).setDepth(5.2));
      const g = this.scene.add.graphics();
      if (isBloomRes) {
        g.fillStyle(0xa21caf, 0.96);
        g.lineStyle(2, 0xf5d0fe, 0.92);
        for (let i = 0; i < 6; i += 1) {
          const a = (Math.PI * 2 * i) / 6;
          g.fillEllipse(Math.cos(a) * 11, Math.sin(a) * 11, 10, 6);
        }
        g.fillStyle(0x67e8f9, 0.95);
        g.fillCircle(0, 0, 7);
        g.strokeCircle(0, 0, 7);
      } else {
        g.fillStyle(0xb45309, 1);
        g.lineStyle(2, 0xfde68a, 0.9);
        for (let i = 0; i < 6; i += 1) {
          const a = (Math.PI * 2 * i) / 6;
          g.fillCircle(Math.cos(a) * 15, Math.sin(a) * 15, 4);
        }
        g.fillCircle(0, 0, 13);
        g.strokeCircle(0, 0, 13);
        g.fillStyle(0x1f2937, 1);
        g.fillCircle(0, 0, 5);
      }
      cog.add(g);

      this.gears.push({
        spec: gs,
        cog,
        halo,
        activeRemainingMs: 0,
      });
    }
  }

  applySnapshot(snapshot: WorldSnapshot): void {
    if (!snapshot.trapSync) {
      return;
    }
    // Keep client clock smoothly locked to authoritative server simulation clock
    const timeDiff = snapshot.trapSync.simTimeMs - this.simTimeMs;
    if (Math.abs(timeDiff) > 180) {
      this.simTimeMs = snapshot.trapSync.simTimeMs;
    } else if (Math.abs(timeDiff) > 14) {
      this.simTimeMs += timeDiff * 0.25;
    }
    for (const f of this.fallings) {
      const st = snapshot.trapSync.fallingStates[f.spec.id];
      if (st) {
        f.state = st.state;
        f.timerMs = st.timerMs;
      }
    }
    for (const gs of this.gears) {
      gs.activeRemainingMs = snapshot.trapSync.timedFlags[gs.spec.flagId] ?? 0;
    }
  }

  getSimTimeMs(): number {
    return this.simTimeMs;
  }

  triggerGearSwitchLocal(flagId: string, durationMs: number): void {
    for (const gs of this.gears) {
      if (gs.spec.flagId === flagId) {
        gs.activeRemainingMs = durationMs;
      }
    }
  }

  checkEchoClawGearSwitch(hitbox: RectBounds): LevelGearSwitchSpec | null {
    for (const gs of this.gears) {
      const box: RectBounds = {
        x: gs.spec.x - 32,
        y: gs.spec.y - 64,
        width: 64,
        height: 64,
      };
      const hit =
        hitbox.x < box.x + box.width &&
        hitbox.x + hitbox.width > box.x &&
        hitbox.y < box.y + box.height &&
        hitbox.y + hitbox.height > box.y;
      if (hit) {
        return gs.spec;
      }
    }
    return null;
  }

  update(
    deltaMs: number,
    actors: Array<Phaser.Physics.Arcade.Sprite | null>,
    isMultiplayer: boolean
  ): Array<{ kind: "spikes" | "crushing_gate" | "rotating_blade" | "water_jet" | "spore_burst"; hitbox: RectBounds }> {
    const dt = Math.min(deltaMs, 50);
    this.simTimeMs += dt;
    const hazardsNow: Array<{
      kind: "spikes" | "crushing_gate" | "rotating_blade" | "water_jet" | "spore_burst";
      hitbox: RectBounds;
    }> = [];

    // 0. Gear Switches countdown + rotation animation (before crusher check)
    for (const gs of this.gears) {
      if (!isMultiplayer && gs.activeRemainingMs > 0) {
        gs.activeRemainingMs = Math.max(0, gs.activeRemainingMs - dt);
      }
      const spinning = gs.activeRemainingMs > 0;
      gs.cog.angle += (dt / 1000) * (spinning ? 140 : 14);
      gs.halo.setAlpha(spinning ? 0.36 : 0.12);
    }

    // 1. Update kinematic moving platforms & carry standing actors smoothly
    for (const mp of this.movings) {
      mp.prevLeft = mp.curLeft;
      mp.prevTop = mp.curTop;
      const period = Math.max(400, mp.spec.periodMs);
      if (
        mp.spec.orbitCenterX !== undefined &&
        mp.spec.orbitCenterY !== undefined &&
        mp.spec.orbitRadius !== undefined
      ) {
        const angle =
          (mp.spec.orbitStartAngleRad ?? 0) +
          ((this.simTimeMs + (mp.spec.phaseOffsetMs ?? 0)) / period) * Math.PI * 2;
        mp.curLeft =
          mp.spec.orbitCenterX + Math.cos(angle) * mp.spec.orbitRadius - mp.spec.width / 2;
        mp.curTop =
          mp.spec.orbitCenterY + Math.sin(angle) * mp.spec.orbitRadius - mp.spec.height / 2;
      } else {
        const phase = ((this.simTimeMs + (mp.spec.phaseOffsetMs ?? 0)) % period) / period;
        const alpha = 0.5 - 0.5 * Math.cos(phase * Math.PI * 2);
        mp.curLeft = mp.spec.x + (mp.spec.endX - mp.spec.x) * alpha;
        mp.curTop = mp.spec.y + (mp.spec.endY - mp.spec.y) * alpha;
      }

      const dx = mp.curLeft - mp.prevLeft;
      mp.zone.setPosition(mp.curLeft + mp.spec.width / 2, mp.curTop + mp.spec.height / 2);
      mp.body.position.set(mp.curLeft, mp.curTop);
      mp.body.prev.set(mp.curLeft, mp.curTop);
      mp.body.velocity.set(0, 0);
      mp.visual.setPosition(mp.curLeft + mp.spec.width / 2, mp.curTop + mp.spec.height / 2);

      // Render astrolabe suspension struts only (hanging strings removed in room_03)
      mp.chainGfx.clear();
      if (mp.spec.style === "archive_ring" || mp.spec.style === "archive_bookshelf") {
        if (mp.spec.orbitCenterX !== undefined && mp.spec.orbitCenterY !== undefined) {
          mp.chainGfx.lineStyle(2.5, 0xfbbf24, 0.36);
          mp.chainGfx.lineBetween(
            mp.spec.orbitCenterX,
            mp.spec.orbitCenterY,
            mp.curLeft + mp.spec.width / 2,
            mp.curTop + mp.spec.height / 2
          );
        }
      } else if (mp.spec.style !== "gear_lift" && this.blueprint.roomId !== "room_03") {
        const cx = mp.curLeft + mp.spec.width / 2;
        const topAnchor = Math.max(110, mp.curTop - 210);
        mp.chainGfx.lineStyle(2.4, 0x3b4d54, 0.9);
        mp.chainGfx.lineBetween(cx - mp.spec.width * 0.36, topAnchor, cx - mp.spec.width * 0.36, mp.curTop);
        mp.chainGfx.lineBetween(cx + mp.spec.width * 0.36, topAnchor, cx + mp.spec.width * 0.36, mp.curTop);
      }

      for (const sp of actors) {
        if (!sp) continue;
        const ab = sp.body as Phaser.Physics.Arcade.Body | null;
        if (!ab) continue;

        const wasSupported = this.actorSupport.get(sp) === mp;
        if (ab.velocity.y < -15) {
          if (wasSupported) {
            this.actorSupport.delete(sp);
          }
          continue;
        }

        const onHorizontal =
          ab.right > mp.prevLeft - 6 && ab.left < mp.prevLeft + mp.spec.width + 6;
        const feetDist = ab.bottom - mp.prevTop;
        const nearTop = wasSupported
          ? feetDist >= -12 && feetDist <= 18
          : feetDist >= -6 && feetDist <= 12;
        const contactDown = ab.blocked.down || ab.touching.down || wasSupported || (feetDist >= -2 && feetDist <= 10);
        const standingOn = onHorizontal && nearTop && contactDown;

        if (standingOn) {
          this.actorSupport.set(sp, mp);
          const spriteOffsetY = sp.y - ab.bottom;
          const nextBodyY = mp.curTop - ab.height;
          const dySnap = nextBodyY - ab.position.y;
          const bodyWithPrevFrame = ab as Phaser.Physics.Arcade.Body & {
            prevFrame?: Phaser.Math.Vector2;
          };
          ab.position.x += dx;
          ab.position.y = nextBodyY;
          ab.prev.x += dx;
          ab.prev.y = nextBodyY;
          if (bodyWithPrevFrame.prevFrame) {
            bodyWithPrevFrame.prevFrame.x += dx;
            bodyWithPrevFrame.prevFrame.y += dySnap;
          }
          sp.x += dx;
          sp.y = mp.curTop + spriteOffsetY;
          if (ab.velocity.y > 0) {
            ab.velocity.y = 0;
          }
          ab.touching.down = true;
          ab.blocked.down = true;
        } else if (wasSupported) {
          this.actorSupport.delete(sp);
        }
      }
    }

    // 2. Update collapsing / false stone slabs
    for (const f of this.fallings) {
      if (!isMultiplayer) {
        if (f.state === "solid") {
          const stepped = actors.some((sp) => {
            if (!sp) return false;
            const ab = sp.body as Phaser.Physics.Arcade.Body | null;
            return Boolean(
              ab &&
                (ab.blocked.down || ab.touching.down) &&
                sp.x >= f.spec.x - 10 &&
                sp.x <= f.spec.x + f.spec.width + 10 &&
                Math.abs(sp.y - f.spec.y) <= 14
            );
          });
          if (stepped) {
            f.state = "shaking";
            f.timerMs = f.spec.delayMs ?? 750;
          }
        } else if (f.state === "shaking") {
          f.timerMs -= dt;
          if (f.timerMs <= 0) {
            f.state = "fallen";
            f.timerMs = f.spec.respawnMs ?? 2400;
          }
        } else if (f.state === "fallen") {
          f.timerMs -= dt;
          if (f.timerMs <= 0) {
            f.state = "solid";
            f.timerMs = 0;
          }
        }
      }

      if (f.state === "solid") {
        f.body.enable = true;
        f.visual.setPosition(f.spec.x + f.spec.width / 2, f.spec.y + f.spec.height / 2);
        f.visual.setAlpha(1);
      } else if (f.state === "shaking") {
        f.body.enable = true;
        f.jitterPhase += dt * 0.08;
        f.visual.setPosition(
          f.spec.x + f.spec.width / 2 + Math.sin(f.jitterPhase) * 3.2,
          f.spec.y + f.spec.height / 2
        );
        f.visual.setAlpha(0.95);
      } else {
        f.body.enable = false;
        f.visual.setPosition(f.spec.x + f.spec.width / 2, f.spec.y + f.spec.height / 2 + 26);
        f.visual.setAlpha(0.18);
      }
    }

    // 3. Timed spikes
    for (const ts of this.timedSpikes) {
      const sp = ts.spec;
      const cycle = sp.safeMs + sp.telegraphMs + sp.activeMs;
      const phase = (this.simTimeMs + (sp.phaseOffsetMs ?? 0)) % cycle;
      ts.wasDangerous = ts.dangerous;

      ts.gfx.clear();
      // Carved stone base housing
      ts.gfx.fillStyle(0x16242b, 1);
      ts.gfx.fillRect(sp.x, sp.y + sp.height - 6, sp.width, 8);
      if (phase < sp.safeMs) {
        ts.dangerous = false;
      } else if (phase < sp.safeMs + sp.telegraphMs) {
        ts.dangerous = false;
        // Amber telegraph glow + spike tips peeking
        ts.gfx.fillStyle(0xf59e0b, 0.72);
        for (let sx = sp.x + 8; sx < sp.x + sp.width - 6; sx += 16) {
          ts.gfx.fillTriangle(sx - 4, sp.y + sp.height - 4, sx + 4, sp.y + sp.height - 4, sx, sp.y + sp.height - 10);
        }
      } else {
        ts.dangerous = true;
        ts.gfx.fillStyle(0xd9f4f8, 0.96);
        ts.gfx.lineStyle(1.2, 0x16242b, 0.95);
        for (let sx = sp.x + 8; sx < sp.x + sp.width - 6; sx += 16) {
          ts.gfx.fillTriangle(sx - 6, sp.y + sp.height - 2, sx + 6, sp.y + sp.height - 2, sx, sp.y - 2);
          ts.gfx.strokeTriangle(sx - 6, sp.y + sp.height - 2, sx + 6, sp.y + sp.height - 2, sx, sp.y - 2);
        }
        hazardsNow.push({
          kind: "spikes",
          hitbox: { x: sp.x, y: sp.y, width: sp.width, height: sp.height },
        });
      }
    }

    // 4. Crushing Gates (paused specifically by gear_timed_gate_r3)
    const crusherGear = this.gears.find((g) => g.spec.flagId === "gear_timed_gate_r3");
    const crusherRemainingMs = crusherGear?.activeRemainingMs ?? 0;
    const crusherDurationMs = crusherGear?.spec.timedDurationMs ?? 11000;
    const crusherPaused = crusherRemainingMs > 0;

    for (const cg of this.crushers) {
      const sp = cg.spec;
      const cycle = sp.openMs + sp.warningMs + sp.slamMs + sp.retractMs;
      const phase = (this.simTimeMs + (sp.phaseOffsetMs ?? 0)) % cycle;
      const closedTop = sp.closedY - sp.height;
      let targetTop = sp.y;
      let slammed = false;

      if (!crusherPaused) {
        cg.lastWarnSec = -1;
        cg.countdownGfx.clear();
        cg.countdownLabel.setVisible(false);
        if (phase < sp.openMs) {
          targetTop = sp.y;
        } else if (phase < sp.openMs + sp.warningMs) {
          targetTop = sp.y + 8 + Math.sin(this.simTimeMs * 0.05) * 2;
        } else if (phase < sp.openMs + sp.warningMs + sp.slamMs) {
          const dropPhase = Math.min(1, (phase - sp.openMs - sp.warningMs) / 140);
          targetTop = sp.y + (closedTop - sp.y) * dropPhase;
          slammed = dropPhase >= 0.85;
        } else {
          const retPhase = (phase - sp.openMs - sp.warningMs - sp.slamMs) / sp.retractMs;
          targetTop = closedTop + (sp.y - closedTop) * retPhase;
        }
      } else {
        // Smoothly lift/park at open position and draw non-obstructive countdown bar
        targetTop = cg.curTop + (sp.y - cg.curTop) * Math.min(1, dt * 0.012);
        const frac = Math.max(0, Math.min(1, crusherRemainingMs / Math.max(1, crusherDurationMs)));
        const secLeft = Math.ceil(crusherRemainingMs / 1000);
        const isLow = crusherRemainingMs <= 3000;
        const barW = 56;
        const barX = sp.x + sp.width / 2 - barW / 2;
        const barY = sp.y - 22;

        cg.countdownGfx.clear();
        cg.countdownGfx.fillStyle(0x0b171d, 0.88);
        cg.countdownGfx.fillRoundedRect(barX, barY, barW, 7, 3);
        cg.countdownGfx.fillStyle(isLow ? 0xf59e0b : 0x5eead4, 0.92);
        cg.countdownGfx.fillRoundedRect(barX + 1, barY + 1, Math.max(2, (barW - 2) * frac), 5, 2);
        cg.countdownLabel
          .setText(`${secLeft}s`)
          .setColor(isLow ? "#fde68a" : "#a5f3fc")
          .setVisible(true);

        if (isLow && secLeft !== cg.lastWarnSec && actors[0]) {
          cg.lastWarnSec = secLeft;
          GameSoundEffects.playPlateToggle(false, sp.x + sp.width / 2, actors[0].x);
        }
      }

      if (slammed && !cg.wasSlammed && actors[0]) {
        GameSoundEffects.playLanding("stone", 420, sp.x, actors[0].x);
      }
      cg.wasSlammed = slammed;
      cg.curTop = targetTop;
      cg.zone.setPosition(sp.x + sp.width / 2, targetTop + sp.height / 2);
      cg.body.position.set(sp.x, targetTop);
      cg.visual.setPosition(sp.x + sp.width / 2, targetTop + sp.height / 2);
      cg.chainGfx.clear();
      cg.chainGfx.lineStyle(3, 0x3b4d54, 0.92);
      cg.chainGfx.lineBetween(sp.x + sp.width * 0.3, 120, sp.x + sp.width * 0.3, targetTop);
      cg.chainGfx.lineBetween(sp.x + sp.width * 0.7, 120, sp.x + sp.width * 0.7, targetTop);

      if (targetTop > sp.y + 20 && !slammed) {
        hazardsNow.push({
          kind: "crushing_gate",
          hitbox: {
            x: sp.x + 4,
            y: targetTop + sp.height - 26,
            width: sp.width - 8,
            height: 30,
          },
        });
      }
    }

    // 5. Rotating Blade Wheels
    for (const bl of this.blades) {
      const sp = bl.spec;
      const period = Math.max(500, sp.periodMs);
      const phase = ((this.simTimeMs + (sp.phaseOffsetMs ?? 0)) % period) / period;
      const alpha = 0.5 - 0.5 * Math.cos(phase * Math.PI * 2);
      bl.curX = sp.x + (sp.endX - sp.x) * alpha;
      bl.curY = sp.y + (sp.endY - sp.y) * alpha;
      bl.wheel.setPosition(bl.curX, bl.curY);
      bl.wheel.angle += (dt / 1000) * 290;

      hazardsNow.push({
        kind: "rotating_blade",
        hitbox: {
          x: bl.curX - sp.radius * 0.72,
          y: bl.curY - sp.radius * 0.72,
          width: sp.radius * 1.44,
          height: sp.radius * 1.44,
        },
      });
    }

    // 6. Pulsed Water Jets & Spore Burst Plants
    for (const wj of this.waterJets) {
      const sp = wj.spec;
      const isSpore = sp.kind === "spore_burst";
      const cycle = sp.idleMs + sp.telegraphMs + sp.activeMs;
      const phase = (this.simTimeMs + (sp.phaseOffsetMs ?? 0)) % cycle;
      wj.gfx.clear();

      if (phase < sp.idleMs) {
        wj.wasActive = false;
        const pulse = 0.25 + 0.15 * Math.sin(this.simTimeMs * 0.008);
        wj.gfx.fillStyle(isSpore ? 0xd946ef : 0x38bdf8, pulse);
        wj.gfx.fillRoundedRect(sp.x + sp.width * 0.28, sp.y + sp.height * 0.28, sp.width * 0.44, sp.height * 0.44, 6);
      } else if (phase < sp.idleMs + sp.telegraphMs) {
        wj.wasActive = false;
        const blink = 0.45 + 0.35 * Math.sin(this.simTimeMs * 0.032);
        wj.gfx.fillStyle(isSpore ? 0xf43f5e : 0xf59e0b, blink * 0.38);
        wj.gfx.fillRoundedRect(sp.x, sp.y, sp.width, sp.height, 8);
        wj.gfx.lineStyle(2, isSpore ? 0xfda4af : 0xfde68a, blink);
        wj.gfx.strokeRoundedRect(sp.x, sp.y, sp.width, sp.height, 8);
      } else {
        if (!wj.wasActive && actors[0]) {
          if (isSpore) {
            GameSoundEffects.playCrystalPulse(sp.x + sp.width * 0.5, actors[0].x);
          } else {
            GameSoundEffects.playWaterEntry(sp.x + sp.width * 0.5, actors[0].x);
          }
        }
        wj.wasActive = true;
        if (isSpore) {
          wj.gfx.fillStyle(0xe879f9, 0.44);
          wj.gfx.fillEllipse(sp.x + sp.width * 0.5, sp.y + sp.height * 0.45, sp.width, sp.height);
          wj.gfx.fillStyle(0x67e8f9, 0.52);
          wj.gfx.fillEllipse(sp.x + sp.width * 0.5, sp.y + sp.height * 0.45, sp.width * 0.58, sp.height * 0.65);
          wj.gfx.lineStyle(2, 0xf5d0fe, 0.9);
          wj.gfx.strokeEllipse(sp.x + sp.width * 0.5, sp.y + sp.height * 0.45, sp.width, sp.height);
        } else {
          wj.gfx.fillStyle(0x22d3ee, 0.56);
          wj.gfx.fillRoundedRect(sp.x, sp.y, sp.width, sp.height, 8);
          wj.gfx.fillStyle(0xe0f2fe, 0.72);
          wj.gfx.fillRoundedRect(
            sp.x + sp.width * 0.22,
            sp.y + sp.height * 0.06,
            sp.width * 0.56,
            sp.height * 0.88,
            6
          );
          wj.gfx.lineStyle(2, 0xa5f3fc, 0.92);
          wj.gfx.strokeRoundedRect(sp.x, sp.y, sp.width, sp.height, 8);
        }

        hazardsNow.push({
          kind: sp.kind,
          hitbox: { x: sp.x, y: sp.y, width: sp.width, height: sp.height },
        });
      }
    }

    // 7. Bouncing Mushroom Caps & Bloom Vents
    for (const bp of this.bouncePads) {
      const pad = bp.spec;
      for (const [spr, cd] of bp.cooldownByActor.entries()) {
        if (cd <= dt) bp.cooldownByActor.delete(spr);
        else bp.cooldownByActor.set(spr, cd - dt);
      }
      for (const actor of actors) {
        if (!actor) continue;
        if (bp.cooldownByActor.has(actor)) continue;
        const body = actor.body as Phaser.Physics.Arcade.Body | null;
        if (!body || body.velocity.y < -60) continue;
        if (
          actor.x >= pad.x - 10 &&
          actor.x <= pad.x + pad.width + 10 &&
          actor.y >= pad.y - 16 &&
          actor.y <= pad.y + 18
        ) {
          bp.cooldownByActor.set(actor, 240);
          body.setVelocityY(pad.boostVy);
          GameSoundEffects.playDoubleJump(pad.x + pad.width * 0.5, actors[0]?.x ?? pad.x);
          this.scene.tweens.add({
            targets: bp.visual,
            scaleX: 1.18,
            scaleY: 0.72,
            duration: 95,
            yoyo: true,
            ease: "Quad.easeOut",
          });
        }
      }
    }

    return hazardsNow;
  }

  destroy(): void {
    for (const obj of this.ownedObjects) {
      obj.destroy();
    }
    this.ownedObjects.length = 0;
    this.movings.length = 0;
    this.fallings.length = 0;
    this.timedSpikes.length = 0;
    this.crushers.length = 0;
    this.blades.length = 0;
    this.gears.length = 0;
    this.waterJets.length = 0;
    this.bouncePads.length = 0;
  }
}
