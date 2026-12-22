import Phaser from "phaser";
import { RoomAudioManager } from "../audio/RoomAudioManager";
import { FollowCamera } from "../camera/FollowCamera";
import { ListenerView } from "../enemies/ListenerView";
import { SentinelView } from "../enemies/SentinelView";
import { PebbleTumblerView, type RoomEnemyView } from "../enemies/PebbleTumblerView";
import { LanternMiteView } from "../enemies/LanternMiteView";
import { CorruptedKipBossView } from "../enemies/CorruptedKipBossView";
import { KingKipBossView } from "../enemies/KingKipBossView";
import { CoopObjectsView } from "../interactions/CoopObjectsView";
import type { WorldSnapshot } from "../network/GameplaySync";
import { PlatformCollision } from "../physics/PlatformCollision";
import { AtmosphericSystem } from "./AtmosphericSystem";
import { AwakeningArtLayer } from "./AwakeningArtLayer";
import { ensureAwakeningAssetsLoaded, registerAwakeningAtlasFrames } from "./AwakeningAssetManifest";
import { DrownedArchivesArtLayer } from "./DrownedArchivesArtLayer";
import { ensureDrownedArchivesAssetsLoaded } from "./DrownedArchivesAssetManifest";
import { HollowBloomArtLayer } from "./HollowBloomArtLayer";
import { ensureHollowBloomAssetsLoaded } from "./HollowBloomAssetManifest";
import { PassageArtLayer } from "./PassageArtLayer";
import { PassageTrapsView } from "./PassageTrapsView";
import { ShatteredCanopyArtLayer } from "./ShatteredCanopyArtLayer";
import { ensureShatteredCanopyAssetsLoaded } from "./ShatteredCanopyAssetManifest";
import type { Point2D, RoomBlueprint } from "./LevelTypes";
import {
  ensureShelterAssetsLoaded,
  isDebugCollidersEnabled,
} from "./ShelterAssetManifest";
import { ShelterArtLayer, type ShelterDiagnostics } from "./ShelterArtLayer";
import { ShopArtLayer } from "./ShopArtLayer";
import type { FinneasReactionKind } from "../shop/FinneasNpcView";
import { TiledMapLoader } from "./TiledMapLoader";
import { getClientRoomBlueprint } from "./WorldBlueprints";

export type RoomRenderDebugInfo = {
  roomId: string;
  artStyle: string | undefined;
  awakeningArtInstantiated: boolean;
  shelterArtInstantiated: boolean;
  legacyThemedVisualsActive: boolean;
  atmosphericOptions: {
    includeParallaxBackdrop: boolean;
    includeFog: boolean;
    includeDustMotes: boolean;
    includeWaterEffects: boolean;
    includeMushroomsAndPlants: boolean;
    includeDistantCreatures: boolean;
    includeDynamicLighting: boolean;
  };
  shelterDiagnostics: ShelterDiagnostics | null;
};

export type LoadedRoom = {
  blueprint: RoomBlueprint;
  objectsView: CoopObjectsView;
  trapsView: PassageTrapsView;
  enemies: Map<string, RoomEnemyView>;
  bossView: CorruptedKipBossView | KingKipBossView | null;
  hollowBloomArt: HollowBloomArtLayer | null;
  listenerView: ListenerView | null;
  getDebugInfo: () => RoomRenderDebugInfo;
  triggerInteractionEffect: (effect: string, listenerX?: number) => void;
  onSnapshot?: (snapshot: WorldSnapshot) => void;
  updateVisuals: (
    time: number,
    deltaMs: number,
    localFocus?: Point2D | null,
    partnerFocus?: Point2D | null
  ) => void;
  unload: () => void;
};

/**
 * Reusable level manager handling efficient loading, caching, and unloading
 * across all 10 connected locations (including optional Tiled JSON maps).
 */
export class RoomManager {
  private readonly tiledLoader = new TiledMapLoader();
  private readonly blueprintCache = new Map<string, RoomBlueprint>();
  private activeRoom: LoadedRoom | null = null;
  private shopOpen = false;

