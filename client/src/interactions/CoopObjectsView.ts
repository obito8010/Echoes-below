import Phaser from "phaser";
import { GameSoundEffects } from "../audio/GameSoundEffects";
import type { EchoShardVariant, LevelEchoShardSpec, RoomBlueprint, TransitionDirection } from "../levels/LevelTypes";
import { getEchoShardValueByVariant } from "../levels/LevelTypes";
import { AWAKENING_ASSET_KEYS } from "../levels/AwakeningAssetManifest";
import { SHELTER_ASSET_KEYS } from "../levels/ShelterAssetManifest";
import type { WorldSnapshot } from "../network/GameplaySync";

export const ECHO_SHARD_ATLAS_KEY = "echo_shards_atlas";

export function spawnFloatingShardValue(
  scene: Phaser.Scene,
  x: number,
  y: number,
  value: number
): void {
  const label = scene.add
    .text(x, y, `+${value}`, {
      fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
      fontSize: value >= 10 ? "18px" : value >= 5 ? "16px" : "15px",
      fontStyle: "bold",
      color: "#ccfbf1",
      stroke: "#042f2e",
      strokeThickness: 4,
    })
    .setOrigin(0.5, 0.5)
    .setDepth(14);
  scene.tweens.add({
    targets: label,
    y: y - 34,
    alpha: 0,
    duration: 680,
    ease: "Cubic.easeOut",
    onComplete: () => label.destroy(),
  });
}

const SINGLE_COIN_VARIANTS: readonly EchoShardVariant[] = ["coin_single", "coin_tilted"];
const GROUP_3_VARIANTS: readonly EchoShardVariant[] = ["coin_pair", "coin_trio", "rock_pair", "roots_cluster"];
const BUNDLE_5_VARIANTS: readonly EchoShardVariant[] = ["coin_stack", "urn_spill"];
const LARGE_10_VARIANTS: readonly EchoShardVariant[] = ["coin_pile_large", "cave_stash", "mound_pile"];

const GROUNDED_VARIANT_SET = new Set<EchoShardVariant>([
  "rock_single",
  "rock_pair",
  "roots_cluster",
  "cave_stash",
  "urn_spill",
  "mound_pile",
  "coin_stack",
  "coin_pile_large",
]);

function hashShardSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pickWorldShardVariant(roomId: string, shard: LevelEchoShardSpec): EchoShardVariant {
  if (shard.variant) {
    return shard.variant;
  }
  const h = hashShardSeed(`${roomId}:${shard.id}:${shard.seed ?? 0}`);
  const val = shard.value ?? 1;
  if (val >= 10) return LARGE_10_VARIANTS[h % LARGE_10_VARIANTS.length];
  if (val >= 5) return BUNDLE_5_VARIANTS[h % BUNDLE_5_VARIANTS.length];
  if (val >= 3) return GROUP_3_VARIANTS[h % GROUP_3_VARIANTS.length];
  if (shard.grounded) return "rock_single";
  return SINGLE_COIN_VARIANTS[h % SINGLE_COIN_VARIANTS.length];
}

function pickDroppedCoinVariant(dropId: string): EchoShardVariant {
  const h = hashShardSeed(dropId);
  return h % 2 === 0 ? "coin_single" : "coin_tilted";
}

type TransitionVisual = {
  id: string;
  x: number;
  requiresDoor: boolean;
  requiredFlag?: string;
  triggerMode?: "touch" | "interact";
  direction?: TransitionDirection;
  arch: Phaser.GameObjects.Rectangle;
  lanternLeft: Phaser.GameObjects.Arc;
  lanternRight: Phaser.GameObjects.Arc;
};

type CheckpointVisual = {
  id: string;
  beacon: Phaser.GameObjects.Arc;
};

type SecretVisual = {
  id: string;
  veil: Phaser.GameObjects.Rectangle;
  revealed: boolean;
};

type ShardVisual = {
  id: string;
  x: number;
  y: number;
  value: number;
  container: Phaser.GameObjects.Container;
  bobTween?: Phaser.Tweens.Tween;
  collected: boolean;
};

type LeverVisual = {
  id: string;
  x: number;
  flagId: string;
  handle: Phaser.GameObjects.Rectangle;
  orb: Phaser.GameObjects.Arc;
  activated: boolean;
};

type ShortcutWallVisual = {
  id: string;
  x: number;
  flagId: string;
  kind: "breakable" | "gate" | "root_barrier" | "echo_bridge";
  wallRect: Phaser.GameObjects.Rectangle;
  detailGfx: Phaser.GameObjects.Graphics;
  artStoneOverlay: Phaser.GameObjects.Image | null;
  artOverlay: Phaser.GameObjects.Image | null;
  body: Phaser.Physics.Arcade.StaticBody;
  isOpen: boolean;
};

function hasWorldFlag(snapshot: WorldSnapshot, flagId: string): boolean {
  const ws = snapshot.worldState;
  if (!ws) return false;
  return (
    ws.openedShortcuts.includes(flagId) ||
    ws.activatedLevers.includes(flagId) ||
    ws.unlockedPassages.includes(flagId)
  );
}

/**
 * Renders diegetic interactive objects across connected regions:
 * optional pressure plates & energy conduits, Resonance Crystals, Sealed Doors,
 * levers, breakable/gated shortcut barriers, checkpoints, hazards, secret veils,
 * and multi-directional region transitions (east, west, shaft_up, drop_down, secret).
 */
export class CoopObjectsView {
  private readonly ownedObjects: Phaser.GameObjects.GameObject[] = [];

  private readonly plateABox: Phaser.GameObjects.Rectangle | null = null;
  private readonly plateAGlow: Phaser.GameObjects.Ellipse | null = null;
  private readonly plateARune: Phaser.GameObjects.Arc | null = null;
  private readonly plateBBox: Phaser.GameObjects.Rectangle | null = null;
  private readonly plateBGlow: Phaser.GameObjects.Ellipse | null = null;
  private readonly plateBRune: Phaser.GameObjects.Arc | null = null;

  private readonly conduitA: Phaser.GameObjects.Graphics | null = null;
  private readonly conduitB: Phaser.GameObjects.Graphics | null = null;

  private readonly crystalShape: Phaser.GameObjects.Polygon | null = null;
  private readonly crystalHalo: Phaser.GameObjects.Arc | null = null;

  private readonly doorRect: Phaser.GameObjects.Rectangle | null = null;
  private readonly doorArtOverlay: Phaser.GameObjects.Image | null = null;
  private readonly doorSealLeft: Phaser.GameObjects.Arc | null = null;
  private readonly doorSealRight: Phaser.GameObjects.Arc | null = null;
  private readonly doorBody: Phaser.Physics.Arcade.StaticBody | null = null;
  private readonly doorOpenY: number = 0;
  private isDoorOpen = false;
  private hasAppliedInitialSnapshot = false;
  private prevPlateA = false;
  private prevPlateB = false;

  private readonly levers: LeverVisual[] = [];
  private readonly shortcutWalls: ShortcutWallVisual[] = [];
  private bossExitLockVisual: { rect: Phaser.GameObjects.Rectangle; runes: Phaser.GameObjects.Graphics; locked: boolean } | null = null;
  private readonly transitions: TransitionVisual[] = [];
  private readonly checkpoints: CheckpointVisual[] = [];
  private readonly secrets: SecretVisual[] = [];
  private readonly shards: ShardVisual[] = [];
  private readonly droppedShardViews = new Map<
    string,
    {
      x: number;
      y: number;
      container: Phaser.GameObjects.Container;
      shadow: Phaser.GameObjects.Ellipse;
      bobTween: Phaser.Tweens.Tween;
    }
  >();
  private readonly trainingRigs = new Map<
    string,
    {
      rig: Phaser.GameObjects.Container;
      rune: Phaser.GameObjects.Arc;
      defaultFill: number;
    }
  >();
  private readonly lastTrainingHitsById = new Map<string, number>();