  setShopOpen(open: boolean): void {
    this.shopOpen = open;
  }

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly collision: PlatformCollision,
    private readonly camera: FollowCamera,
    private readonly audioManager: RoomAudioManager
  ) {}

  getActiveRoom(): LoadedRoom | null {
    return this.activeRoom;
  }

  async loadRoom(roomId: string): Promise<LoadedRoom> {
    this.unloadActiveRoom();

    const blueprint = await this.resolveBlueprint(roomId);

    this.scene.physics.world.setBounds(
      0,
      0,
      blueprint.worldWidth,
      blueprint.worldHeight
    );
    this.camera.setBounds(blueprint.worldWidth, blueprint.worldHeight);
    this.audioManager.playRoomAudio(blueprint.audio);

    // 1. Register pure solid colliders for this room
    for (const c of blueprint.colliders) {
      this.collision.addColliderRect(c.left, c.top, c.width, c.height);
    }

    // 2. Build visual decoration layer (specialized room art or reusable themed layer)
    const ownedDisplayObjects: Phaser.GameObjects.GameObject[] = [];
    let awakeningArt: AwakeningArtLayer | null = null;
    let shelterArt: ShelterArtLayer | null = null;
    let shopArt: ShopArtLayer | null = null;
    let passageArt: PassageArtLayer | null = null;
    let hollowBloomArt: HollowBloomArtLayer | null = null;
    let drownedArchivesArt: DrownedArchivesArtLayer | null = null;
    let shatteredCanopyArt: ShatteredCanopyArtLayer | null = null;

    const isAwakening = Boolean(
      blueprint.theme.useAwakeningArt || blueprint.theme.artStyle === "awakening"
    );
    const isShelter = blueprint.theme.artStyle === "shelter";
    const isShop = blueprint.theme.artStyle === "shop";
    const isPassage = blueprint.theme.artStyle === "passage";
    const isHollowBloom = blueprint.theme.artStyle === "hollow_bloom";
    const isDrownedArchives = blueprint.theme.artStyle === "drowned_archives";
    const isShatteredCanopy = blueprint.theme.artStyle === "shattered_canopy";
    let legacyThemedVisualsActive = false;

    if (isAwakening) {
      await ensureAwakeningAssetsLoaded(this.scene);
      awakeningArt = new AwakeningArtLayer(this.scene);
      awakeningArt.build(
        blueprint.worldWidth,
        blueprint.worldHeight,
        blueprint.colliders,
        blueprint.waterZones[0],
        blueprint.climbZones
      );
    } else if (isShelter) {
      await ensureAwakeningAssetsLoaded(this.scene);
      registerAwakeningAtlasFrames(this.scene);
      shelterArt = new ShelterArtLayer(this.scene);
      shelterArt.build(
        blueprint.worldWidth,
        blueprint.worldHeight,
        blueprint.colliders,
        blueprint.climbZones[0],
        blueprint.npc ? { x: blueprint.npc.x, y: blueprint.npc.y } : { x: 1235, y: 535 },
        blueprint.waterZones[0],
        {
          climbZones: blueprint.climbZones,
          waterZones: blueprint.waterZones,
          checkpointPos: blueprint.checkpoints[0]
            ? { x: blueprint.checkpoints[0].x, y: blueprint.checkpoints[0].y }
            : { x: 1190, y: 805 },
          trainingTargets:
            blueprint.trainingTargets ??
            (blueprint.trainingTarget ? [blueprint.trainingTarget] : []),
        }
      );
    } else if (isShop) {
      await ensureAwakeningAssetsLoaded(this.scene);
      registerAwakeningAtlasFrames(this.scene);
      shopArt = new ShopArtLayer(this.scene);
      shopArt.build(
        blueprint.worldWidth,
        blueprint.worldHeight,
        blueprint.colliders,
        blueprint.npc ? { x: blueprint.npc.x, y: blueprint.npc.y } : { x: 960, y: 580 },
        blueprint.breakableProps ?? []
      );
    } else if (isPassage) {
      await ensureShelterAssetsLoaded(this.scene);
      passageArt = new PassageArtLayer(this.scene);
      passageArt.build(blueprint);
    } else if (isHollowBloom) {
      await ensureHollowBloomAssetsLoaded(this.scene);
      hollowBloomArt = new HollowBloomArtLayer(this.scene);
      hollowBloomArt.build(blueprint);
    } else if (isDrownedArchives) {
      await ensureDrownedArchivesAssetsLoaded(this.scene);
      drownedArchivesArt = new DrownedArchivesArtLayer(this.scene);
      drownedArchivesArt.build(blueprint);
    } else if (isShatteredCanopy) {
      await ensureShatteredCanopyAssetsLoaded(this.scene);
      shatteredCanopyArt = new ShatteredCanopyArtLayer(this.scene);
      shatteredCanopyArt.build(blueprint);
    } else {
      legacyThemedVisualsActive = true;
      this.buildThemedRoomVisuals(blueprint, ownedDisplayObjects);
    }

    const atmosphereOptions = {
      includeParallaxBackdrop:
        !isAwakening &&
        !isShelter &&
        !isShop &&
        !isPassage &&
        !isHollowBloom &&
        !isDrownedArchives &&
        !isShatteredCanopy,
      includeFog:
        !isAwakening &&
        !isShelter &&
        !isShop &&
        !isPassage &&
        !isHollowBloom &&
        !isDrownedArchives &&
        !isShatteredCanopy,
      includeDustMotes:
        !isAwakening &&
        !isShelter &&
        !isShop &&
        !isPassage &&
        !isHollowBloom &&
        !isDrownedArchives &&
        !isShatteredCanopy,
      includeWaterEffects:
        !isAwakening &&
        !isShelter &&
        !isShop &&
        !isPassage &&
        !isHollowBloom &&
        !isDrownedArchives &&
        !isShatteredCanopy,
      includeMushroomsAndPlants:
        !isAwakening &&
        !isShelter &&
        !isShop &&
        !isPassage &&
        !isHollowBloom &&
        !isDrownedArchives &&
        !isShatteredCanopy,
      includeDistantCreatures:
        !isShelter &&
        !isAwakening &&
        !isShop &&
        !isPassage &&
        !isHollowBloom &&
        !isDrownedArchives &&
        !isShatteredCanopy,
      includeDynamicLighting: true,
    };
    const atmosphere = new AtmosphericSystem(this.scene);
    atmosphere.build(blueprint, atmosphereOptions);

    if (isDebugCollidersEnabled()) {
      this.buildDebugColliderOverlay(blueprint, ownedDisplayObjects);
    }

    // 3. Render shared metal floor grates and root-shadow hiding alcoves
    this.buildAcousticAndStealthZones(blueprint, ownedDisplayObjects);

    // 4. Build interactive co-op objects & enemy views
    const objectsView = new CoopObjectsView(
      this.scene,
      blueprint,
      this.collision.getGroup()
    );
    const trapsView = new PassageTrapsView(
      this.scene,
      blueprint,
      this.collision
    );

    const enemies = new Map<string, RoomEnemyView>();
    for (const e of blueprint.enemies) {
      if (e.species === "pebble_tumbler") {
        enemies.set(e.id, new PebbleTumblerView(this.scene, e, { hollowBloom: isHollowBloom }));
      } else if (e.species === "lantern_mite") {
        enemies.set(e.id, new LanternMiteView(this.scene, e, { hollowBloom: isHollowBloom }));
      } else {
        enemies.set(e.id, new SentinelView(this.scene, e.startX, e.y));
      }
    }

    const listenerView = blueprint.listener
      ? new ListenerView(
          this.scene,
          blueprint.listener.startX,
          blueprint.listener.y
        )
      : null;

    const bossView = isHollowBloom
      ? new CorruptedKipBossView(this.scene)
      : blueprint.roomId === "room_06"
        ? new KingKipBossView(this.scene)
        : null;

    const loaded: LoadedRoom = {
      blueprint,
      objectsView,
      trapsView,
      enemies,
      bossView,
      hollowBloomArt,
      listenerView,
      getDebugInfo: () => ({
        roomId: blueprint.roomId,
        artStyle: blueprint.theme.artStyle,
        awakeningArtInstantiated: Boolean(awakeningArt),
        shelterArtInstantiated: Boolean(shelterArt),
        legacyThemedVisualsActive,
        atmosphericOptions: atmosphereOptions,
        shelterDiagnostics: shelterArt?.getDiagnostics() ?? null,
      }),
      triggerInteractionEffect: (effect: string, listenerX?: number) => {
        if (effect === "npc_talk" || effect === "shop_open") {
          shelterArt?.playCaretakerReaction(listenerX);
          shopArt?.playReaction("shop_open");
        } else if (
          effect === "shop_close" ||
          effect === "select_echo_sword" ||
          effect === "select_echo_dagger" ||
          effect === "select_echo_amplifier" ||
          effect === "select_heart_container" ||
          effect === "purchase_success" ||
          effect === "purchase_fail"
        ) {
          shopArt?.playReaction(effect as FinneasReactionKind);
        } else if (effect === "echo_nest_heal") {
          shelterArt?.playEchoNestPulse();
          objectsView.playCrystalPulse(listenerX);
        } else if (effect === "lever_pulled" || effect === "shortcut_opened") {
          // Visual + audio confirmation happens smoothly when persistent worldState applies.
          this.scene.cameras.main.shake(90, 0.0022);
        } else {
          objectsView.playCrystalPulse(listenerX);
        }
      },
      onSnapshot: (snapshot: WorldSnapshot) => {
        drownedArchivesArt?.applySnapshot(snapshot);
        shatteredCanopyArt?.applySnapshot(snapshot);
        shopArt?.syncBreakableProps(new Set(snapshot.worldState?.openedShortcuts ?? []));
        if (bossView && snapshot.boss) {
          bossView.applySnapshot(snapshot.boss);
          if (hollowBloomArt) {
            const mode =
              snapshot.boss.state === "defeated"
                ? "purified"
                : snapshot.boss.state === "dormant"
                ? "dormant"
                : "active";
            hollowBloomArt.setArenaCorruptedState(mode, snapshot.boss.phase);
          }
        }
      },
      updateVisuals: (
        time: number,
        deltaMs: number,
        localFocus?: Point2D | null,
        partnerFocus?: Point2D | null
      ) => {
        awakeningArt?.update(deltaMs, localFocus, partnerFocus);
        shelterArt?.update(deltaMs, localFocus, partnerFocus);
        let nearestShopDist = 999;
        if (shopArt && blueprint.npc) {
          const d1 = localFocus
            ? Math.hypot(localFocus.x - blueprint.npc.x, localFocus.y - blueprint.npc.y)
            : 999;
          const d2 = partnerFocus
            ? Math.hypot(partnerFocus.x - blueprint.npc.x, partnerFocus.y - blueprint.npc.y)
            : 999;
          nearestShopDist = Math.min(d1, d2);
        }
        shopArt?.update(deltaMs, nearestShopDist, this.shopOpen);
        passageArt?.update(deltaMs);
        hollowBloomArt?.update(deltaMs);
        drownedArchivesArt?.update(deltaMs, blueprint.currentZones, trapsView.getSimTimeMs());
        shatteredCanopyArt?.update(deltaMs, blueprint.waterZones);
        atmosphere.update(deltaMs, localFocus, partnerFocus);
        for (const enemy of enemies.values()) {
          enemy.update(time, deltaMs);
        }
        bossView?.update(time, deltaMs);
        listenerView?.update(deltaMs);
      },
      unload: () => {
        awakeningArt?.destroy();
        shelterArt?.destroy();
        shopArt?.destroy();
        passageArt?.destroy();
        hollowBloomArt?.destroy();
        drownedArchivesArt?.destroy();
        shatteredCanopyArt?.destroy();
        atmosphere.destroy();
        objectsView.destroy();
        trapsView.destroy();
        listenerView?.destroy();
        for (const enemy of enemies.values()) {
          enemy.destroy();
        }
        enemies.clear();
        bossView?.destroy();
        for (const obj of ownedDisplayObjects) {
          obj.destroy();
        }
        ownedDisplayObjects.length = 0;
        this.collision.clearAll();
      },
    };

    this.activeRoom = loaded;
    return loaded;
  }

  applySnapshot(snapshot: WorldSnapshot, listenerX?: number): void {
    if (!this.activeRoom || this.activeRoom.blueprint.roomId !== snapshot.roomId) {
      return;
    }

    this.activeRoom.objectsView.applySnapshot(snapshot, listenerX);
    this.activeRoom.trapsView.applySnapshot(snapshot);
    this.activeRoom.onSnapshot?.(snapshot);
    for (const enemyState of snapshot.enemies) {
      const view = this.activeRoom.enemies.get(enemyState.id);
      view?.applySnapshot(enemyState);
    }
    if (snapshot.listener && this.activeRoom.listenerView) {
      this.activeRoom.listenerView.applySnapshot(snapshot.listener);
    }
  }

  unloadActiveRoom(): void {
    if (this.activeRoom) {
      this.activeRoom.unload();
      this.activeRoom = null;
    }
  }

  private buildAcousticAndStealthZones(
    blueprint: RoomBlueprint,
    owned: Phaser.GameObjects.GameObject[]
  ): void {
    const isHollowBloom = blueprint.theme.artStyle === "hollow_bloom";
    const isDrownedArchives = blueprint.theme.artStyle === "drowned_archives";
    const gfx = this.scene.add.graphics().setDepth(isHollowBloom || isDrownedArchives ? 1.5 : 4);
    const isAwakening = Boolean(
      blueprint.theme.useAwakeningArt || blueprint.theme.artStyle === "awakening"
    );

    // Resonant metal floor grates
    for (const m of blueprint.metalZones) {
      gfx.fillStyle(isAwakening ? 0x2f2a24 : isHollowBloom ? 0x241e38 : 0x334155, 0.9);
      gfx.fillRect(m.x, m.y + 10, m.width, 10);
      gfx.lineStyle(1.4, isAwakening ? 0x78654b : isHollowBloom ? 0x72599e : 0xfbbf24, isAwakening ? 0.48 : 0.45);
      gfx.strokeRect(m.x, m.y + 10, m.width, 10);
      for (let rx = m.x + 12; rx < m.x + m.width - 8; rx += 16) {
        gfx.beginPath();
        gfx.moveTo(rx, m.y + 10);
        gfx.lineTo(rx, m.y + 20);
        gfx.strokePath();
      }
    }

    // Dark root-shadow hiding alcoves (suppressed in Hollow Bloom so painted root alcoves replace dark boxes)
    if (!isHollowBloom) {
      for (const h of blueprint.hideZones) {
        gfx.fillStyle(0x03070b, isAwakening ? 0.58 : 0.72);
        gfx.fillRoundedRect(h.x, h.y, h.width, h.height, { tl: 24, tr: 24, bl: 0, br: 0 });
        if (!isAwakening) {
          gfx.lineStyle(1.5, 0x334155, 0.45);
          gfx.strokeRoundedRect(h.x, h.y, h.width, h.height, { tl: 24, tr: 24, bl: 0, br: 0 });
        }
      }
    }

    owned.push(gfx);
  }

  private buildDebugColliderOverlay(
    blueprint: RoomBlueprint,
    owned: Phaser.GameObjects.GameObject[]
  ): void {
    const gfx = this.scene.add.graphics().setDepth(45);
    gfx.lineStyle(2, 0x22d3ee, 0.85);
    for (const c of blueprint.colliders) {
      gfx.strokeRect(c.left, c.top, c.width, c.height);
    }
    gfx.lineStyle(2, 0xfbbf24, 0.85);
    for (const cz of blueprint.climbZones) {
      gfx.strokeRect(cz.x, cz.y, cz.width, cz.height);
    }
    gfx.lineStyle(2, 0x38bdf8, 0.85);
    for (const t of blueprint.transitions) {
      gfx.strokeRect(t.x - t.width / 2, t.y, t.width, t.height);
    }
    owned.push(gfx);
  }

  private async resolveBlueprint(roomId: string): Promise<RoomBlueprint> {
    const cached = this.blueprintCache.get(roomId);
    if (cached) {
      return cached;
    }

    const base = getClientRoomBlueprint(roomId);
    if (base.tiledMapUrl) {
      const parsed = await this.tiledLoader.load(base.tiledMapUrl, base);
      this.blueprintCache.set(roomId, parsed);
      return parsed;
    }

    this.blueprintCache.set(roomId, base);
    return base;
  }

  private buildThemedRoomVisuals(
    blueprint: RoomBlueprint,
    owned: Phaser.GameObjects.GameObject[]
  ): void {
    const { worldWidth, worldHeight, theme } = blueprint;

    const sky = this.scene.add.graphics().setDepth(-20);
    sky.fillGradientStyle(
      theme.topColor,
      theme.topColor,
      theme.bottomColor,
      theme.topColor,
      1
    );
    sky.fillRect(0, 0, worldWidth, worldHeight);
    owned.push(sky);

    for (let x = 220; x < worldWidth; x += 360) {
      owned.push(
        this.scene.add
          .rectangle(x, worldHeight, 84, 620, 0x0b1a20, 0.45)
          .setOrigin(0.5, 1)
          .setScrollFactor(0.38, 0.75)
          .setDepth(-12)
      );
    }

    // Region-distinct silhouettes & environmental storytelling landmarks (Passage & Overgrowth)
    if (blueprint.regionId === "forgotten_passage") {
      const passageGfx = this.scene.add.graphics().setDepth(-8);
      for (const ax of [520, 1280, 1960]) {
        passageGfx.lineStyle(3, 0x27474c, 0.52);
        passageGfx.strokeRoundedRect(ax - 75, 470, 150, 290, { tl: 72, tr: 72, bl: 0, br: 0 });
        passageGfx.lineStyle(1.5, 0x5eead4, 0.2);
        passageGfx.lineBetween(ax - 42, 474, ax - 48, 560);
        passageGfx.lineBetween(ax + 38, 476, ax + 44, 590);
      }
      owned.push(passageGfx);
    } else if (blueprint.regionId === "overgrowth") {
      const canopyGfx = this.scene.add.graphics().setDepth(-8);
      for (let rx = 240; rx < worldWidth - 180; rx += 320) {
        canopyGfx.fillStyle(0x0a2e25, 0.55);
        canopyGfx.fillRect(rx - 22, 0, 44, 240);
        canopyGfx.lineStyle(2.5, 0x34d399, 0.34);
        canopyGfx.lineBetween(rx - 14, 140, rx - 32, 310);
        canopyGfx.lineBetween(rx + 12, 160, rx + 26, 290);
      }
      // Subtle emerald light shafts descending onto canopy bridges
      for (const lx of [560, 1050, 1450]) {
        canopyGfx.fillStyle(0x34d399, 0.05);
        canopyGfx.fillTriangle(lx - 45, 0, lx + 45, 0, lx + 120, 760);
      }
      owned.push(canopyGfx);
    } else if (blueprint.regionId === "broken_chasm") {
      const chasmGfx = this.scene.add.graphics().setDepth(-8);
      for (const cx of [640, 895, 1185, 1435]) {
        chasmGfx.lineStyle(3, 0x334155, 0.65);
        chasmGfx.lineBetween(cx, 0, cx, 780);
        chasmGfx.fillStyle(0x38bdf8, 0.14);
        chasmGfx.fillCircle(cx, 440, 7);
      }
      chasmGfx.fillStyle(0x0b2533, 0.25);
      chasmGfx.fillRect(620, 880, 840, 240);
      owned.push(chasmGfx);
    } else if (blueprint.regionId === "glowbug_nest") {
      const nestGfx = this.scene.add.graphics().setDepth(-8);
      for (const mx of [440, 820, 1210, 1620]) {
        nestGfx.fillStyle(0x164e63, 0.45);
        nestGfx.fillEllipse(mx, 480, 130, 38);
        nestGfx.lineStyle(2, 0x7dd3fc, 0.35);
        nestGfx.strokeEllipse(mx, 480, 130, 38);
        nestGfx.fillStyle(0x0c3442, 0.6);
        nestGfx.fillRect(mx - 10, 495, 20, 265);
      }
      owned.push(nestGfx);
    } else if (blueprint.regionId === "listener_territory") {
      const pipeGfx = this.scene.add.graphics().setDepth(-8);
      for (const px of [440, 885, 1340, 1780]) {
        pipeGfx.fillStyle(0x1e293b, 0.62);
        pipeGfx.fillRect(px - 14, 0, 28, 760);
        pipeGfx.lineStyle(1.5, 0x475569, 0.55);
        pipeGfx.strokeRect(px - 14, 0, 28, 760);
      }
      pipeGfx.fillStyle(0x67e8f9, 0.08);
      pipeGfx.fillRect(838, 499, 94, 36);
      owned.push(pipeGfx);
    } else if (blueprint.regionId === "flooded_chamber") {
      const gearGfx = this.scene.add.graphics().setDepth(-8);
      for (const gx of [780, 1240, 1620]) {
        gearGfx.lineStyle(3, 0x2a546b, 0.45);
        gearGfx.strokeCircle(gx, 690, 84);
        gearGfx.strokeCircle(gx, 690, 42);
      }
      owned.push(gearGfx);
    } else if (blueprint.regionId === "forgotten_shrine") {
      const shrineGfx = this.scene.add.graphics().setDepth(-8);
      for (const sx of [560, 1120, 1620, 2240]) {
        shrineGfx.fillStyle(0x0f252b, 0.72);
        shrineGfx.fillRect(sx - 34, 180, 68, 580);
        shrineGfx.lineStyle(2, 0x5eead4, 0.3);
        shrineGfx.strokeRect(sx - 34, 180, 68, 580);
        shrineGfx.strokeCircle(sx, 360, 18);
      }
      owned.push(shrineGfx);
    } else if (blueprint.regionId === "last_crossing") {
      const gateGfx = this.scene.add.graphics().setDepth(-8);
      gateGfx.lineStyle(4, 0x3b677f, 0.55);
      gateGfx.strokeRoundedRect(1890, 230, 260, 530, { tl: 120, tr: 120, bl: 0, br: 0 });
      gateGfx.lineStyle(2, 0x67e8f9, 0.35);
      gateGfx.strokeRoundedRect(1915, 255, 210, 505, { tl: 96, tr: 96, bl: 0, br: 0 });
      owned.push(gateGfx);
    } else if (blueprint.regionId === "other_world") {
      const horizonGfx = this.scene.add.graphics().setDepth(-10).setScrollFactor(0.3, 0.7);
      // Distant colossal monolith silhouette & glowing pale spires
      horizonGfx.fillStyle(0x091b26, 0.78);
      horizonGfx.fillTriangle(1240, 880, 1460, 130, 1680, 880);
      horizonGfx.fillStyle(0x99f6e4, 0.08);
      horizonGfx.fillCircle(1460, 260, 210);
      for (const fx of [420, 760, 1080, 1380, 1840]) {
        horizonGfx.fillStyle(0x163845, 0.6);
        horizonGfx.fillRoundedRect(fx, 260 + (fx % 120), 92, 34, 8);
      }
      owned.push(horizonGfx);
    }

    const stone = this.scene.add.graphics().setDepth(2);
    for (const c of blueprint.colliders) {
      stone.fillStyle(theme.stoneFill, 1);
      stone.fillRect(c.left, c.top, c.width, c.height);
      stone.lineStyle(2, theme.stoneStroke, 0.9);
      stone.strokeRect(c.left, c.top, c.width, c.height);

      // Subtle rim highlight along walkable ledge top for crisp readability
      if (c.height <= 260) {
        stone.lineStyle(1.5, theme.accentColor, 0.34);
        stone.beginPath();
        stone.moveTo(c.left + 2, c.top + 1);
        stone.lineTo(c.left + c.width - 2, c.top + 1);
        stone.strokePath();
      }

      if (c.mossyTop) {
        stone.fillStyle(theme.accentColor, 0.35);
        for (let mx = c.left + 18; mx < c.left + c.width - 28; mx += 72) {
          stone.fillRoundedRect(mx, c.top - 2, 24, 5, 2.5);
        }
      }
    }
    owned.push(stone);

    for (const z of blueprint.climbZones) {
      const cx = z.x + z.width / 2;
      owned.push(
        this.scene.add
          .rectangle(cx, z.y, 6, z.height, theme.accentColor, 0.35)
          .setOrigin(0.5, 0)
          .setDepth(3)
      );
      for (let y = z.y + 18; y < z.y + z.height - 6; y += 26) {
        owned.push(
          this.scene.add
            .rectangle(cx, y, 22, 4, theme.accentColor, 0.65)
            .setDepth(3)
        );
      }
    }

    for (const pool of blueprint.waterZones) {
      owned.push(
        this.scene.add
          .rectangle(pool.x, pool.y, pool.width, pool.height, 0x0c4a6e, 0.38)
          .setOrigin(0, 0)
          .setDepth(6)
      );
      owned.push(
        this.scene.add
          .rectangle(pool.x, pool.y, pool.width, 2.5, 0x67e8f9, 0.65)
          .setOrigin(0, 0)
          .setDepth(7)
      );
    }
  }
}