  private resonanceView: {
    amberHalo: Phaser.GameObjects.Arc;
    amberCrystal: Phaser.GameObjects.Image | Phaser.GameObjects.Polygon;
    cyanHalo: Phaser.GameObjects.Arc;
    cyanCrystal: Phaser.GameObjects.Image | Phaser.GameObjects.Polygon;
    centerHalo: Phaser.GameObjects.Arc;
    conduitGfx: Phaser.GameObjects.Graphics;
    amberX: number;
    amberY: number;
    cyanX: number;
    cyanY: number;
    centerX: number;
    centerY: number;
    gateX: number;
    lastFeedbackSeq: number;
    lastSolved: boolean;
  } | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly blueprint: RoomBlueprint,
    solidGroup: Phaser.Physics.Arcade.StaticGroup
  ) {
    const isShelterRoom = Boolean(blueprint.isShelter);
    const isAwakeningRoom = Boolean(
      !isShelterRoom && (blueprint.theme.useAwakeningArt || blueprint.theme.artStyle === "awakening")
    );
    const isShopRoom = blueprint.theme.artStyle === "shop";
    const isPassageRoom = blueprint.theme.artStyle === "passage";
    const isHollowBloomRoom = blueprint.theme.artStyle === "hollow_bloom";
    const isArtisticRoom = Boolean(
      isShelterRoom || isAwakeningRoom || isShopRoom || isPassageRoom || isHollowBloomRoom
    );

    const hasPlatformAtlas =
      scene.textures.exists(SHELTER_ASSET_KEYS.PLATFORM_TILES) &&
      scene.textures.get(SHELTER_ASSET_KEYS.PLATFORM_TILES).has("plat_stone_steps");
    const hasClimbAtlas =
      scene.textures.exists(SHELTER_ASSET_KEYS.CLIMB_ROOTS) &&
      scene.textures.get(SHELTER_ASSET_KEYS.CLIMB_ROOTS).has("climb_vine_twisted");
    const hasAwakeningTempleAtlas =
      isAwakeningRoom &&
      scene.textures.exists(AWAKENING_ASSET_KEYS.TEMPLE_PACK) &&
      scene.textures.get(AWAKENING_ASSET_KEYS.TEMPLE_PACK).has("awk_sun_pedestal");

    const pA = blueprint.plates[0] ?? null;
    const pB = blueprint.plates[1] ?? null;

    if (pA) {
      this.plateAGlow = this.track(
        scene.add
          .ellipse(
            pA.x,
            pA.y + 4,
            pA.width * 1.15,
            20,
            isArtisticRoom ? 0xd97706 : 0x2dd4bf,
            isArtisticRoom ? 0.14 : 0.14
          )
          .setDepth(4)
      );
      this.plateABox = this.track(
        scene.add
          .rectangle(
            pA.x,
            pA.y + pA.height / 2,
            isAwakeningRoom && hasAwakeningTempleAtlas ? pA.width * 0.62 : pA.width,
            isAwakeningRoom && hasAwakeningTempleAtlas ? 6 : pA.height,
            isArtisticRoom ? 0x27231d : 0x162a33,
            isAwakeningRoom && hasAwakeningTempleAtlas ? 0.08 : 1
          )
          .setStrokeStyle(
            1.5,
            isArtisticRoom ? 0x786952 : 0x5eead4,
            isAwakeningRoom && hasAwakeningTempleAtlas ? 0.16 : isArtisticRoom ? 0.72 : 0.75
          )
          .setDepth(isAwakeningRoom && hasAwakeningTempleAtlas ? 5.18 : 5)
      );
      if (isAwakeningRoom && hasAwakeningTempleAtlas) {
        this.track(
          scene.add
            .image(pA.x, pA.y + pA.height + 2, AWAKENING_ASSET_KEYS.TEMPLE_PACK, "awk_sun_pedestal")
            .setOrigin(0.5, 1)
            .setDisplaySize(84, 58)
            .setDepth(5.08)
        );
        this.plateARune = this.track(
          scene.add
            .circle(pA.x, pA.y + pA.height - 20, 7, 0xfbbf24, 0.22)
            .setStrokeStyle(1.4, 0xfbbf24, 0.45)
            .setDepth(5.22)
        );
      } else if (isAwakeningRoom && hasPlatformAtlas) {
        this.track(
          scene.add
            .image(pA.x, pA.y + pA.height + 2, SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_stone_steps")
            .setOrigin(0.5, 0.72)
            .setDisplaySize(pA.width + 24, 28)
            .setTint(0x9ca69a)
            .setDepth(4.8)
        );
        this.plateARune = this.track(
          scene.add
            .circle(pA.x, pA.y + pA.height * 0.45, 7, 0x452b12, 0.92)
            .setStrokeStyle(1.8, 0xfbbf24, 0.68)
            .setDepth(5.2)
        );
      }
    }

    if (pB) {
      this.plateBGlow = this.track(
        scene.add
          .ellipse(
            pB.x,
            pB.y + 4,
            pB.width * 1.15,
            20,
            isAwakeningRoom ? 0x2dd4bf : isArtisticRoom ? 0xd97706 : 0x2dd4bf,
            isArtisticRoom ? 0.14 : 0.14
          )
          .setDepth(4)
      );
      this.plateBBox = this.track(
        scene.add
          .rectangle(
            pB.x,
            pB.y + pB.height / 2,
            isAwakeningRoom && hasAwakeningTempleAtlas ? pB.width * 0.62 : pB.width,
            isAwakeningRoom && hasAwakeningTempleAtlas ? 6 : pB.height,
            isArtisticRoom ? 0x222926 : 0x162a33,
            isAwakeningRoom && hasAwakeningTempleAtlas ? 0.08 : 1
          )
          .setStrokeStyle(
            1.5,
            isAwakeningRoom ? 0x4d8a84 : isArtisticRoom ? 0x786952 : 0x5eead4,
            isAwakeningRoom && hasAwakeningTempleAtlas ? 0.16 : isArtisticRoom ? 0.78 : 0.75
          )
          .setDepth(isAwakeningRoom && hasAwakeningTempleAtlas ? 5.18 : 5)
      );
      if (isAwakeningRoom && hasAwakeningTempleAtlas) {
        this.track(
          scene.add
            .image(pB.x, pB.y + pB.height + 2, AWAKENING_ASSET_KEYS.TEMPLE_PACK, "awk_moon_pedestal")
            .setOrigin(0.5, 1)
            .setDisplaySize(86, 62)
            .setDepth(5.08)
        );
        this.plateBRune = this.track(
          scene.add
            .circle(pB.x, pB.y + pB.height - 20, 7, 0x38bdf8, 0.22)
            .setStrokeStyle(1.4, 0x38bdf8, 0.45)
            .setDepth(5.22)
        );
      } else if (isAwakeningRoom && hasPlatformAtlas) {
        this.track(
          scene.add
            .image(pB.x, pB.y + pB.height + 2, SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_stone_steps")
            .setOrigin(0.5, 0.72)
            .setDisplaySize(pB.width + 24, 28)
            .setTint(0x9ca69a)
            .setDepth(4.8)
        );
        this.plateBRune = this.track(
          scene.add
            .circle(pB.x, pB.y + pB.height * 0.45, 7, 0x16383b, 0.92)
            .setStrokeStyle(1.8, 0x5eead4, 0.68)
            .setDepth(5.2)
        );
      }
    }

    // Sealed Ancient Door (optional in interconnected non-door regions)
    if (blueprint.door) {
      const d = blueprint.door;
      const doorCenterY = d.y + d.height / 2;
      this.doorOpenY = d.y - d.height * 0.45;

      this.doorRect = this.track(
        scene.add
          .rectangle(
            d.x,
            doorCenterY,
            d.width,
            d.height,
            isArtisticRoom ? 0x211e1a : 0x152730
          )
          .setStrokeStyle(
            2,
            isArtisticRoom ? 0x62594a : 0x457d8a,
            isArtisticRoom ? 0.85 : 0.95
          )
          .setDepth(5)
      );
      scene.physics.add.existing(this.doorRect, true);
      solidGroup.add(this.doorRect);
      this.doorBody = this.doorRect.body as Phaser.Physics.Arcade.StaticBody;

      if (
        isAwakeningRoom &&
        hasPlatformAtlas &&
        scene.textures.get(SHELTER_ASSET_KEYS.PLATFORM_TILES).has("plat_pillar_wall")
      ) {
        this.doorRect.setFillStyle(0x211e1a, 0).setStrokeStyle(0, 0x4f5c52, 0);
        this.doorArtOverlay = this.track(
          scene.add
            .image(d.x, doorCenterY - 4, SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_pillar_wall")
            .setOrigin(0.5, 0.5)
            .setDisplaySize(d.width + 14, d.height + 24)
            .setTint(0x869286)
            .setDepth(5.2)
        );
      }

      this.doorSealLeft = this.track(
        scene.add
          .circle(
            d.x - 9,
            doorCenterY - 18,
            6.5,
            isArtisticRoom ? 0x473827 : 0x1e3a46,
            isArtisticRoom ? 0.92 : 0.95
          )
          .setStrokeStyle(
            1.6,
            isArtisticRoom ? 0xd97706 : 0x5eead4,
            0.78
          )
          .setDepth(6)
      );
      this.doorSealRight = this.track(
        scene.add
          .circle(
            d.x + 9,
            doorCenterY + 18,
            6.5,
            isAwakeningRoom ? 0x16383b : isArtisticRoom ? 0x473827 : 0x1e3a46,
            isAwakeningRoom ? 0.92 : 0.95
          )
          .setStrokeStyle(
            1.6,
            isAwakeningRoom ? 0x5eead4 : isArtisticRoom ? 0xd97706 : 0x5eead4,
            0.78
          )
          .setDepth(6)
      );

      if (pA) {
        this.conduitA = this.track(scene.add.graphics().setDepth(4.95));
        this.drawConduit(
          this.conduitA,
          pA.x,
          pA.y + pA.height,
          d.x - 10,
          d.y + 88,
          false,
          isAwakeningRoom ? 0xfbbf24 : 0x5eead4,
          isAwakeningRoom ? 778 : undefined
        );
      }
      if (pB) {
        this.conduitB = this.track(scene.add.graphics().setDepth(4.95));
        this.drawConduit(
          this.conduitB,
          pB.x,
          pB.y + pB.height,
          d.x - 10,
          d.y + 132,
          false,
          isAwakeningRoom ? 0x38bdf8 : 0x5eead4,
          isAwakeningRoom ? 790 : undefined
        );
      }
    }

    // Resonance Crystal (hand-painted stone pedestal altar in Awakening, Echo Nest cradle in Shelter)
    if (blueprint.crystal) {
      const c = blueprint.crystal;
      const useAwakeningAltar =
        isAwakeningRoom &&
        scene.textures.exists(AWAKENING_ASSET_KEYS.NATURE_RUINS) &&
        scene.textures.get(AWAKENING_ASSET_KEYS.NATURE_RUINS).has("awk_crystal_altar");
      this.crystalHalo = this.track(
        scene.add
          .circle(c.x, c.y - (isShelterRoom ? 44 : 34), isShelterRoom ? 42 : 38, 0x67e8f9, 0.16)
          .setDepth(4)
      );
      if (useAwakeningAltar) {
        this.track(
          scene.add
            .image(c.x, c.y + 4, AWAKENING_ASSET_KEYS.NATURE_RUINS, "awk_crystal_altar")
            .setOrigin(0.5, 1)
            .setDisplaySize(78, 84)
            .setDepth(4.9)
        );
      }
      this.crystalShape = this.track(
        scene.add
          .polygon(
            c.x,
            c.y - (isShelterRoom ? 44 : 28),
            [0, -22, 14, 0, 0, 22, -14, 0],
            0x164e63,
            isShelterRoom || useAwakeningAltar ? 0 : 0.95
          )
          .setStrokeStyle(isShelterRoom || useAwakeningAltar ? 0 : 2, 0x67e8f9, isShelterRoom || useAwakeningAltar ? 0 : 0.95)
          .setDepth(5)
      );
    }

    // Mechanical Levers
    for (const lv of blueprint.levers ?? []) {
      this.track(
        scene.add
          .circle(
            lv.x,
            lv.y - 14,
            24,
            isShelterRoom ? 0xf59e0b : 0x2dd4bf,
            isShelterRoom ? 0.06 : 0.1
          )
          .setDepth(3)
      );
      this.track(
        scene.add
          .rectangle(
            lv.x,
            lv.y - 8,
            34,
            14,
            isShelterRoom ? 0x291f17 : 0x1c2b33
          )
          .setStrokeStyle(
            1.5,
            isShelterRoom ? 0x6b533e : 0x456b78,
            isShelterRoom ? 0.75 : 0.9
          )
          .setDepth(4)
      );
      const handle = this.track(
        scene.add
          .rectangle(
            lv.x,
            lv.y - 13,
            6,
            34,
            isShelterRoom ? 0x78614a : 0x64748b
          )
          .setOrigin(0.5, 1)
          .setAngle(-28)
          .setStrokeStyle(
            1,
            isShelterRoom ? 0xa68967 : 0x94a3b8,
            0.85
          )
          .setDepth(5)
      );
      const orb = this.track(
        scene.add
          .circle(
            lv.x,
            lv.y - 47,
            6,
            isShelterRoom ? 0x92400e : 0x1e3a46,
            0.9
          )
          .setStrokeStyle(
            1.2,
            isShelterRoom ? 0xfbbf24 : 0x5eead4,
            isShelterRoom ? 0.65 : 0.65
          )
          .setDepth(6)
      );
      this.levers.push({
        id: lv.id,
        x: lv.x,
        flagId: lv.flagId,
        handle,
        orb,
        activated: false,
      });
    }

    // Unlockable Shortcut Walls / Gates / Root Barriers
    for (const sw of blueprint.shortcutWalls ?? []) {
      const centerY = sw.y + sw.height / 2;
      const fill = isArtisticRoom
        ? sw.kind === "gate"
          ? 0x1d1612
          : sw.kind === "root_barrier"
            ? 0x261d14
            : 0x241b14
        : sw.kind === "gate"
          ? 0x15222b
          : sw.kind === "root_barrier"
            ? 0x1a261f
            : 0x222933;
      const stroke = isArtisticRoom
        ? sw.kind === "gate"
          ? 0x6b5239
          : 0x7c5b3b
        : sw.kind === "gate"
          ? 0x5eead4
          : sw.kind === "root_barrier"
            ? 0x4ade80
            : 0xf59e0b;

      const usePassagePillarArt = (isPassageRoom || isHollowBloomRoom) && hasPlatformAtlas && sw.kind === "gate";
      const useShelterGateArt = isShelterRoom && hasPlatformAtlas && sw.kind === "gate";
      const useAwakeningRootArt = isAwakeningRoom && hasClimbAtlas && sw.kind === "root_barrier";
      const hideShortcutRect = usePassagePillarArt || useAwakeningRootArt || useShelterGateArt;
      const wallRect = this.track(
        scene.add
          .rectangle(sw.x, centerY, sw.width, sw.height, fill, hideShortcutRect ? 0 : 0.94)
          .setStrokeStyle(
            hideShortcutRect ? 0 : isArtisticRoom ? 1.5 : 2,
            stroke,
            hideShortcutRect ? 0 : isArtisticRoom ? 0.62 : 0.78
          )
          .setDepth(5)
      );
      scene.physics.add.existing(wallRect, true);
      solidGroup.add(wallRect);
      const body = wallRect.body as Phaser.Physics.Arcade.StaticBody;

      const detailGfx = this.track(
        scene.add.graphics().setDepth(useAwakeningRootArt ? 5.22 : 6)
      );
      if (sw.kind === "gate") {
        detailGfx.lineStyle(
          3,
          isArtisticRoom ? 0x5c4632 : 0x67e8f9,
          isArtisticRoom ? 0.85 : 0.48
        );
        for (let bx = sw.x - sw.width * 0.28; bx <= sw.x + sw.width * 0.28; bx += 12) {
          detailGfx.lineBetween(bx, sw.y + 8, bx, sw.y + sw.height - 8);
        }
        if (isArtisticRoom) {
          detailGfx.fillStyle(0xd97706, 0.75);
          detailGfx.fillCircle(sw.x, centerY, 5);
        }
      } else {
        detailGfx.lineStyle(
          2,
          usePassagePillarArt ? 0x38bdf8 : isArtisticRoom ? 0x926841 : stroke,
          usePassagePillarArt ? 0.48 : isArtisticRoom ? 0.62 : 0.72
        );
        detailGfx.lineBetween(
          sw.x - sw.width * 0.22,
          sw.y + 18,
          sw.x + sw.width * 0.18,
          centerY - 10
        );
        detailGfx.lineBetween(
          sw.x + sw.width * 0.18,
          centerY - 10,
          sw.x - sw.width * 0.16,
          sw.y + sw.height - 20
        );
        detailGfx.lineBetween(
          sw.x - sw.width * 0.08,
          centerY + 8,
          sw.x + sw.width * 0.22,
          sw.y + sw.height * 0.72
        );
      }

      const isEchoBridge = sw.kind === "echo_bridge";
      if (isEchoBridge) {
        body.enable = false;
        const bridgeAccent = isPassageRoom ? 0x5eead4 : 0xf0abfc;
        const bridgeInner = isPassageRoom ? 0x38bdf8 : 0xe879f9;
        wallRect.setFillStyle(isPassageRoom ? 0x0f2d38 : 0xc084fc, 0.16);
        wallRect.setStrokeStyle(1.5, bridgeAccent, 0.52);
        detailGfx.clear();
        detailGfx.lineStyle(2, bridgeInner, 0.45);
        detailGfx.strokeRect(sw.x - sw.width * 0.48, sw.y + 4, sw.width * 0.96, sw.height - 8);
        if (isPassageRoom) {
          detailGfx.lineStyle(2, 0x475569, 0.55);
          detailGfx.lineBetween(sw.x - sw.width * 0.42, 565, sw.x - sw.width * 0.42, sw.y);
          detailGfx.lineBetween(sw.x + sw.width * 0.42, 565, sw.x + sw.width * 0.42, sw.y);
        }
      }

      const artStoneOverlay =
        !isEchoBridge && useAwakeningRootArt && hasPlatformAtlas
          ? this.track(
              scene.add
                .image(sw.x, centerY + 4, SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_pillar_wall")
                .setOrigin(0.5, 0.5)
                .setDisplaySize(sw.width + 14, sw.height + 34)
                .setTint(0x849184)
                .setAlpha(0.95)
                .setDepth(5.1)
            )
          : null;

      const artOverlay =
        isEchoBridge
          ? null
          : (isPassageRoom || isShelterRoom || (isHollowBloomRoom && sw.kind === "gate")) && hasPlatformAtlas
          ? this.track(
              scene.add
                .image(sw.x, centerY, SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_pillar_wall")
                .setOrigin(0.5, 0.5)
                .setDisplaySize(sw.width + 16, sw.height + 10)
                .setTint(
                  isHollowBloomRoom
                    ? 0x8b5cf6
                    : isShelterRoom
                      ? 0x9bb5ab
                      : sw.kind === "gate"
                        ? 0x62808c
                        : 0x7ea5b0
                )
                .setAlpha(0.96)
                .setDepth(5.5)
            )
          : useAwakeningRootArt
          ? this.track(
              scene.add
                .image(sw.x, centerY + 6, SHELTER_ASSET_KEYS.CLIMB_ROOTS, "climb_stone_roots")
                .setOrigin(0.5, 0.5)
                .setDisplaySize(sw.width + 46, sw.height + 42)
                .setTint(0x90a28c)
                .setAlpha(0.96)
                .setDepth(5.18)
            )
          : (isAwakeningRoom || isShelterRoom || isHollowBloomRoom) && hasClimbAtlas
          ? this.track(
              scene.add
                .image(sw.x, centerY, SHELTER_ASSET_KEYS.CLIMB_ROOTS, sw.kind === "gate" ? "climb_trunk_thick" : "climb_vine_twisted")
                .setOrigin(0.5, 0.5)
                .setDisplaySize(sw.width + 12, sw.height + 10)
                .setTint(isHollowBloomRoom ? 0xb85ca8 : sw.kind === "gate" ? 0xc29b61 : 0x94836c)
                .setAlpha(0.95)
                .setDepth(5.5)
            )
          : null;

      this.shortcutWalls.push({
        id: sw.id,
        x: sw.x,
        flagId: sw.flagId,
        kind: sw.kind,
        wallRect,
        detailGfx,
        artStoneOverlay,
        artOverlay,
        body,
        isOpen: false,
      });
    }

    // Checkpoints
    for (const cp of blueprint.checkpoints) {
      const isEchoNest = blueprint.roomId === "room_01" || isShelterRoom;
      if (!isShelterRoom && !isAwakeningRoom) {
        this.track(
          scene.add
            .rectangle(
              cp.x,
              cp.y - (isArtisticRoom ? 15 : 20),
              isArtisticRoom ? 12 : 14,
              isArtisticRoom ? 30 : 40,
              isEchoNest ? 0x153438 : isArtisticRoom ? 0x261d15 : 0x182b34
            )
            .setStrokeStyle(
              1.2,
              isEchoNest ? 0x5eead4 : isArtisticRoom ? 0x5c4734 : 0x3b6875,
              isArtisticRoom ? 0.78 : 0.9
            )
            .setDepth(4)
        );
      }
      const hideBeacon = isShelterRoom || isAwakeningRoom;
      const beacon = this.track(
        scene.add
          .circle(
            cp.x,
            cp.y - (hideBeacon ? 48 : isArtisticRoom ? 34 : 44),
            hideBeacon ? 11 : isEchoNest ? 6.5 : isArtisticRoom ? 5.5 : 7,
            isEchoNest ? 0x164e63 : isArtisticRoom ? 0x78350f : 0x1e3a46,
            hideBeacon ? 0 : 0.9
          )
          .setStrokeStyle(
            hideBeacon ? 0 : 1.5,
            isEchoNest ? 0x99f6e4 : isArtisticRoom ? 0xf59e0b : 0x5eead4,
            hideBeacon ? 0 : isArtisticRoom ? 0.7 : 0.5
          )
          .setDepth(5)
      );
      this.checkpoints.push({ id: cp.id, beacon });
    }

    // Sanctuary Echo Claw Training Targets (supports one or two character-themed targets)
    const targetDefs =
      blueprint.trainingTargets ??
      (blueprint.trainingTarget ? [blueprint.trainingTarget] : []);
    for (const tt of targetDefs) {
      const isFrostTarget = tt.characterId === "character_b";
      const accentFill = isFrostTarget ? 0x22d3ee : 0xf59e0b;
      const strokeTrim = isFrostTarget ? 0xcffafe : 0xfef3c7;

      const rig = this.track(scene.add.container(tt.x, tt.y).setDepth(6));
      const gfx = scene.add.graphics();
      // Carved stone base + wooden post & crossbeam
      gfx.fillStyle(0x21292c, 1);
      gfx.fillRoundedRect(-18, -8, 36, 8, 3);
      gfx.fillStyle(0x2a1c14, 1);
      gfx.fillRoundedRect(-6, -68, 12, 64, 4);
      gfx.fillStyle(0x3a261a, 1);
      gfx.fillRoundedRect(-22, -52, 44, 10, 4);
      // Woven bark husk bolster with character trim
      gfx.fillStyle(isFrostTarget ? 0x2f3b40 : 0x4b3523, 1);
      gfx.fillRoundedRect(-17, -64, 34, 40, 8);
      gfx.lineStyle(1.8, isFrostTarget ? 0x38bdf8 : 0x926841, 0.85);
      gfx.strokeRoundedRect(-17, -64, 34, 40, 8);
      // Rope binding bands
      gfx.lineStyle(2, 0x785a3c, 0.9);
      gfx.lineBetween(-16, -50, 16, -50);
      gfx.lineBetween(-16, -34, 16, -34);

      const rune = scene.add
        .circle(0, -44, 8.5, accentFill, 0.78)
        .setStrokeStyle(1.6, strokeTrim, 0.9);
      rig.add([gfx, rune]);
      this.trainingRigs.set(tt.id, { rig, rune, defaultFill: accentFill });
    }

    // Optional Echo Resonance Synchronized Co-op Structure (Hand-painted Amber & Cyan Crystals on Carved Stone Pedestals)
    if (blueprint.echoResonancePuzzle) {
      const rp = blueprint.echoResonancePuzzle;
      const conduitGfx = this.track(scene.add.graphics().setDepth(4.2));
      const hasDecorCrystal =
        scene.textures.exists(SHELTER_ASSET_KEYS.DECORATIONS) &&
        scene.textures.get(SHELTER_ASSET_KEYS.DECORATIONS).has("dec_amber_crystal");

      // Carved stone pedestals (asset-driven stone plinths + subtle character aura trim)
      const baseGfx = this.track(scene.add.graphics().setDepth(4.8));
      for (const ped of [
        { x: rp.amberCrystal.x, y: rp.amberCrystal.y, stroke: 0xfbbf24, fill: 0x3c2714 },
        { x: rp.cyanCrystal.x, y: rp.cyanCrystal.y, stroke: 0x67e8f9, fill: 0x15343f },
      ]) {
        if (hasPlatformAtlas) {
          this.track(
            scene.add
              .image(ped.x, ped.y + 4, SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_stone_steps")
              .setOrigin(0.5, 1)
              .setDisplaySize(64, 34)
              .setDepth(4.7)
          );
        } else {
          baseGfx.fillStyle(0x1b272c, 1);
          baseGfx.fillRoundedRect(ped.x - 28, ped.y - 24, 56, 24, 5);
        }
        baseGfx.fillStyle(ped.fill, 0.92);
        baseGfx.fillRoundedRect(ped.x - 22, ped.y - 32, 44, 9, 4);
        baseGfx.lineStyle(1.8, ped.stroke, 0.88);
        baseGfx.strokeRoundedRect(ped.x - 22, ped.y - 32, 44, 9, 4);
      }

      // Central Sanctuary Resonance Crest & Ring Frame
      baseGfx.lineStyle(2.5, 0x475569, 0.78);
      baseGfx.strokeCircle(rp.centerX, rp.centerY, 30);
      baseGfx.lineStyle(1.6, 0xe2e8f0, 0.62);
      baseGfx.lineBetween(rp.centerX, rp.centerY - 18, rp.centerX, rp.centerY + 18);
      baseGfx.lineBetween(rp.centerX - 11, rp.centerY - 4, rp.centerX, rp.centerY - 14);
      baseGfx.lineBetween(rp.centerX + 11, rp.centerY - 4, rp.centerX, rp.centerY - 14);

      const amberHalo = this.track(
        scene.add
          .circle(rp.amberCrystal.x, rp.amberCrystal.y - 54, 36, 0xfbbf24, 0.18)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(5)
      );
      const amberCrystal = hasDecorCrystal
        ? this.track(
            scene.add
              .image(rp.amberCrystal.x, rp.amberCrystal.y - 26, SHELTER_ASSET_KEYS.DECORATIONS, "dec_amber_crystal")
              .setOrigin(0.5, 1)
              .setDisplaySize(54, 58)
              .setTint(0xffdfa3)
              .setDepth(5.6)
          )
        : this.track(
            scene.add
              .polygon(
                rp.amberCrystal.x,
                rp.amberCrystal.y - 54,
                [0, -24, 16, 0, 0, 22, -16, 0],
                0x78350f,
                0.95
              )
              .setStrokeStyle(2.2, 0xfbbf24, 0.95)
              .setDepth(5.6)
          );

      const cyanHalo = this.track(
        scene.add
          .circle(rp.cyanCrystal.x, rp.cyanCrystal.y - 54, 36, 0x67e8f9, 0.18)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(5)
      );
      const cyanCrystal = hasDecorCrystal
        ? this.track(
            scene.add
              .image(rp.cyanCrystal.x, rp.cyanCrystal.y - 26, SHELTER_ASSET_KEYS.DECORATIONS, "dec_amber_crystal")
              .setOrigin(0.5, 1)
              .setDisplaySize(54, 58)
              .setFlipX(true)
              .setTint(0x67e8f9)
              .setDepth(5.6)
          )
        : this.track(
            scene.add
              .polygon(
                rp.cyanCrystal.x,
                rp.cyanCrystal.y - 54,
                [0, -24, 16, 0, 0, 22, -16, 0],
                0x164e63,
                0.95
              )
              .setStrokeStyle(2.2, 0x67e8f9, 0.95)
              .setDepth(5.6)
          );

      const centerHalo = this.track(
        scene.add
          .circle(rp.centerX, rp.centerY, 36, 0xfef3c7, 0.08)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(4.5)
      );

      this.resonanceView = {
        amberHalo,
        amberCrystal,
        cyanHalo,
        cyanCrystal,
        centerHalo,
        conduitGfx,
        amberX: rp.amberCrystal.x,
        amberY: rp.amberCrystal.y - 54,
        cyanX: rp.cyanCrystal.x,
        cyanY: rp.cyanCrystal.y - 54,
        centerX: rp.centerX,
        centerY: rp.centerY,
        gateX: blueprint.shortcutWalls?.find((sw) => sw.kind === "gate")?.x ?? 2766,
        lastFeedbackSeq: 0,
        lastSolved: false,
      };
    }

    // Environmental Hazards (with high-readability top warning edge; spikes on artistic Passage/Hollow Bloom rooms drawn by ArtLayer/TrapsView)
    for (const h of blueprint.hazards) {
      if ((isPassageRoom || isHollowBloomRoom) && (h.kind === "spikes" || h.kind === "thorns")) {
        continue;
      }
      const fillColor = h.kind === "acid_pool" ? 0x0f766e : 0x7f1d1d;
      const strokeColor = h.kind === "acid_pool" ? 0x5eead4 : 0xf87171;
      this.track(
        scene.add
          .rectangle(h.x + h.width / 2, h.y + h.height / 2, h.width, h.height, fillColor, 0.72)
          .setStrokeStyle(1.5, strokeColor, 0.95)
          .setDepth(7)
      );
      const hazardGlow = this.track(scene.add.graphics().setDepth(7));
      if (h.kind === "acid_pool") {
        hazardGlow.lineStyle(2, 0x99f6e4, 0.85);
        hazardGlow.beginPath();
        hazardGlow.moveTo(h.x + 2, h.y + 1);
        hazardGlow.lineTo(h.x + h.width - 2, h.y + 1);
        hazardGlow.strokePath();
        hazardGlow.fillStyle(0xa7f3d0, 0.72);
        for (let bx = h.x + 14; bx < h.x + h.width - 10; bx += 26) {
          hazardGlow.fillCircle(bx, h.y + 6, 2.5);
        }
      } else {
        hazardGlow.fillStyle(0xfca5a5, 0.85);
        for (let tx = h.x + 8; tx < h.x + h.width - 6; tx += 16) {
          hazardGlow.fillTriangle(tx - 5, h.y + 6, tx + 5, h.y + 6, tx, h.y - 4);
        }
      }
    }

    // Secret Path Veils
    for (const sec of blueprint.secretPaths) {
      const veil = this.track(
        scene.add
          .rectangle(
            sec.x + sec.width / 2,
            sec.y + sec.height / 2,
            sec.width,
            sec.height,
            isHollowBloomRoom ? 0x110920 : isArtisticRoom ? 0x0b1613 : 0x0b1920,
            isHollowBloomRoom ? 0.04 : isArtisticRoom ? 0.32 : 0.78
          )
          .setStrokeStyle(
            isArtisticRoom ? 0 : 1,
            0x2a4e5a,
            isArtisticRoom ? 0 : 0.35
          )
          .setDepth(13)
      );
      this.secrets.push({ id: sec.id, veil, revealed: false });
    }

    // Echo Shard Collectibles (reusable across any room)
    for (const shard of blueprint.echoShards ?? []) {
      const variant = pickWorldShardVariant(blueprint.roomId, shard);
      const isGrounded = Boolean(shard.grounded) || GROUNDED_VARIANT_SET.has(variant);
      const container = this.track(scene.add.container(shard.x, shard.y).setDepth(6.6));
      const hasShardAtlas =
        scene.textures.exists(ECHO_SHARD_ATLAS_KEY) &&
        scene.textures.get(ECHO_SHARD_ATLAS_KEY).has(variant);

      const isLargePile =
        variant === "cave_stash" || variant === "coin_pile_large" || variant === "mound_pile";
      const isCluster =
        variant === "rock_pair" ||
        variant === "roots_cluster" ||
        variant === "urn_spill" ||
        variant === "coin_stack";
      const haloScale = isLargePile ? 1.45 : isCluster ? 1.2 : 1.0;

      const haloY = isGrounded ? -24 : 0;
      const outerHalo = scene.add
        .circle(0, haloY, (isGrounded ? 30 : 25) * haloScale, 0x2dd4bf, isLargePile ? 0.28 : 0.22)
        .setBlendMode(Phaser.BlendModes.ADD);
      const innerHalo = scene.add
        .circle(0, haloY, (isGrounded ? 16 : 14) * haloScale, 0x99f6e4, isLargePile ? 0.36 : 0.3)
        .setBlendMode(Phaser.BlendModes.ADD);

      const children: Phaser.GameObjects.GameObject[] = [];
      if (isGrounded) {
        const shadow = scene.add.ellipse(0, -1, 46 * haloScale, 11, 0x040b0e, 0.52);
        children.push(shadow);
      }
      children.push(outerHalo, innerHalo);

      let coinImg: Phaser.GameObjects.Image | null = null;
      if (hasShardAtlas) {
        const targetW = isLargePile ? 66 : isCluster ? 56 : isGrounded ? 48 : 42;
        const img = scene.add.image(0, isGrounded ? 2 : 0, ECHO_SHARD_ATLAS_KEY, variant);
        const aspect = img.width > 0 ? img.height / img.width : 1;
        img.setDisplaySize(targetW, Math.round(targetW * aspect));
        if (isGrounded) {
          img.setOrigin(0.5, 1);
        } else {
          img.setOrigin(0.5, 0.5);
        }
        coinImg = img;
        children.push(img);
      } else {
        const fallback = scene.add
          .polygon(0, haloY, [0, -14, 10, -2, 6, 12, -6, 12, -10, -2], 0x2dd4bf, 0.96)
          .setStrokeStyle(1.8, 0xccfbf1, 0.95);
        children.push(fallback);
      }

      // Tiny floating cyan sparkles around Echo Shard
      for (let s = 0; s < (isLargePile ? 3 : 2); s += 1) {
        const sx = (s - 0.5) * 20 * haloScale;
        const sy = haloY - 12 - s * 8;
        const mote = scene.add
          .circle(sx, sy, 2.0, 0xa5f3fc, 0.8)
          .setBlendMode(Phaser.BlendModes.ADD);
        children.push(mote);
        scene.tweens.add({
          targets: mote,
          y: sy - 8,
          alpha: 0.15,
          duration: 1100 + s * 280,
          yoyo: true,
          repeat: -1,
          ease: "Sine.easeInOut",
        });
      }

      container.add(children);
      let bobTween: Phaser.Tweens.Tween | undefined;
      if (!isGrounded) {
        bobTween = scene.tweens.add({
          targets: container,
          y: shard.y - 6,
          duration: 1450,
          yoyo: true,
          repeat: -1,
          ease: "Sine.easeInOut",
        });
        if (coinImg) {
          scene.tweens.add({
            targets: coinImg,
            angle: { from: -4, to: 4 },
            duration: 1650,
            yoyo: true,
            repeat: -1,
            ease: "Sine.easeInOut",
          });
        }
      }
      scene.tweens.add({
        targets: outerHalo,
        alpha: isLargePile ? 0.42 : 0.34,
        scale: 1.15,
        duration: 1500,
        yoyo: true,
        repeat: -1,
        ease: "Sine.easeInOut",
      });
      const value = shard.value ?? getEchoShardValueByVariant(variant);
      this.shards.push({
        id: shard.id,
        x: shard.x,
        y: isGrounded ? shard.y - 24 : shard.y,
        value,
        container,
        bobTween,
        collected: false,
      });
    }

    // Multi-directional Room Transitions (East, West, Shaft Up, Drop Down, Secret)
    for (const t of blueprint.transitions) {
      const dir = t.direction;
      const isInteractDoor = t.triggerMode === "interact";
      const isBack = dir === "west" || t.id === "back_portal";
      const isVertical =
        !isInteractDoor &&
        (dir === "shaft_up" || dir === "drop_down" || dir === "north" || dir === "south");
      const isSecret = dir === "secret" || t.id.includes("secret");
      const borderColor = isInteractDoor
        ? 0xfbbf24
        : isSecret
          ? 0x38bdf8
          : isVertical
            ? isArtisticRoom ? 0x5eead4 : 0x67e8f9
            : isBack
              ? 0x64748b
              : isArtisticRoom ? 0xd97706 : 0x2dd4bf;

      const arch = this.track(
        scene.add
          .rectangle(
            t.x,
            t.y + t.height / 2,
            t.width,
            t.height,
            isInteractDoor ? 0x291a0d : 0x0b262e,
            isArtisticRoom ? 0 : isInteractDoor ? 0.56 : 0.42
          )
          .setStrokeStyle(isArtisticRoom ? 0 : 2, borderColor, isArtisticRoom ? 0 : 0.58)
          .setDepth(4)
      );

      // Subtle directional chevron indicator (suppressed for doorway-interact transitions)
      if (isVertical) {
        const dirGfx = this.track(scene.add.graphics().setDepth(5));
        dirGfx.lineStyle(2, borderColor, isArtisticRoom ? 0.42 : 0.78);
        const cy = t.y + t.height * 0.5;
        const pointUp = dir === "shaft_up" || dir === "north";
        const dy = pointUp ? -10 : 10;
        dirGfx.beginPath();
        dirGfx.moveTo(t.x - 14, cy - dy * 0.5);
        dirGfx.lineTo(t.x, cy + dy);
        dirGfx.lineTo(t.x + 14, cy - dy * 0.5);
        dirGfx.strokePath();
      } else if (dir === "east" || dir === "west") {
        const dirGfx = this.track(scene.add.graphics().setDepth(5));
        dirGfx.lineStyle(2, borderColor, isArtisticRoom ? 0.38 : 0.58);
        const cy = t.y + t.height * 0.5;
        const dx = dir === "east" ? 8 : -8;
        dirGfx.beginPath();
        dirGfx.moveTo(t.x - dx * 0.6, cy - 11);
        dirGfx.lineTo(t.x + dx, cy);
        dirGfx.lineTo(t.x - dx * 0.6, cy + 11);
        dirGfx.strokePath();
      }

      const lanternLeft = this.track(
        scene.add
          .circle(
            t.x - t.width / 2 - 8,
            t.y + 22,
            isArtisticRoom ? 4 : 5.5,
            isArtisticRoom ? 0x452b16 : 0x1e3a46,
            isArtisticRoom && isVertical ? 0 : 0.8
          )
          .setStrokeStyle(
            isArtisticRoom && isVertical ? 0 : 1.5,
            borderColor,
            isArtisticRoom ? 0.35 : 0.55
          )
          .setDepth(5)
      );
      const lanternRight = this.track(
        scene.add
          .circle(
            t.x + t.width / 2 + 8,
            t.y + 22,
            isArtisticRoom ? 4 : 5.5,
            isArtisticRoom ? 0x452b16 : 0x1e3a46,
            isArtisticRoom && isVertical ? 0 : 0.8
          )
          .setStrokeStyle(
            isArtisticRoom && isVertical ? 0 : 1.5,
            borderColor,
            isArtisticRoom ? 0.35 : 0.55
          )
          .setDepth(5)
      );

      this.transitions.push({
        id: t.id,
        x: t.x,
        requiresDoor: t.requiresDoor,
        requiredFlag: t.requiredFlag,
        triggerMode: t.triggerMode,
        direction: t.direction,
        arch,
        lanternLeft,
        lanternRight,
      });
    }
  }

  applySnapshot(snapshot: WorldSnapshot, listenerX?: number): void {
    const defaultRefX =
      this.blueprint.door?.x ??
      this.blueprint.levers?.[0]?.x ??
      this.blueprint.worldWidth * 0.5;
    const refX = listenerX ?? defaultRefX;

    // Optional plates + sealed door
    const pA = this.blueprint.plates[0] ?? null;
    const pB = this.blueprint.plates[1] ?? null;
    const activeA =
      snapshot.plates.plateA ||
      snapshot.doorOpen ||
      (this.blueprint.roomId === "room_03" && hasWorldFlag(snapshot, "shortcut_passage_east"));
    const activeB =
      snapshot.plates.plateB ||
      snapshot.doorOpen ||
      (this.blueprint.roomId === "room_03" && hasWorldFlag(snapshot, "shortcut_passage_east"));

    const isShelterRoom = Boolean(this.blueprint.isShelter);
    const isAwakeningRoom = Boolean(
      !isShelterRoom &&
        (this.blueprint.theme.useAwakeningArt || this.blueprint.theme.artStyle === "awakening")
    );
    const isArtisticRoom = Boolean(
      isShelterRoom ||
        isAwakeningRoom ||
        this.blueprint.theme.artStyle === "shop" ||
        this.blueprint.theme.artStyle === "passage" ||
        this.blueprint.theme.artStyle === "hollow_bloom"
    );

    const hasAwakeningTempleAtlas =
      isAwakeningRoom &&
      this.scene.textures.exists(AWAKENING_ASSET_KEYS.TEMPLE_PACK) &&
      this.scene.textures.get(AWAKENING_ASSET_KEYS.TEMPLE_PACK).has("awk_sun_pedestal");

    if (pA && this.plateABox && this.plateAGlow) {
      if (activeA !== this.prevPlateA) {
        this.prevPlateA = activeA;
        GameSoundEffects.playPlateToggle(activeA, pA.x, refX);
      }
      this.plateABox.setFillStyle(
        activeA
          ? isArtisticRoom ? 0xd97706 : 0x5eead4
          : isArtisticRoom ? 0x27231d : 0x162a33,
        hasAwakeningTempleAtlas ? (activeA ? 0.65 : 0.08) : 1
      );
      this.plateABox.y = pA.y + pA.height / 2 + (activeA ? 2 : 0);
      this.plateAGlow.setAlpha(activeA ? (isArtisticRoom ? 0.42 : 0.45) : isArtisticRoom ? 0.1 : 0.14);
      if (this.plateARune) {
        this.plateARune.setFillStyle(
          activeA ? 0xfef08a : 0xfbbf24,
          hasAwakeningTempleAtlas ? (activeA ? 0.78 : 0.18) : 1
        );
        this.plateARune.y =
          (hasAwakeningTempleAtlas ? pA.y + pA.height - 20 : pA.y + pA.height * 0.45) + (activeA ? 2 : 0);
      }
      if (this.conduitA && (this.blueprint.door || this.blueprint.roomId === "room_03")) {
        const targetX = this.blueprint.door ? this.blueprint.door.x - 10 : 4540;
        const targetY = this.blueprint.door ? this.blueprint.door.y + 88 : 760;
        this.drawConduit(
          this.conduitA,
          pA.x,
          pA.y + pA.height,
          targetX,
          targetY,
          activeA,
          isAwakeningRoom ? 0xfbbf24 : 0x5eead4,
          isAwakeningRoom ? 778 : this.blueprint.roomId === "room_03" ? 838 : undefined
        );
      }
    }

    if (pB && this.plateBBox && this.plateBGlow) {
      if (activeB !== this.prevPlateB) {
        this.prevPlateB = activeB;
        GameSoundEffects.playPlateToggle(activeB, pB.x, refX);
      }
      this.plateBBox.setFillStyle(
        activeB
          ? isAwakeningRoom ? 0x0d9488 : isArtisticRoom ? 0xd97706 : 0x5eead4
          : isAwakeningRoom ? 0x182b29 : isArtisticRoom ? 0x27231d : 0x162a33,
        hasAwakeningTempleAtlas ? (activeB ? 0.65 : 0.08) : 1
      );
      this.plateBBox.y = pB.y + pB.height / 2 + (activeB ? 2 : 0);
      this.plateBGlow.setAlpha(activeB ? (isArtisticRoom ? 0.42 : 0.45) : isArtisticRoom ? 0.1 : 0.14);
      if (this.plateBRune) {
        this.plateBRune.setFillStyle(
          activeB ? 0x99f6e4 : 0x38bdf8,
          hasAwakeningTempleAtlas ? (activeB ? 0.78 : 0.18) : 1
        );
        this.plateBRune.y =
          (hasAwakeningTempleAtlas ? pB.y + pB.height - 20 : pB.y + pB.height * 0.45) + (activeB ? 2 : 0);
      }
      if (this.conduitB && (this.blueprint.door || this.blueprint.roomId === "room_03")) {
        const targetX = this.blueprint.door ? this.blueprint.door.x - 10 : 4540;
        const targetY = this.blueprint.door ? this.blueprint.door.y + 132 : 760;
        this.drawConduit(
          this.conduitB,
          pB.x,
          pB.y + pB.height,
          targetX,
          targetY,
          activeB,
          isAwakeningRoom ? 0x38bdf8 : 0x5eead4,
          isAwakeningRoom ? 790 : this.blueprint.roomId === "room_03" ? 838 : undefined
        );
      }
    }

    if (this.doorSealLeft && this.doorSealRight) {
      this.doorSealLeft.setFillStyle(
        activeA
          ? isArtisticRoom ? 0xfbbf24 : 0x67e8f9
          : isArtisticRoom ? 0x473827 : 0x1e3a46,
        1
      );
      this.doorSealRight.setFillStyle(
        activeB
          ? isAwakeningRoom ? 0x5eead4 : isArtisticRoom ? 0xfde68a : 0x5eead4
          : isAwakeningRoom ? 0x16383b : isArtisticRoom ? 0x473827 : 0x1e3a46,
        1
      );
    }

    if (this.crystalShape && this.crystalHalo) {
      const hasAltarSprite =
        isAwakeningRoom &&
        this.scene.textures.exists(AWAKENING_ASSET_KEYS.NATURE_RUINS) &&
        this.scene.textures.get(AWAKENING_ASSET_KEYS.NATURE_RUINS).has("awk_crystal_altar");
      if (isShelterRoom || hasAltarSprite) {
        this.crystalShape.setVisible(false);
        this.crystalHalo.setAlpha(snapshot.crystalActive ? 0.22 : 0.06);
      } else if (snapshot.crystalActive) {
        this.crystalShape.setFillStyle(0x164e63, 0.95);
        this.crystalShape.setStrokeStyle(2, 0x67e8f9, 0.95);
        this.crystalHalo.setAlpha(0.2);
      } else {
        this.crystalShape.setFillStyle(0x0f172a, 0.7);
        this.crystalShape.setStrokeStyle(1.5, 0x475569, 0.7);
        this.crystalHalo.setAlpha(0.04);
      }
    }

    if (this.blueprint.door && this.doorRect && this.doorBody && snapshot.doorOpen && !this.isDoorOpen) {
      this.isDoorOpen = true;
      this.doorBody.enable = false;
      this.doorRect.setStrokeStyle(2.5, 0x67e8f9, 1);
      GameSoundEffects.playDoorOpen(this.blueprint.door.x, refX);
      const targets: Phaser.GameObjects.GameObject[] = [this.doorRect];
      if (this.doorArtOverlay) targets.push(this.doorArtOverlay);
      if (this.doorSealLeft) targets.push(this.doorSealLeft);
      if (this.doorSealRight) targets.push(this.doorSealRight);
      this.scene.tweens.add({
        targets,
        y: `-=${Math.abs(this.doorRect.y - this.doorOpenY)}`,
        alpha: 0.3,
        duration: 520,
        ease: "Cubic.easeOut",
      });
    }

    // Mechanical levers synced with persistent world state
    for (const lv of this.levers) {
      const isActivated = hasWorldFlag(snapshot, lv.flagId);
      if (isActivated && !lv.activated) {
        lv.activated = true;
        lv.orb.setFillStyle(isArtisticRoom ? 0xfde68a : 0x5eead4, 1);
        GameSoundEffects.playPlateToggle(true, lv.x, refX);
        this.scene.tweens.add({
          targets: lv.handle,
          angle: 28,
          duration: 240,
          ease: "Back.easeOut",
        });
      }
    }

    // Unlockable shortcut walls & gates synced with persistent world state
    for (const sw of this.shortcutWalls) {
      const shouldBeOpen =
        sw.id === "r4_east_gate" && snapshot.bossArenaLocked
          ? false
          : hasWorldFlag(snapshot, sw.flagId);
      if (shouldBeOpen && !sw.isOpen) {
        sw.isOpen = true;
        if (sw.kind === "echo_bridge") {
          const isPassageBridge = this.blueprint.theme.artStyle === "passage";
          sw.body.enable = true;
          GameSoundEffects.playDoorOpen(sw.x, refX);
          sw.wallRect.setFillStyle(isPassageBridge ? 0x1e3a46 : 0x9333ea, 0.92);
          sw.wallRect.setStrokeStyle(2, isPassageBridge ? 0x67e8f9 : 0xf5d0fe, 0.95);
          this.scene.tweens.add({
            targets: [sw.wallRect, sw.detailGfx],
            alpha: 0.96,
            duration: 420,
            ease: "Cubic.easeOut",
          });
          continue;
        }
        sw.body.enable = false;
        GameSoundEffects.playDoorOpen(sw.x, refX);
        const swTargets: Phaser.GameObjects.GameObject[] = [sw.wallRect, sw.detailGfx];
        if (sw.artStoneOverlay) swTargets.push(sw.artStoneOverlay);
        if (sw.artOverlay) swTargets.push(sw.artOverlay);
        if (sw.kind === "gate") {
          this.scene.tweens.add({
            targets: swTargets,
            y: "-=150",
            alpha: 0.18,
            duration: 460,
            ease: "Cubic.easeOut",
          });
        } else {
          this.scene.tweens.add({
            targets: swTargets,
            alpha: 0.12,
            scaleY: 0.25,
            duration: 380,
            ease: "Quad.easeOut",
          });
        }
      } else if (!shouldBeOpen && sw.isOpen && sw.kind === "echo_bridge") {
        sw.isOpen = false;
        sw.body.enable = false;
        sw.wallRect.setFillStyle(0xc084fc, 0.16);
        sw.wallRect.setStrokeStyle(1.5, 0xf0abfc, 0.52);
      } else if (!shouldBeOpen && sw.isOpen && sw.kind === "gate") {
        sw.isOpen = false;
        sw.body.enable = true;
        GameSoundEffects.playDoorOpen(sw.x, refX);
        const swTargets: Phaser.GameObjects.GameObject[] = [sw.wallRect, sw.detailGfx];
        if (sw.artStoneOverlay) swTargets.push(sw.artStoneOverlay);
        if (sw.artOverlay) swTargets.push(sw.artOverlay);
        sw.wallRect.setStrokeStyle(2.5, 0xf87171, 0.95);
        this.scene.tweens.add({
          targets: swTargets,
          y: "+=150",
          alpha: 1,
          duration: 420,
          ease: "Cubic.easeIn",
        });
      }
    }

    // Stage 04 Boss Arena Exit Seal (x=6040, y=780)
    if (this.blueprint.roomId === "room_04") {
      if (!this.bossExitLockVisual) {
        const rect = this.track(
          this.scene.add
            .rectangle(6040, 780 + 70 - 150, 42, 140, 0x161b24, 0.92)
            .setStrokeStyle(2.5, 0xf87171, 0.9)
            .setAlpha(0)
            .setDepth(8.6)
        );
        const runes = this.track(this.scene.add.graphics().setDepth(8.65).setAlpha(0));
        runes.lineStyle(2, 0xef4444, 0.85);
        runes.strokeRect(6040 - 14, 780 + 18 - 150, 28, 104);
        runes.lineBetween(6040, 780 + 28 - 150, 6040, 780 + 112 - 150);
        this.bossExitLockVisual = { rect, runes, locked: false };
      }
      const wantLocked = Boolean(snapshot.bossArenaLocked);
      if (wantLocked !== this.bossExitLockVisual.locked) {
        this.bossExitLockVisual.locked = wantLocked;
        this.scene.tweens.add({
          targets: [this.bossExitLockVisual.rect, this.bossExitLockVisual.runes],
          y: wantLocked ? "+=150" : "-=150",
          alpha: wantLocked ? 1 : 0,
          duration: 420,
          ease: wantLocked ? "Cubic.easeIn" : "Cubic.easeOut",
        });
      }
    }

    for (const cp of this.checkpoints) {
      if (isShelterRoom || isAwakeningRoom) {
        cp.beacon.setAlpha(0);
        continue;
      }
      const lit = snapshot.activeCheckpointId === cp.id;
      const isEchoNest = this.blueprint.roomId === "room_01";
      cp.beacon.setFillStyle(
        lit
          ? isEchoNest ? 0x99f6e4 : isArtisticRoom ? 0xfde68a : 0x5eead4
          : isEchoNest ? 0x164e63 : isArtisticRoom ? 0x78350f : 0x1e3a46,
        1
      );
    }

    const targetsList =
      snapshot.trainingTargets ??
      (snapshot.trainingTarget ? [snapshot.trainingTarget] : []);
    for (const tt of targetsList) {
      const prevTs = this.lastTrainingHitsById.get(tt.id) ?? 0;
      if (tt.lastHitTime > prevTs) {
        this.lastTrainingHitsById.set(tt.id, tt.lastHitTime);
        const accent =
          "characterId" in tt && tt.characterId === "character_b" ? 0x67e8f9 : 0xfbbf24;
        this.triggerTrainingHit(accent, tt.id);
      }
    }

    if (this.resonanceView && snapshot.echoResonance) {
      const er = snapshot.echoResonance;
      const rv = this.resonanceView;
      const amberArmed = er.solved || er.amberArmedMs > 0;
      const cyanArmed = er.solved || er.cyanArmedMs > 0;

      if (rv.amberCrystal instanceof Phaser.GameObjects.Polygon) {
        rv.amberCrystal.setFillStyle(amberArmed ? 0xf59e0b : 0x78350f, 0.96);
      } else {
        rv.amberCrystal.setTint(amberArmed ? 0xffffff : 0xd9a76a);
      }
      rv.amberHalo.setAlpha(er.solved ? 0.38 : amberArmed ? 0.42 : 0.14);
      rv.amberHalo.setScale(amberArmed ? 1.28 : 1);

      if (rv.cyanCrystal instanceof Phaser.GameObjects.Polygon) {
        rv.cyanCrystal.setFillStyle(cyanArmed ? 0x06b6d4 : 0x164e63, 0.96);
      } else {
        rv.cyanCrystal.setTint(cyanArmed ? 0xa5f3fc : 0x3b8ea5);
      }
      rv.cyanHalo.setAlpha(er.solved ? 0.38 : cyanArmed ? 0.42 : 0.14);
      rv.cyanHalo.setScale(cyanArmed ? 1.28 : 1);

      rv.centerHalo.setAlpha(er.solved ? 0.44 : amberArmed || cyanArmed ? 0.22 : 0.08);
      rv.centerHalo.setScale(er.solved ? 1.45 : amberArmed || cyanArmed ? 1.18 : 1);

      rv.conduitGfx.clear();
      // Amber arc -> Center Emblem
      rv.conduitGfx.lineStyle(amberArmed ? 4 : 1.8, 0xfbbf24, amberArmed ? 0.9 : 0.32);
      rv.conduitGfx.beginPath();
      rv.conduitGfx.moveTo(rv.amberX, rv.amberY);
      rv.conduitGfx.lineTo(rv.centerX - 30, rv.centerY);
      rv.conduitGfx.strokePath();

      // Cyan arc -> Center Emblem
      rv.conduitGfx.lineStyle(cyanArmed ? 4 : 1.8, 0x67e8f9, cyanArmed ? 0.9 : 0.32);
      rv.conduitGfx.beginPath();
      rv.conduitGfx.moveTo(rv.cyanX, rv.cyanY);
      rv.conduitGfx.lineTo(rv.centerX + 30, rv.centerY);
      rv.conduitGfx.strokePath();

      // Remaining synchronization countdown ring when one crystal is armed
      if (!er.solved && (er.amberArmedMs > 0 || er.cyanArmedMs > 0)) {
        const msLeft = er.amberArmedMs > 0 ? er.amberArmedMs : er.cyanArmedMs;
        const frac = Math.max(0.05, Math.min(1, msLeft / Math.max(1, er.syncWindowMs)));
        const ringColor = er.amberArmedMs > 0 ? 0xfbbf24 : 0x67e8f9;
        rv.conduitGfx.lineStyle(4, ringColor, 0.92);
        rv.conduitGfx.beginPath();
        rv.conduitGfx.arc(
          rv.centerX,
          rv.centerY,
          36,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * frac,
          false
        );
        rv.conduitGfx.strokePath();
      } else if (er.solved) {
        rv.conduitGfx.lineStyle(3.5, 0xfef08a, 0.85);
        rv.conduitGfx.strokeCircle(rv.centerX, rv.centerY, 36);
        rv.conduitGfx.lineStyle(3, 0x67e8f9, 0.72);
        rv.conduitGfx.lineBetween(rv.centerX + 36, rv.centerY, rv.gateX, rv.centerY);
      }

      if (er.feedbackSeq > rv.lastFeedbackSeq) {
        rv.lastFeedbackSeq = er.feedbackSeq;
        if (this.hasAppliedInitialSnapshot && er.lastFeedback) {
          const soundX =
            er.lastFeedback === "amber_armed"
              ? rv.amberX
              : er.lastFeedback === "cyan_armed"
                ? rv.cyanX
                : rv.centerX;
          GameSoundEffects.playEchoResonanceEvent(er.lastFeedback, soundX, refX);
          if (er.lastFeedback === "solved") {
            this.playResonanceSolvedWave(rv.centerX, rv.centerY);
          } else if (er.lastFeedback === "missed") {
            const fadeRing = this.scene.add
              .circle(rv.centerX, rv.centerY, 36, 0x94a3b8, 0.16)
              .setStrokeStyle(2, 0x94a3b8, 0.65)
              .setDepth(10);
            this.scene.tweens.add({
              targets: fadeRing,
              scale: 0.45,
              alpha: 0,
              duration: 340,
              ease: "Quad.easeIn",
              onComplete: () => fadeRing.destroy(),
            });
          }
        }
      }
      rv.lastSolved = er.solved;
    }

    for (const sec of this.secrets) {
      if (!sec.revealed && snapshot.discoveredSecrets.includes(sec.id)) {
        sec.revealed = true;
        GameSoundEffects.playSecretDiscovered(sec.veil.x, refX);
        this.scene.tweens.add({
          targets: sec.veil,
          alpha: 0.12,
          duration: 420,
          ease: "Sine.easeOut",
        });
      }
    }

    const collectedShardIds = snapshot.worldState?.collectedShards ?? [];
    for (const sh of this.shards) {
      if (!sh.collected && collectedShardIds.includes(sh.id)) {
        sh.collected = true;
        sh.bobTween?.stop();
        if (!this.hasAppliedInitialSnapshot) {
          sh.container.setVisible(false);
          sh.container.setAlpha(0);
          continue;
        }
        GameSoundEffects.playEchoShardCollected(sh.x, refX);
        spawnFloatingShardValue(this.scene, sh.x, sh.y - 12, sh.value);

        const burst = this.scene.add
          .circle(sh.x, sh.y, 10, 0x5eead4, 0.45)
          .setStrokeStyle(2.2, 0x2dd4bf, 0.95)
          .setDepth(10);
        this.scene.tweens.add({
          targets: burst,
          scale: 3.1,
          alpha: 0,
          duration: 420,
          ease: "Quad.easeOut",
          onComplete: () => burst.destroy(),
        });

        for (let i = 0; i < 6; i += 1) {
          const ang = (Math.PI * 2 * i) / 6;
          const mote = this.scene.add
            .circle(sh.x, sh.y, 3, i % 2 === 0 ? 0xfef3c7 : 0x5eead4, 0.9)
            .setDepth(10);
          this.scene.tweens.add({
            targets: mote,
            x: sh.x + Math.cos(ang) * 32,
            y: sh.y + Math.sin(ang) * 28 - 10,
            alpha: 0,
            scale: 0.25,
            duration: 420,
            ease: "Cubic.easeOut",
            onComplete: () => mote.destroy(),
          });
        }

        this.scene.tweens.add({
          targets: sh.container,
          scale: 1.35,
          alpha: 0,
          duration: 240,
          ease: "Quad.easeOut",
          onComplete: () => sh.container.setVisible(false),
        });
      }
    }
    this.syncDroppedShards(snapshot.droppedShards ?? [], new Set(collectedShardIds), refX);
    this.hasAppliedInitialSnapshot = true;

    const atGateCount = snapshot.players.filter(
      (p) => p.connected && p.atExitGate
    ).length;

    for (const tr of this.transitions) {
      const unlocked =
        (!tr.requiresDoor || snapshot.doorOpen) &&
        (!tr.requiredFlag || hasWorldFlag(snapshot, tr.requiredFlag));
      const isInteractDoor = tr.triggerMode === "interact";
      const isVertical =
        !isInteractDoor &&
        (tr.direction === "shaft_up" ||
          tr.direction === "drop_down" ||
          tr.direction === "north" ||
          tr.direction === "south");
      const strokeColor = isInteractDoor
        ? 0xfbbf24
        : tr.direction === "secret"
          ? 0x38bdf8
          : isVertical
            ? 0x5eead4
            : isArtisticRoom ? 0xf59e0b : 0x5eead4;

      if (isArtisticRoom && isVertical) {
        tr.lanternLeft.setAlpha(0);
        tr.lanternRight.setAlpha(0);
      } else if (isInteractDoor) {
        tr.lanternLeft.setFillStyle(0xfbbf24, 0.92);
        tr.lanternRight.setFillStyle(0xfbbf24, 0.92);
      } else if (tr.id === "exit_portal") {
        tr.lanternLeft.setFillStyle(
          atGateCount >= 1 ? (isArtisticRoom ? 0xfbbf24 : 0x67e8f9) : isArtisticRoom ? 0x452b16 : 0x1e3a46,
          1
        );
        tr.lanternRight.setFillStyle(
          atGateCount >= 2 ? (isArtisticRoom ? 0xfde68a : 0x5eead4) : isArtisticRoom ? 0x452b16 : 0x1e3a46,
          1
        );
      } else {
        tr.lanternLeft.setFillStyle(unlocked ? strokeColor : isArtisticRoom ? 0x452b16 : 0x1e3a46, 0.85);
        tr.lanternRight.setFillStyle(
          atGateCount >= 1 && unlocked ? strokeColor : isArtisticRoom ? 0x452b16 : 0x1e3a46,
          0.85
        );
      }

      if (!isArtisticRoom) {
        tr.arch.setStrokeStyle(
          unlocked ? 2.5 : 1.5,
          unlocked ? strokeColor : 0x334155,
          unlocked ? 0.88 : 0.45
        );
      }
    }
  }

  syncDroppedShards(
    drops: ReadonlyArray<{ id: string; x: number; y: number; spawnX: number; spawnY: number }>,
    collectedIds: Set<string>,
    listenerX?: number
  ): void {
    const activeIds = new Set(drops.map((d) => d.id));
    for (const [id, view] of this.droppedShardViews.entries()) {
      if (collectedIds.has(id) || !activeIds.has(id)) {
        view.bobTween.stop();
        view.container.destroy();
        view.shadow.destroy();
        this.droppedShardViews.delete(id);
        if (collectedIds.has(id)) {
          GameSoundEffects.playEchoShardCollected(view.x, listenerX ?? view.x);
          spawnFloatingShardValue(this.scene, view.x, view.y - 12, 1);
          const burst = this.scene.add
            .circle(view.x, view.y, 10, 0x5eead4, 0.48)
            .setStrokeStyle(2.2, 0x2dd4bf, 0.95)
            .setDepth(10);
          this.scene.tweens.add({
            targets: burst,
            scale: 2.9,
            alpha: 0,
            duration: 380,
            ease: "Quad.easeOut",
            onComplete: () => burst.destroy(),
          });
        }
      }
    }

    for (const d of drops) {
      if (collectedIds.has(d.id) || this.droppedShardViews.has(d.id)) {
        continue;
      }
      const coinVariant = pickDroppedCoinVariant(d.id);
      const container = this.track(this.scene.add.container(d.spawnX, d.spawnY).setDepth(6.8));
      const shadow = this.track(
        this.scene.add.ellipse(d.x, d.y + 15, 24, 7, 0x040b0e, 0).setDepth(6.7)
      );
      const outerHalo = this.scene.add
        .circle(0, 0, 22, 0x2dd4bf, 0.22)
        .setBlendMode(Phaser.BlendModes.ADD);
      const innerHalo = this.scene.add
        .circle(0, 0, 12, 0x99f6e4, 0.3)
        .setBlendMode(Phaser.BlendModes.ADD);

      let core: Phaser.GameObjects.GameObject;
      if (
        this.scene.textures.exists(ECHO_SHARD_ATLAS_KEY) &&
        this.scene.textures.get(ECHO_SHARD_ATLAS_KEY).has(coinVariant)
      ) {
        const img = this.scene.add.image(0, 0, ECHO_SHARD_ATLAS_KEY, coinVariant);
        const targetW = coinVariant === "coin_tilted" ? 42 : 36;
        const aspect = img.width > 0 ? img.height / img.width : 1;
        img.setDisplaySize(targetW, Math.round(targetW * aspect));
        core = img;
      } else {
        core = this.scene.add
          .polygon(0, 0, [0, -13, 9, -2, 5, 11, -5, 11, -9, -2], 0x2dd4bf, 0.96)
          .setStrokeStyle(1.6, 0xccfbf1, 0.95);
      }
      container.add([outerHalo, innerHalo, core]);

      const fallDist = Math.max(20, d.y - d.spawnY);
      const flightDuration = Math.min(700, Math.max(380, Math.round(300 + Math.sqrt(fallDist) * 16)));
      const peakLift = d.id.endsWith("_2") ? 52 : 42;
      const bobTween = this.scene.tweens.addCounter({
        from: 0,
        to: 1,
        duration: flightDuration,
        onUpdate: (tw) => {
          const p = tw.getValue() ?? 0;
          container.x = Phaser.Math.Linear(d.spawnX, d.x, p);
          const arcY =
            (1 - p) * d.spawnY +
            p * d.y -
            4 * peakLift * p * (1 - p);
          container.y = Math.min(d.y, arcY);
          shadow.setAlpha(Math.max(0, (p - 0.35) * 0.72));
        },
        onComplete: () => {
          container.setPosition(d.x, d.y);
          shadow.setAlpha(0.48);
          // Bounce 1
          this.scene.tweens.add({
            targets: container,
            y: d.y - 14,
            duration: 155,
            yoyo: true,
            ease: "Quad.easeOut",
            onComplete: () => {
              // Bounce 2 (smaller)
              this.scene.tweens.add({
                targets: container,
                y: d.y - 6,
                duration: 105,
                yoyo: true,
                ease: "Quad.easeOut",
                onComplete: () => {
                  // Subtle idle glow + gentle hover until collected
                  this.scene.tweens.add({
                    targets: container,
                    y: d.y - 3,
                    duration: 1350,
                    yoyo: true,
                    repeat: -1,
                    ease: "Sine.easeInOut",
                  });
                },
              });
            },
          });
        },
      });

      if (d.id.includes("mite")) {
        const flash = this.scene.add
          .circle(d.spawnX, d.spawnY, 10, 0x5eead4, 0.52)
          .setStrokeStyle(2, 0x99f6e4, 0.95)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(10);
        this.scene.tweens.add({
          targets: flash,
          scale: 3.1,
          alpha: 0,
          duration: 320,
          ease: "Quad.easeOut",
          onComplete: () => flash.destroy(),
        });
      }

      for (let i = 0; i < 4; i += 1) {
        const isStonePop = d.id.includes("pebble") && i % 2 === 1;
        const spark = this.scene.add
          .circle(d.spawnX, d.spawnY, isStonePop ? 2.8 : 2.3, isStonePop ? 0x94a3b8 : 0x5eead4, 0.9)
          .setBlendMode(isStonePop ? Phaser.BlendModes.NORMAL : Phaser.BlendModes.ADD)
          .setDepth(10);
        this.scene.tweens.add({
          targets: spark,
          x: d.x + Phaser.Math.Between(-24, 24),
          y: d.y - Phaser.Math.Between(16, 40),
          alpha: 0,
          duration: 380,
          onComplete: () => spark.destroy(),
        });
      }

      this.droppedShardViews.set(d.id, {
        x: d.x,
        y: d.y,
        container,
        shadow,
        bobTween,
      });
    }
  }

  playCrystalPulse(listenerX?: number): void {
    if (!this.crystalShape) return;
    GameSoundEffects.playCrystalPulse(
      this.crystalShape.x,
      listenerX ?? this.crystalShape.x
    );
    const pulse = this.scene.add.circle(
      this.crystalShape.x,
      this.crystalShape.y,
      12,
      0x67e8f9,
      0
    );
    pulse.setStrokeStyle(3, 0x67e8f9, 0.95).setDepth(9);
    this.scene.tweens.add({
      targets: pulse,
      radius: 170,
      alpha: 0,
      duration: 480,
      ease: "Quad.easeOut",
      onComplete: () => pulse.destroy(),
    });
  }

  playResonanceSolvedWave(centerX: number, centerY: number): void {
    const amberWave = this.scene.add
      .circle(centerX, centerY, 18, 0xfbbf24, 0.24)
      .setStrokeStyle(3.5, 0xfef3c7, 0.95)
      .setDepth(11);
    const cyanWave = this.scene.add
      .circle(centerX, centerY, 14, 0x22d3ee, 0.22)
      .setStrokeStyle(3, 0xa5f3fc, 0.95)
      .setDepth(11);

    this.scene.tweens.add({
      targets: amberWave,
      scale: 8.5,
      alpha: 0,
      duration: 680,
      ease: "Cubic.easeOut",
      onComplete: () => amberWave.destroy(),
    });
    this.scene.tweens.add({
      targets: cyanWave,
      scale: 6.8,
      alpha: 0,
      duration: 560,
      delay: 75,
      ease: "Cubic.easeOut",
      onComplete: () => cyanWave.destroy(),
    });
  }

  triggerTrainingHit(accentColor = 0x67e8f9, targetId?: string): void {
    const entry = targetId
      ? this.trainingRigs.get(targetId)
      : this.trainingRigs.values().next().value;
    if (!entry) {
      return;
    }
    const { rig, rune, defaultFill } = entry;
    rune.setFillStyle(accentColor, 1);
    this.scene.tweens.killTweensOf(rig);
    rig.setAngle(0);
    this.scene.tweens.add({
      targets: rig,
      angle: 11,
      duration: 75,
      yoyo: true,
      repeat: 1,
      ease: "Sine.easeOut",
      onComplete: () => {
        rig.setAngle(0);
        rune.setFillStyle(defaultFill, 0.78);
      },
    });
  }

  destroy(): void {
    this.trainingRigs.clear();
    this.lastTrainingHitsById.clear();
    this.resonanceView = null;
    for (const obj of this.ownedObjects) {
      obj.destroy();
    }
    this.ownedObjects.length = 0;
    this.levers.length = 0;
    this.shortcutWalls.length = 0;
    this.bossExitLockVisual = null;
    this.transitions.length = 0;
    this.checkpoints.length = 0;
    this.secrets.length = 0;
    for (const sh of this.shards) {
      sh.bobTween?.stop();
    }
    this.shards.length = 0;
  }

  private track<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.ownedObjects.push(obj);
    return obj;
  }

  private drawConduit(
    gfx: Phaser.GameObjects.Graphics,
    startX: number,
    startY: number,
    endX: number,
    endY: number,
    lit: boolean,
    litColor = 0x5eead4,
    floorChannelY?: number
  ): void {
    gfx.clear();
    const tracePath = () => {
      gfx.beginPath();
      gfx.moveTo(startX, startY);
      if (floorChannelY !== undefined) {
        // Route down into stone floor channel along real terrain, then up door pier to rune seal
        const cornerX = endX - 18;
        gfx.lineTo(startX, floorChannelY);
        gfx.lineTo(cornerX, floorChannelY);
        gfx.lineTo(cornerX, endY);
        gfx.lineTo(endX, endY);
      } else {
        gfx.lineTo(startX, endY);
        gfx.lineTo(endX, endY);
      }
      gfx.strokePath();
    };

    // Recessed carved stone conduit channel embedded into architecture
    gfx.lineStyle(6, 0x121c1a, 0.85);
    tracePath();

    // Inner rune energy thread lighting clearly when pressure mechanism engages
    gfx.lineStyle(
      lit ? 3.8 : floorChannelY !== undefined ? 2.4 : 1.6,
      lit ? litColor : floorChannelY !== undefined ? litColor : 0x2f4d4b,
      lit ? 0.96 : floorChannelY !== undefined ? 0.34 : 0.45
    );
    tracePath();

    // Ancient stone rune junction nodes along conduit turns & door socket
    gfx.fillStyle(lit ? litColor : 0x253d3b, lit ? 0.92 : 0.65);
    if (floorChannelY !== undefined) {
      const cornerX = endX - 18;
      gfx.fillCircle(startX, floorChannelY, lit ? 4.5 : 3.2);
      gfx.fillCircle(cornerX, floorChannelY, lit ? 4.8 : 3.4);
      gfx.fillCircle(cornerX, endY, lit ? 4.8 : 3.4);
    } else {
      gfx.fillCircle(startX, startY + 6, lit ? 4.5 : 3.2);
      gfx.fillCircle(startX, endY, lit ? 5 : 3.5);
      gfx.fillCircle(endX - 18, endY, lit ? 4.5 : 3);
    }
  }
}
