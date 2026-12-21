import type { ListenerSpawnConfig } from "./ListenerAI.js";
import type { WorldRegionId } from "./WorldGraph.js";

export type SpawnPoint = {
  x: number;
  y: number;
};

export type RoomSpawnPair = {
  spawnA: SpawnPoint;
  spawnB: SpawnPoint;
};

export type PlateDef = {
  id: "plate_a" | "plate_b";
  x: number;
  y: number;
  width: number;
  height: number;
};

export type DoorDef = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type CrystalDef = {
  x: number;
  y: number;
  interactRadius: number;
};

export type EnemySpecies = "sentinel" | "pebble_tumbler" | "lantern_mite";

export type EnemySpawnDef = {
  id: string;
  species?: EnemySpecies;
  startX: number;
  y: number;
  minX: number;
  maxX: number;
  speed: number;
  hitRadius: number;
  maxHp?: number;
};

export type HazardDef = {
  id: string;
  kind: "thorns" | "acid_pool" | "spikes";
  x: number;
  y: number;
  width: number;
  height: number;
};

export type MovingPlatformDef = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  endX: number;
  endY: number;
  periodMs: number;
  phaseOffsetMs?: number;
};

export type FallingPlatformDef = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  delayMs?: number;
  respawnMs?: number;
  variant?: "crumbling" | "false_floor";
};

export type TimedTrapDef =
  | {
      id: string;
      kind: "timed_spikes";
      x: number;
      y: number;
      width: number;
      height: number;
      safeMs: number;
      telegraphMs: number;
      activeMs: number;
      phaseOffsetMs?: number;
    }
  | {
      id: string;
      kind: "crushing_gate";
      x: number;
      y: number;
      width: number;
      height: number;
      closedY: number;
      openMs: number;
      warningMs: number;
      slamMs: number;
      retractMs: number;
      phaseOffsetMs?: number;
    }
  | {
      id: string;
      kind: "rotating_blade";
      x: number;
      y: number;
      endX: number;
      endY: number;
      radius: number;
      periodMs: number;
      phaseOffsetMs?: number;
    }
  | {
      id: string;
      kind: "water_jet" | "spore_burst";
      x: number;
      y: number;
      width: number;
      height: number;
      dirX: number;
      dirY: number;
      idleMs: number;
      telegraphMs: number;
      activeMs: number;
      phaseOffsetMs?: number;
    };

export type GearSwitchDef = {
  id: string;
  x: number;
  y: number;
  interactRadius: number;
  flagId: string;
  timedDurationMs?: number;
  notice: string;
};

export type CheckpointDef = {
  id: string;
  x: number;
  y: number;
  spawnA: SpawnPoint;
  spawnB: SpawnPoint;
};

export type SecretPathDef = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type ZoneDef = {
  x: number;
  y: number;
  width: number;
  height: number;
  drainedFlagId?: string;
  drainedTopOffset?: number;
  oscillateMs?: number;
  oscillateOffset?: number;
};

export type TransitionDirection =
  | "east"
  | "west"
  | "north"
  | "south"
  | "shaft_up"
  | "drop_down"
  | "secret";

export type TransitionDef = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  requiresDoor: boolean;
  requiredFlag?: string;
  triggerMode?: "touch" | "interact";
  direction?: TransitionDirection;
  oneWay?: boolean;
  targetRoomId: string;
  targetSpawnKey: string;
};

export type LeverDef = {
  id: string;
  x: number;
  y: number;
  interactRadius: number;
  flagId: string;
  notice: string;
  requiredTimedFlags?: string[];
  requiredFlagsReason?: string;
};

export type ShortcutWallDef = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  interactRadius: number;
  flagId: string;
  kind: "breakable" | "gate" | "root_barrier" | "echo_bridge";
  openFromSide: "any" | "left" | "right" | "above" | "below";
  notice: string;
};

export type NpcDef = {
  id: string;
  name: string;
  x: number;
  y: number;
  interactRadius: number;
  lines: string[];
};

export type TrainingTargetDef = {
  id: string;
  x: number;
  y: number;
  characterId?: "character_a" | "character_b";
};

export type EchoResonancePuzzleDef = {
  id: string;
  flagId: string;
  syncWindowMs: number;
  amberCrystal: { id: string; x: number; y: number };
  cyanCrystal: { id: string; x: number; y: number };
  centerX: number;
  centerY: number;
};

export type EchoShardDef = {
  id: string;
  x: number;
  y: number;
  collectRadius?: number;
  value?: number;
};

export type ServerRoomBlueprint = {
  roomId: string;
  regionId: WorldRegionId;
  order: number;
  title: string;
  worldWidth: number;
  worldHeight: number;
  pitThresholdY: number;
  isShelter?: boolean;
  spawns: Record<string, RoomSpawnPair>;
  plates: PlateDef[];
  door: DoorDef | null;
  crystal: CrystalDef | null;
  breakableProps?: Array<{
    id: string;
    kind: "bottle" | "jar" | "crate" | "relic_urn";
    x: number;
    y: number;
    width: number;
    height: number;
    shardDrop: number;
  }>;
  trainingTarget?: TrainingTargetDef | null;
  trainingTargets?: TrainingTargetDef[];
  echoResonancePuzzle?: EchoResonancePuzzleDef | null;
  levers: LeverDef[];
  shortcutWalls: ShortcutWallDef[];
  enemies: EnemySpawnDef[];
  groundSurfaces?: Array<{ left: number; top: number; width: number }>;
  listener: ListenerSpawnConfig | null;
  npc?: NpcDef | null;
  waterZones: ZoneDef[];
  metalZones: ZoneDef[];
  hideZones: ZoneDef[];
  hazards: HazardDef[];
  movingPlatforms?: MovingPlatformDef[];
  fallingPlatforms?: FallingPlatformDef[];
  timedTraps?: TimedTrapDef[];
  gearSwitches?: GearSwitchDef[];
  checkpoints: CheckpointDef[];
  secretPaths: SecretPathDef[];
  echoShards?: EchoShardDef[];
  transitions: TransitionDef[];
};

export const WORLD_ROOMS: Record<string, ServerRoomBlueprint> = {
  room_01: {
    roomId: "room_01",
    regionId: "awakening",
    order: 1,
    title: "01 • THE AWAKENING",
    worldWidth: 3200,
    worldHeight: 960,
    pitThresholdY: 952,
    spawns: {
      default: { spawnA: { x: 165, y: 760 }, spawnB: { x: 240, y: 760 } },
      from_west: { spawnA: { x: 165, y: 760 }, spawnB: { x: 240, y: 760 } },
      from_east: { spawnA: { x: 2740, y: 760 }, spawnB: { x: 2810, y: 760 } },
      from_shaft_upper: { spawnA: { x: 1645, y: 510 }, spawnB: { x: 1705, y: 510 } },
    },
    plates: [
      { id: "plate_a", x: 1970, y: 562, width: 88, height: 18 },
      { id: "plate_b", x: 2140, y: 742, width: 88, height: 18 },
    ],
    door: { x: 2560, y: 540, width: 48, height: 220 },
    crystal: { x: 2295, y: 760, interactRadius: 95 },
    levers: [],
    shortcutWalls: [
      {
        id: "r1_upper_shortcut",
        x: 2560,
        y: 390,
        width: 48,
        height: 150,
        interactRadius: 98,
        flagId: "shortcut_awakening_loft",
        kind: "root_barrier",
        openFromSide: "right",
        notice: "Upper Root Barrier Broken — Shortcut Loop to The Awakening Opened!",
      },
    ],
    enemies: [],
    listener: null,
    waterZones: [{ x: 640, y: 756, width: 820, height: 150 }],
    metalZones: [],
    hideZones: [],
    hazards: [],
    checkpoints: [
      {
        id: "r1_cp1",
        x: 1580,
        y: 760,
        spawnA: { x: 1555, y: 760 },
        spawnB: { x: 1615, y: 760 },
      },
    ],
    secretPaths: [
      { id: "r1_alcove", x: 58, y: 620, width: 78, height: 120 },
    ],
    echoShards: [
      { id: "r1_shard_1", x: 420, y: 632, collectRadius: 44 },
      { id: "r1_shard_2", x: 1045, y: 862, collectRadius: 46 },
      { id: "r1_shard_3", x: 2435, y: 385, collectRadius: 44 },
    ],
    transitions: [
      {
        id: "exit_portal",
        x: 2940,
        y: 620,
        width: 96,
        height: 140,
        requiresDoor: true,
        direction: "east",
        targetRoomId: "room_02",
        targetSpawnKey: "from_west",
      },
      {
        id: "north_shaft_exit",
        x: 1720,
        y: 190,
        width: 110,
        height: 110,
        requiresDoor: false,
        direction: "shaft_up",
        targetRoomId: "room_02",
        targetSpawnKey: "from_shaft_below",
      },
    ],
  },
  room_02: {
    roomId: "room_02",
    regionId: "shelter",
    order: 2,
    title: "02 • THE ROOTBOUND SANCTUARY",
    worldWidth: 3400,
    worldHeight: 1120,
    pitThresholdY: 1100,
    isShelter: true,
    spawns: {
      default: { spawnA: { x: 255, y: 780 }, spawnB: { x: 325, y: 780 } },
      from_west: { spawnA: { x: 255, y: 780 }, spawnB: { x: 325, y: 780 } },
      from_shaft_below: { spawnA: { x: 375, y: 560 }, spawnB: { x: 430, y: 560 } },
      from_east: { spawnA: { x: 3020, y: 760 }, spawnB: { x: 3095, y: 760 } },
      from_overgrowth: { spawnA: { x: 2775, y: 365 }, spawnB: { x: 2825, y: 365 } },
      from_shop: { spawnA: { x: 3035, y: 365 }, spawnB: { x: 3115, y: 365 } },
    },
    plates: [],
    door: null,
    crystal: { x: 1190, y: 805, interactRadius: 110 },
    trainingTarget: null,
    trainingTargets: [],
    echoResonancePuzzle: {
      id: "r2_echo_resonance",
      flagId: "echo_resonance_sanctuary",
      syncWindowMs: 2500,
      amberCrystal: { id: "r2_res_amber", x: 2405, y: 520 },
      cyanCrystal: { id: "r2_res_cyan", x: 2645, y: 520 },
      centerX: 2525,
      centerY: 442,
    },
    levers: [],
    shortcutWalls: [
      {
        id: "r2_resonance_gate",
        x: 2766,
        y: 391,
        width: 42,
        height: 129,
        interactRadius: 0,
        flagId: "echo_resonance_sanctuary",
        kind: "gate",
        openFromSide: "any",
        notice: "Echo Resonance Awakened — Sanctuary Relic Vault Unsealed!",
      },
    ],
    enemies: [],
    listener: null,
    npc: {
      id: "r2_caretaker",
      name: "The Caretaker",
      x: 1235,
      y: 535,
      interactRadius: 125,
      lines: [
        "Rest beside the Echo Nest below, little Kips. Its crystal remembers your warmth.",
        "Walk softly through the Ancient Root Courtyard to the east; quiet waters still echo the sanctuary's song.",
        "Above the eastern gorge wait both the synchronized Resonance crystals and Bramble's hidden curio shop.",
      ],
    },
    waterZones: [
      { x: 592, y: 802, width: 258, height: 83 },
    ],
    metalZones: [],
    hideZones: [],
    hazards: [],
    checkpoints: [
      {
        id: "room_02_cp1",
        x: 1190,
        y: 805,
        spawnA: { x: 1145, y: 805 },
        spawnB: { x: 1235, y: 805 },
      },
    ],
    secretPaths: [
      { id: "r2_dormitory_alcove", x: 225, y: 445, width: 100, height: 115 },
      { id: "r2_resonance_vault", x: 2790, y: 395, width: 150, height: 125 },
    ],
    echoShards: [
      { id: "r2_shard_resonance", x: 2860, y: 468, collectRadius: 46 },
    ],
    transitions: [
      {
        id: "back_portal",
        x: 135,
        y: 640,
        width: 112,
        height: 140,
        requiresDoor: false,
        direction: "west",
        targetRoomId: "room_01",
        targetSpawnKey: "from_east",
      },
      {
        id: "shop_entrance",
        x: 3090,
        y: 235,
        width: 96,
        height: 130,
        requiresDoor: false,
        triggerMode: "interact",
        direction: "north",
        targetRoomId: "room_02_shop",
        targetSpawnKey: "from_sanctuary",
      },
      {
        id: "exit_portal",
        x: 3295,
        y: 620,
        width: 94,
        height: 140,
        requiresDoor: false,
        direction: "east",
        targetRoomId: "room_03",
        targetSpawnKey: "from_west",
      },
      {
        id: "shelter_overgrowth_arch",
        x: 2835,
        y: 235,
        width: 92,
        height: 130,
        requiresDoor: false,
        requiredFlag: "shortcut_overgrowth_to_shelter",
        direction: "east",
        targetRoomId: "room_04",
        targetSpawnKey: "from_shelter",
      },
    ],
  },
  room_02_shop: {
    roomId: "room_02_shop",
    regionId: "shelter",
    order: 2,
    title: "02 • ROOTBOUND CURIOS — SHOP",
    worldWidth: 1280,
    worldHeight: 720,
    pitThresholdY: 700,
    isShelter: true,
    spawns: {
      default: { spawnA: { x: 225, y: 580 }, spawnB: { x: 295, y: 580 } },
      from_sanctuary: { spawnA: { x: 225, y: 580 }, spawnB: { x: 295, y: 580 } },
    },
    plates: [],
    door: null,
    crystal: null,
    levers: [],
    shortcutWalls: [],
    enemies: [],
    listener: null,
    npc: {
      id: "r2_shopkeeper",
      name: "Finneas the Rootmonger",
      x: 960,
      y: 580,
      interactRadius: 155,
      lines: [
        "Step right up to the roots, little travelers! Finneas has wares forged from ancient Echoes.",
        "Bring your Echo Shards—my spectacles never miss a worthy blade or relic!",
      ],
    },
    breakableProps: [
      { id: "shop_bottle_1", kind: "bottle", x: 560, y: 440, width: 26, height: 34, shardDrop: 1 },
      { id: "shop_bottle_2", kind: "bottle", x: 690, y: 440, width: 26, height: 34, shardDrop: 0 },
      { id: "shop_jar_1", kind: "jar", x: 355, y: 580, width: 32, height: 38, shardDrop: 1 },
      { id: "shop_crate_1", kind: "crate", x: 430, y: 580, width: 42, height: 42, shardDrop: 0 },
      { id: "shop_crate_2", kind: "crate", x: 745, y: 580, width: 42, height: 42, shardDrop: 1 },
      { id: "shop_relic_1", kind: "relic_urn", x: 1185, y: 580, width: 36, height: 44, shardDrop: 2 },
    ],
    waterZones: [],
    metalZones: [],
    hideZones: [],
    hazards: [],
    checkpoints: [],
    secretPaths: [],
    transitions: [
      {
        id: "shop_exit",
        x: 135,
        y: 440,
        width: 100,
        height: 140,
        requiresDoor: false,
        triggerMode: "interact",
        direction: "west",
        targetRoomId: "room_02",
        targetSpawnKey: "from_shop",
      },
    ],
  },
  room_03: {
    roomId: "room_03",
    regionId: "forgotten_passage",
    order: 3,
    title: "03 • THE FORGOTTEN PASSAGE",
    worldWidth: 5200,
    worldHeight: 1320,
    pitThresholdY: 1290,
    groundSurfaces: [
      { left: 660, top: 650, width: 410 },
      { left: 1095, top: 620, width: 165 },
      { left: 890, top: 940, width: 230 },
      { left: 1120, top: 950, width: 320 },
      { left: 1905, top: 615, width: 185 },
      { left: 2140, top: 710, width: 145 },
      { left: 1935, top: 760, width: 220 },
      { left: 2740, top: 840, width: 690 },
      { left: 4025, top: 685, width: 150 },
      { left: 4235, top: 660, width: 270 },
      { left: 4160, top: 840, width: 460 },
    ],
    spawns: {
      default: { spawnA: { x: 240, y: 900 }, spawnB: { x: 305, y: 900 } },
      from_west: { spawnA: { x: 240, y: 900 }, spawnB: { x: 305, y: 900 } },
      from_east: { spawnA: { x: 4860, y: 900 }, spawnB: { x: 4930, y: 900 } },
      from_secret: { spawnA: { x: 2515, y: 400 }, spawnB: { x: 2575, y: 400 } },
    },
    plates: [
      { id: "plate_a", x: 3340, y: 824, width: 76, height: 16 },
      { id: "plate_b", x: 4285, y: 824, width: 76, height: 16 },
    ],
    door: null,
    crystal: { x: 3730, y: 385, interactRadius: 95 },
    levers: [
      {
        id: "r3_aqueduct_lever",
        x: 1790,
        y: 565,
        interactRadius: 85,
        flagId: "shortcut_r3_aqueduct",
        notice: "Aqueduct Chain Counterweight Engaged!",
      },
      {
        id: "r3_mech_lever",
        x: 3895,
        y: 385,
        interactRadius: 90,
        flagId: "shortcut_passage_east",
        notice: "Ancient Shrine Mechanism Unlocked the Eastern Passage!",
      },
    ],
    gearSwitches: [
      {
        id: "r3_gear_switch_1",
        x: 3250,
        y: 650,
        interactRadius: 85,
        flagId: "gear_timed_gate_r3",
        timedDurationMs: 11000,
        notice: "Crusher Disabled — 11 Seconds!",
      },
    ],
    shortcutWalls: [
      {
        id: "r3_sunken_breakwall",
        x: 1965,
        y: 808,
        width: 44,
        height: 177,
        interactRadius: 95,
        flagId: "shortcut_r3_sunken_vault",
        kind: "breakable",
        openFromSide: "any",
        notice: "Sunken Aqueduct Vault Unsealed!",
      },
      {
        id: "r3_aqueduct_bridge",
        x: 1700,
        y: 865,
        width: 280,
        height: 24,
        interactRadius: 0,
        flagId: "shortcut_r3_aqueduct",
        kind: "echo_bridge",
        openFromSide: "any",
        notice: "Aqueduct Counterweight Bridge Lowered!",
      },
      {
        id: "r3_passage_barrier",
        x: 4540,
        y: 680,
        width: 48,
        height: 160,
        interactRadius: 0,
        flagId: "shortcut_passage_east",
        kind: "gate",
        openFromSide: "any",
        notice: "Ancient Passage Gate Unsealed — Exit to The Overgrowth Opened!",
      },
    ],
    movingPlatforms: [
      { id: "r3_move_aqueduct_1", x: 1140, y: 745, width: 128, height: 28, endX: 1345, endY: 745, periodMs: 4400 },
      { id: "r3_move_aqueduct_2", x: 1555, y: 735, width: 128, height: 28, endX: 1765, endY: 735, periodMs: 4800, phaseOffsetMs: 1200 },
      { id: "r3_move_gear_lift", x: 3440, y: 550, width: 116, height: 28, endX: 3440, endY: 395, periodMs: 4600 },
      { id: "r3_move_trap_bridge", x: 3735, y: 745, width: 130, height: 28, endX: 3985, endY: 745, periodMs: 4900 },
    ],
    fallingPlatforms: [
      { id: "r3_fall_aqueduct", x: 1295, y: 590, width: 124, height: 28, delayMs: 750, respawnMs: 2400, variant: "crumbling" },
      { id: "r3_false_trap_slab", x: 3565, y: 745, width: 124, height: 28, delayMs: 260, respawnMs: 2400, variant: "false_floor" },
      { id: "r3_fall_chamber", x: 4075, y: 790, width: 108, height: 28, delayMs: 700, respawnMs: 2200, variant: "crumbling" },
    ],
    timedTraps: [
      { id: "r3_timed_spikes_1", kind: "timed_spikes", x: 2660, y: 600, width: 110, height: 20, safeMs: 1800, telegraphMs: 650, activeMs: 1350 },
      { id: "r3_timed_spikes_2", kind: "timed_spikes", x: 4325, y: 640, width: 110, height: 20, safeMs: 1650, telegraphMs: 650, activeMs: 1350, phaseOffsetMs: 900 },
      { id: "r3_crusher_1", kind: "crushing_gate", x: 3630, y: 165, width: 56, height: 140, closedY: 385, openMs: 1650, warningMs: 550, slamMs: 900, retractMs: 700 },
      { id: "r3_blade_labyrinth", kind: "rotating_blade", x: 2480, y: 792, endX: 2710, endY: 792, radius: 34, periodMs: 4200 },
      { id: "r3_blade_hall", kind: "rotating_blade", x: 4225, y: 792, endX: 4465, endY: 792, radius: 34, periodMs: 3900, phaseOffsetMs: 1100 },
    ],
    enemies: [
      {
        id: "r3_pebble_p2",
        species: "pebble_tumbler",
        startX: 1280,
        y: 950,
        minX: 1150,
        maxX: 1410,
        speed: 62,
        hitRadius: 50,
        maxHp: 4,
      },
      {
        id: "r3_pebble_p3",
        species: "pebble_tumbler",
        startX: 2960,
        y: 840,
        minX: 2770,
        maxX: 3140,
        speed: 68,
        hitRadius: 50,
        maxHp: 4,
      },
      {
        id: "r3_mite_l1",
        species: "lantern_mite",
        startX: 1060,
        y: 530,
        minX: 900,
        maxX: 1230,
        speed: 82,
        hitRadius: 44,
        maxHp: 3,
      },
      {
        id: "r3_mite_l2",
        species: "lantern_mite",
        startX: 2085,
        y: 475,
        minX: 1940,
        maxX: 2210,
        speed: 86,
        hitRadius: 44,
        maxHp: 3,
      },
      {
        id: "r3_mite_l3",
        species: "lantern_mite",
        startX: 4320,
        y: 525,
        minX: 4150,
        maxX: 4470,
        speed: 88,
        hitRadius: 44,
        maxHp: 3,
      },
    ],
    listener: null,
    waterZones: [
      { x: 650, y: 940, width: 240, height: 85 },
      { x: 1850, y: 990, width: 390, height: 85 },
    ],
    metalZones: [
      { x: 1940, y: 822, width: 190, height: 24 },
      { x: 3160, y: 822, width: 220, height: 24 },
    ],
    hideZones: [],
    hazards: [
      { id: "r3_thorns_1", kind: "spikes", x: 995, y: 920, width: 90, height: 20 },
      { id: "r3_spikes_pit2", kind: "spikes", x: 1565, y: 930, width: 265, height: 20 },
      { id: "r3_spikes_chasm", kind: "spikes", x: 3730, y: 945, width: 410, height: 20 },
    ],
    checkpoints: [
      {
        id: "room_03_cp1",
        x: 760,
        y: 650,
        spawnA: { x: 735, y: 650 },
        spawnB: { x: 790, y: 650 },
      },
      {
        id: "room_03_cp2",
        x: 2905,
        y: 620,
        spawnA: { x: 2875, y: 620 },
        spawnB: { x: 2935, y: 620 },
      },
      {
        id: "room_03_cp3",
        x: 3210,
        y: 840,
        spawnA: { x: 3180, y: 840 },
        spawnB: { x: 3240, y: 840 },
      },
    ],
    secretPaths: [
      { id: "r3_canopy_secret", x: 2515, y: 275, width: 220, height: 125 },
      { id: "r3_sunken_secret", x: 2010, y: 840, width: 170, height: 140 },
    ],
    echoShards: [
      { id: "r3_shard_entrance_ledge", x: 335, y: 550, collectRadius: 48, value: 1 },
      { id: "r3_shard_west_ledge", x: 1175, y: 620, collectRadius: 48, value: 3 },
      { id: "r3_shard_aqueduct", x: 1665, y: 385, collectRadius: 48, value: 3 },
      { id: "r3_shard_sunken", x: 2105, y: 935, collectRadius: 48, value: 3 },
      { id: "r3_shard_canopy_stash", x: 2610, y: 400, collectRadius: 52, value: 10 },
      { id: "r3_shard_rose_perch", x: 2895, y: 385, collectRadius: 48, value: 5 },
      { id: "r3_shard_tower_shelf", x: 3235, y: 475, collectRadius: 48, value: 10 },
      { id: "r3_shard_mechanism", x: 3655, y: 385, collectRadius: 48, value: 10 },
      { id: "r3_shard_east_pier", x: 4100, y: 685, collectRadius: 48, value: 5 },
    ],
    transitions: [
      {
        id: "back_portal",
        x: 135,
        y: 760,
        width: 116,
        height: 140,
        requiresDoor: false,
        direction: "west",
        targetRoomId: "room_02",
        targetSpawnKey: "from_east",
      },
      {
        id: "exit_portal",
        x: 5065,
        y: 760,
        width: 128,
        height: 140,
        requiresDoor: false,
        requiredFlag: "shortcut_passage_east",
        direction: "east",
        targetRoomId: "room_04",
        targetSpawnKey: "from_west",
      },
      {
        id: "r3_secret_exit",
        x: 2715,
        y: 290,
        width: 72,
        height: 110,
        requiresDoor: false,
        direction: "secret",
        targetRoomId: "room_07",
        targetSpawnKey: "from_secret",
      },
    ],
  },
  room_04: {
    roomId: "room_04",
    regionId: "overgrowth",
    order: 4,
    title: "04 • THE HOLLOW BLOOM",
    worldWidth: 6200,
    worldHeight: 1420,
    pitThresholdY: 1395,
    spawns: {
      default: { spawnA: { x: 195, y: 770 }, spawnB: { x: 255, y: 770 } },
      from_west: { spawnA: { x: 195, y: 770 }, spawnB: { x: 255, y: 770 } },
      from_shelter: { spawnA: { x: 225, y: 370 }, spawnB: { x: 285, y: 370 } },
      from_east: { spawnA: { x: 5890, y: 910 }, spawnB: { x: 5955, y: 910 } },
      from_secret: { spawnA: { x: 3655, y: 330 }, spawnB: { x: 3715, y: 330 } },
    },
    plates: [],
    door: null,
    crystal: { x: 2990, y: 560, interactRadius: 95 },
    levers: [
      {
        id: "r4_canopy_lever",
        x: 3415,
        y: 560,
        interactRadius: 95,
        flagId: "lever_overgrowth_east",
        requiredTimedFlags: ["bloom_res_1", "bloom_res_2"],
        requiredFlagsReason:
          "Awaken both Greenhouse Bloom Resonators first (Upper West & Lower Conservatory)!",
        notice:
          "Three Bloom Resonators Aligned — Giant Greenhouse Flower Awakened & Eastern Gate Unsealed!",
      },
    ],
    gearSwitches: [
      {
        id: "r4_bloom_res_1",
        x: 2810,
        y: 560,
        interactRadius: 84,
        flagId: "bloom_res_1",
        timedDurationMs: 22000,
        notice: "Upper West Bloom Resonator Awakened (22s)!",
      },
      {
        id: "r4_bloom_res_2",
        x: 3040,
        y: 780,
        interactRadius: 84,
        flagId: "bloom_res_2",
        timedDurationMs: 22000,
        notice: "Lower Conservatory Bloom Resonator Awakened (22s)!",
      },
    ],
    shortcutWalls: [
      {
        id: "r4_shelter_root_wall",
        x: 476,
        y: 220,
        width: 32,
        height: 160,
        interactRadius: 96,
        flagId: "shortcut_overgrowth_to_shelter",
        kind: "root_barrier",
        openFromSide: "right",
        notice: "Sanctuary Canopy Root Wall Cleared — Loop Back to The Shelter Unlocked!",
      },
      {
        id: "r4_alcove_wall",
        x: 3777,
        y: 200,
        width: 30,
        height: 140,
        interactRadius: 92,
        flagId: "shortcut_bloom_alcove",
        kind: "root_barrier",
        openFromSide: "any",
        notice: "Hidden Floral Root Seam Broken — Secret Alcove Uncovered!",
      },
      {
        id: "r4_east_gate",
        x: 4160,
        y: 740,
        width: 32,
        height: 180,
        interactRadius: 0,
        flagId: "lever_overgrowth_east",
        kind: "gate",
        openFromSide: "any",
        notice: "Bloomwarden Domain Arch Unsealed!",
      },
    ],
    movingPlatforms: [
      { id: "r4_garden_swing_1", x: 1275, y: 710, width: 150, height: 24, endX: 1390, endY: 640, periodMs: 4200 },
      { id: "r4_canopy_ferry", x: 2490, y: 560, width: 150, height: 26, endX: 2590, endY: 560, periodMs: 3800 },
    ],
    fallingPlatforms: [
      { id: "r4_fall_garden_1", x: 1895, y: 680, width: 145, height: 26, delayMs: 750, respawnMs: 3200, variant: "crumbling" },
    ],
    timedTraps: [
      { id: "r4_garden_spikes_1", kind: "timed_spikes", x: 1685, y: 660, width: 82, height: 22, safeMs: 1800, telegraphMs: 650, activeMs: 1350 },
      { id: "r4_spore_burst_1", kind: "spore_burst", x: 1668, y: 478, width: 76, height: 52, dirX: 0, dirY: -1, idleMs: 2100, telegraphMs: 700, activeMs: 1100 },
      { id: "r4_spore_burst_2", kind: "spore_burst", x: 3655, y: 866, width: 84, height: 54, dirX: 0, dirY: -1, idleMs: 2200, telegraphMs: 700, activeMs: 1100, phaseOffsetMs: 900 },
    ],
    enemies: [
      { id: "r4_pebble_gardens", species: "pebble_tumbler", startX: 785, y: 680, minX: 675, maxX: 895, speed: 58, hitRadius: 50, maxHp: 4 },
      { id: "r4_mite_canopy", species: "lantern_mite", startX: 1860, y: 345, minX: 1710, maxX: 2010, speed: 80, hitRadius: 44, maxHp: 3 },
      { id: "r4_pebble_greenhouse", species: "pebble_tumbler", startX: 3040, y: 780, minX: 2810, maxX: 3270, speed: 64, hitRadius: 50, maxHp: 4 },
      { id: "r4_mite_greenhouse", species: "lantern_mite", startX: 3040, y: 470, minX: 2840, maxX: 3260, speed: 84, hitRadius: 44, maxHp: 3 },
      { id: "r4_pebble_approach", species: "pebble_tumbler", startX: 3820, y: 920, minX: 3600, maxX: 3960, speed: 68, hitRadius: 50, maxHp: 4 },
    ],
    groundSurfaces: [
      { left: 650, top: 680, width: 270 },
      { left: 1730, top: 430, width: 260 },
      { left: 1565, top: 660, width: 280 },
      { left: 2740, top: 560, width: 575 },
      { left: 2780, top: 780, width: 520 },
      { left: 3560, top: 920, width: 620 },
    ],
    listener: null,
    npc: null,
    waterZones: [{ x: 920, y: 1090, width: 3030, height: 270 }],
    metalZones: [{ x: 4800, y: 902, width: 280, height: 22 }],
    hideZones: [
      { x: 360, y: 680, width: 90, height: 100 },
      { x: 3120, y: 460, width: 100, height: 100 },
    ],
    hazards: [
      { id: "r4_depths_thorns_1", kind: "thorns", x: 2440, y: 1336, width: 150, height: 24 },
    ],
    checkpoints: [
      {
        id: "room_04_cp1",
        x: 760,
        y: 680,
        spawnA: { x: 730, y: 670 },
        spawnB: { x: 790, y: 670 },
      },
      {
        id: "room_04_cp2",
        x: 2990,
        y: 560,
        spawnA: { x: 2955, y: 550 },
        spawnB: { x: 3025, y: 550 },
      },
      {
        id: "room_04_cp3",
        x: 4000,
        y: 920,
        spawnA: { x: 3965, y: 910 },
        spawnB: { x: 4035, y: 910 },
      },
    ],
    secretPaths: [
      { id: "r4_secret_bloom", x: 3825, y: 215, width: 195, height: 125 },
    ],
    echoShards: [
      { id: "r4_shard_sanctuary_loft", x: 325, y: 380, collectRadius: 48, value: 3 },
      { id: "r4_shard_garden_perch", x: 1705, y: 530, collectRadius: 48, value: 1 },
      { id: "r4_shard_fungal_canopy", x: 1495, y: 380, collectRadius: 48, value: 5 },
      { id: "r4_shard_spore_depths", x: 1525, y: 1360, collectRadius: 48, value: 5 },
      { id: "r4_shard_depths_east", x: 2895, y: 1230, collectRadius: 48, value: 3 },
      { id: "r4_shard_hidden_alcove", x: 3935, y: 340, collectRadius: 52, value: 10 },
    ],
    transitions: [
      {
        id: "back_portal",
        x: 56,
        y: 640,
        width: 76,
        height: 140,
        requiresDoor: false,
        triggerMode: "interact",
        direction: "west",
        targetRoomId: "room_03",
        targetSpawnKey: "from_east",
      },
      {
        id: "back_to_shelter_portal",
        x: 64,
        y: 240,
        width: 84,
        height: 140,
        requiresDoor: false,
        requiredFlag: "shortcut_overgrowth_to_shelter",
        triggerMode: "interact",
        direction: "west",
        targetRoomId: "room_02",
        targetSpawnKey: "from_overgrowth",
      },
      {
        id: "exit_portal",
        x: 6040,
        y: 780,
        width: 96,
        height: 140,
        requiresDoor: false,
        requiredFlag: "boss_r4_corrupted_kip_defeated",
        triggerMode: "interact",
        direction: "east",
        targetRoomId: "room_05",
        targetSpawnKey: "from_west",
      },
    ],
  },
  room_05: {
    roomId: "room_05",
    regionId: "drowned_archives",
    order: 5,
    title: "05 • THE DROWNED ARCHIVES",
    worldWidth: 6400,
    worldHeight: 1520,
    pitThresholdY: 1495,
    spawns: {
      default: { spawnA: { x: 6080, y: 270 }, spawnB: { x: 6150, y: 270 } },
      from_west: { spawnA: { x: 6080, y: 270 }, spawnB: { x: 6150, y: 270 } },
      from_bloom: { spawnA: { x: 6080, y: 270 }, spawnB: { x: 6150, y: 270 } },
      from_east: { spawnA: { x: 400, y: 1200 }, spawnB: { x: 470, y: 1200 } },
    },
    plates: [
      { id: "plate_a", x: 1740, y: 762, width: 88, height: 18 },
      { id: "plate_b", x: 1690, y: 962, width: 88, height: 18 },
    ],
    door: null,
    crystal: { x: 4240, y: 590, interactRadius: 95 },
    levers: [
      {
        id: "r5_sluice_lever",
        x: 4510,
        y: 590,
        interactRadius: 95,
        flagId: "lever_archives_water_level",
        notice: "Tidal Sluice Valve Turned — Siphon Canal Water Drained & Floodgate Raised!",
      },
      {
        id: "r5_pressure_valve",
        x: 5020,
        y: 1000,
        interactRadius: 95,
        flagId: "lever_archives_pressure_chamber",
        notice: "Pressure Valve Released — Chamber Drained & Observatory Gate Opened!",
      },
    ],
    shortcutWalls: [
      {
        id: "r5_sluice_floodgate",
        x: 3174,
        y: 642,
        width: 44,
        height: 198,
        interactRadius: 0,
        flagId: "lever_archives_water_level",
        kind: "gate",
        openFromSide: "any",
        notice: "Atrium Sluice Bulkhead Opened!",
      },
      {
        id: "r5_siphon_bulkhead",
        x: 1522,
        y: 820,
        width: 44,
        height: 160,
        interactRadius: 0,
        flagId: "shortcut_archives_siphon_door",
        kind: "gate",
        openFromSide: "any",
        notice: "Siphon Floodgate Unsealed!",
      },
      {
        id: "r5_pressure_gate",
        x: 5338,
        y: 850,
        width: 42,
        height: 150,
        interactRadius: 0,
        flagId: "lever_archives_pressure_chamber",
        kind: "gate",
        openFromSide: "any",
        notice: "Pressure Chamber Bulkhead Raised!",
      },
      {
        id: "r5_treasure_vault_wall",
        x: 5992,
        y: 1244,
        width: 42,
        height: 176,
        interactRadius: 110,
        flagId: "shortcut_archives_treasure_vault",
        kind: "breakable",
        openFromSide: "any",
        notice: "Sunken Treasure Vault Seal Shattered!",
      },
    ],
    fallingPlatforms: [
      {
        id: "r5_vault_collapse_1",
        x: 4990,
        y: 660,
        width: 136,
        height: 24,
        delayMs: 680,
        respawnMs: 2200,
        variant: "crumbling",
      },
      {
        id: "r5_vault_collapse_2",
        x: 5205,
        y: 625,
        width: 136,
        height: 24,
        delayMs: 650,
        respawnMs: 2200,
        variant: "crumbling",
      },
      {
        id: "r5_vault_collapse_3",
        x: 5420,
        y: 670,
        width: 136,
        height: 24,
        delayMs: 650,
        respawnMs: 2200,
        variant: "crumbling",
      },
    ],
    enemies: [],
    listener: null,
    npc: {
      id: "r5_shopkeeper",
      name: "Nereid the Archive Scholar",
      x: 840,
      y: 1200,
      interactRadius: 120,
      lines: [
        "Tides carry what stone forgets, small swimmers. Trade your Echo Shards before the Siphon turns.",
        "I keep astrolabes, pearl-inks, and deepwater crests salvaged from the Rotating Stacks above.",
        "Step together upon the Siphon twin plates if you seek the sunken gate to The Broken Chasm.",
      ],
    },
    waterZones: [
      { x: 5400, y: 310, width: 480, height: 130 },
      { x: 3200, y: 760, width: 1500, height: 660 },
      { x: 2150, y: 1040, width: 1050, height: 380 },
      { x: 4700, y: 1040, width: 720, height: 380 },
      {
        x: 2280,
        y: 660,
        width: 860,
        height: 180,
        drainedFlagId: "lever_archives_water_level",
        drainedTopOffset: 155,
      },
      {
        x: 4820,
        y: 850,
        width: 540,
        height: 150,
        drainedFlagId: "lever_archives_pressure_chamber",
        drainedTopOffset: 140,
      },
      {
        x: 5420,
        y: 940,
        width: 932,
        height: 480,
        oscillateMs: 9000,
        oscillateOffset: 85,
      },
    ],
    metalZones: [
      { x: 1840, y: 762, width: 220, height: 24 },
      { x: 1920, y: 962, width: 240, height: 24 },
    ],
    hideZones: [],
    hazards: [
      { id: "r5_coral_hazard_1", kind: "spikes", x: 4520, y: 1400, width: 110, height: 20 },
    ],
    timedTraps: [
      {
        id: "r5_siphon_spikes_1",
        kind: "timed_spikes",
        x: 1920,
        y: 760,
        width: 120,
        height: 20,
        safeMs: 1800,
        telegraphMs: 850,
        activeMs: 1100,
      },
      {
        id: "r5_siphon_jet_1",
        kind: "water_jet",
        x: 2440,
        y: 710,
        width: 72,
        height: 130,
        dirX: 0,
        dirY: -1,
        idleMs: 1800,
        telegraphMs: 900,
        activeMs: 1050,
      },
      {
        id: "r5_sunken_spikes_1",
        kind: "timed_spikes",
        x: 3420,
        y: 1400,
        width: 130,
        height: 20,
        safeMs: 1850,
        telegraphMs: 900,
        activeMs: 1100,
      },
      {
        id: "r5_sunken_jet_1",
        kind: "water_jet",
        x: 4320,
        y: 1290,
        width: 72,
        height: 130,
        dirX: 0,
        dirY: -1,
        idleMs: 1750,
        telegraphMs: 900,
        activeMs: 1100,
        phaseOffsetMs: 700,
      },
      {
        id: "r5_vault_crusher_1",
        kind: "crushing_gate",
        x: 5450,
        y: 740,
        width: 54,
        height: 100,
        closedY: 1000,
        openMs: 2100,
        warningMs: 850,
        slamMs: 550,
        retractMs: 1100,
      },
      {
        id: "r5_vault_jet_1",
        kind: "water_jet",
        x: 5560,
        y: 1290,
        width: 72,
        height: 130,
        dirX: 0,
        dirY: -1,
        idleMs: 1700,
        telegraphMs: 850,
        activeMs: 1050,
      },
      {
        id: "r5_vault_jet_2",
        kind: "water_jet",
        x: 5120,
        y: 1120,
        width: 140,
        height: 56,
        dirX: 1,
        dirY: 0,
        idleMs: 1850,
        telegraphMs: 850,
        activeMs: 1000,
        phaseOffsetMs: 500,
      },
      {
        id: "r5_vault_spikes_1",
        kind: "timed_spikes",
        x: 5720,
        y: 1400,
        width: 140,
        height: 20,
        safeMs: 1750,
        telegraphMs: 850,
        activeMs: 1100,
      },
      {
        id: "r5_vault_spikes_2",
        kind: "timed_spikes",
        x: 5040,
        y: 1400,
        width: 120,
        height: 20,
        safeMs: 1900,
        telegraphMs: 850,
        activeMs: 1050,
        phaseOffsetMs: 650,
      },
    ],
    checkpoints: [
      {
        id: "room_05_cp1",
        x: 5020,
        y: 490,
        spawnA: { x: 4985, y: 490 },
        spawnB: { x: 5055, y: 490 },
      },
      {
        id: "room_05_cp2",
        x: 4240,
        y: 590,
        spawnA: { x: 4205, y: 590 },
        spawnB: { x: 4275, y: 590 },
      },
      {
        id: "room_05_cp3",
        x: 1260,
        y: 1200,
        spawnA: { x: 1225, y: 1200 },
        spawnB: { x: 1295, y: 1200 },
      },
      {
        id: "room_05_cp4",
        x: 5810,
        y: 635,
        spawnA: { x: 5775, y: 635 },
        spawnB: { x: 5845, y: 635 },
      },
    ],
    secretPaths: [
      { id: "r5_secret_stacks", x: 2020, y: 200, width: 150, height: 110 },
      { id: "r5_secret_sunken_vault", x: 4960, y: 1255, width: 280, height: 165 },
      { id: "r5_secret_treasure_vault", x: 6045, y: 1250, width: 280, height: 165 },
    ],
    echoShards: [
      { id: "r5_shard_vestige", x: 5320, y: 128 },
      { id: "r5_shard_rotating_stacks", x: 2740, y: 128 },
      { id: "r5_shard_sunken_vault", x: 5140, y: 1340 },
      { id: "r5_shard_depths_niche", x: 2540, y: 1340 },
      { id: "r5_shard_vault_walkway", x: 6200, y: 560 },
      { id: "r5_shard_treasure_vault", x: 6210, y: 1345 },
      { id: "r5_shard_observatory", x: 5940, y: 875 },
    ],
    transitions: [
      {
        id: "back_portal",
        x: 6265,
        y: 130,
        width: 96,
        height: 140,
        requiresDoor: false,
        triggerMode: "interact",
        direction: "east",
        targetRoomId: "room_04",
        targetSpawnKey: "from_east",
      },
      {
        id: "exit_portal",
        x: 165,
        y: 1060,
        width: 96,
        height: 140,
        requiresDoor: false,
        requiredFlag: "shortcut_archives_siphon_door",
        triggerMode: "interact",
        direction: "west",
        targetRoomId: "room_06",
        targetSpawnKey: "from_west",
      },
    ],
  },
  room_06: {
    roomId: "room_06",
    regionId: "shattered_canopy",
    order: 6,
    title: "06 • THE SHATTERED CANOPY",
    worldWidth: 6800,
    worldHeight: 1560,
    pitThresholdY: 1525,
    spawns: {
      default: { spawnA: { x: 255, y: 760 }, spawnB: { x: 325, y: 760 } },
      from_west: { spawnA: { x: 255, y: 760 }, spawnB: { x: 325, y: 760 } },
      from_east: { spawnA: { x: 6410, y: 760 }, spawnB: { x: 6475, y: 760 } },
    },
    plates: [
      { id: "plate_a", x: 5140, y: 804, width: 88, height: 18 },
      { id: "plate_b", x: 5640, y: 744, width: 88, height: 18 },
    ],
    door: null,
    crystal: { x: 1495, y: 800, interactRadius: 95 },
    levers: [
      {
        id: "r6_west_bridge_lever",
        x: 1405,
        y: 800,
        interactRadius: 95,
        flagId: "lever_canopy_west_bridge",
        notice: "Echo Bridge Ignited — Ancient Span Across the Shattered Path Solidified!",
      },
    ],
    gearSwitches: [
      {
        id: "r6_east_gear_switch",
        x: 5320,
        y: 820,
        interactRadius: 95,
        timedDurationMs: 11500,
        flagId: "gear_canopy_bastion",
        notice: "Sanctuary Ring Gears Engaged — Bastion Bridge Rotated Into Place!",
      },
    ],
    movingPlatforms: [
      {
        id: "r6_canopy_ring_plat",
        x: 1710,
        y: 620,
        width: 140,
        height: 26,
        endX: 1710,
        endY: 620,
        periodMs: 6400,
      },
    ],
    fallingPlatforms: [
      { id: "r6_collapse_1", x: 1140, y: 740, width: 140, height: 28, delayMs: 750, respawnMs: 2500 },
      { id: "r6_collapse_2", x: 1850, y: 840, width: 150, height: 28, delayMs: 750, respawnMs: 2500 },
      { id: "r6_collapse_3", x: 4890, y: 800, width: 150, height: 28, delayMs: 750, respawnMs: 2500 },
    ],
    shortcutWalls: [
      {
        id: "r6_east_bastion_bridge",
        x: 5435,
        y: 540,
        width: 190,
        height: 30,
        interactRadius: 0,
        flagId: "gear_canopy_bastion",
        kind: "echo_bridge",
        openFromSide: "any",
        notice: "Bastion Echo Bridge Ignited!",
      },
      {
        id: "r6_echo_bridge_west",
        x: 1715,
        y: 800,
        width: 210,
        height: 30,
        interactRadius: 0,
        flagId: "lever_canopy_west_bridge",
        kind: "echo_bridge",
        openFromSide: "any",
        notice: "Echo Bridge Ignited!",
      },
      {
        id: "r6_echo_bridge_east",
        x: 5915,
        y: 760,
        width: 210,
        height: 30,
        interactRadius: 0,
        flagId: "shortcut_canopy_east_gate",
        kind: "echo_bridge",
        openFromSide: "any",
        notice: "Golden Approach Echo Bridge Ignited!",
      },
      {
        id: "r6_canopy_east_gate",
        x: 6290,
        y: 540,
        width: 46,
        height: 220,
        interactRadius: 0,
        flagId: "shortcut_canopy_east_gate",
        kind: "gate",
        openFromSide: "any",
        notice: "Shattered Canopy Golden Gate Unsealed!",
      },
    ],
    enemies: [],
    listener: null,
    npc: null,
    waterZones: [
      { x: 800, y: 1220, width: 820, height: 140 },
      { x: 2020, y: 1220, width: 2560, height: 140 },
      { x: 4560, y: 1220, width: 480, height: 140 },
    ],
    metalZones: [],
    hideZones: [],
    hazards: [
      { id: "r6_lower_west_thorns", kind: "spikes", x: 1660, y: 1340, width: 200, height: 20 },
      { id: "r6_east_pit_thorns", kind: "spikes", x: 5150, y: 1102, width: 120, height: 18 },
    ],
    timedTraps: [
      {
        id: "r6_east_timed_spikes",
        kind: "timed_spikes",
        x: 6080,
        y: 742,
        width: 110,
        height: 18,
        safeMs: 2100,
        telegraphMs: 900,
        activeMs: 1150,
      },
      {
        id: "r6_east_crusher",
        kind: "crushing_gate",
        x: 6215,
        y: 520,
        width: 52,
        height: 100,
        closedY: 758,
        openMs: 2300,
        warningMs: 950,
        slamMs: 520,
        retractMs: 1150,
      },
    ],
    checkpoints: [
      {
        id: "room_06_cp1",
        x: 1450,
        y: 800,
        spawnA: { x: 1415, y: 800 },
        spawnB: { x: 1485, y: 800 },
      },
      {
        id: "room_06_cp2",
        x: 2140,
        y: 880,
        spawnA: { x: 2105, y: 880 },
        spawnB: { x: 2175, y: 880 },
      },
      {
        id: "room_06_cp3",
        x: 4460,
        y: 880,
        spawnA: { x: 4425, y: 880 },
        spawnB: { x: 4495, y: 880 },
      },
    ],
    secretPaths: [
      { id: "r6_secret_upper_bough", x: 1470, y: 310, width: 280, height: 130 },
      { id: "r6_secret_under_arena", x: 3180, y: 1080, width: 240, height: 130 },
    ],
    echoShards: [
      { id: "r6_shard_canopy_perch", x: 1610, y: 392 },
      { id: "r6_shard_lower_waterfall", x: 1270, y: 1172 },
      { id: "r6_shard_under_arena", x: 3300, y: 1162 },
      { id: "r6_shard_east_bastion", x: 5690, y: 442 },
    ],
    transitions: [
      {
        id: "back_portal",
        x: 190,
        y: 620,
        width: 108,
        height: 140,
        requiresDoor: false,
        triggerMode: "interact",
        direction: "west",
        targetRoomId: "room_05",
        targetSpawnKey: "from_east",
      },
      {
        id: "exit_portal",
        x: 6545,
        y: 620,
        width: 112,
        height: 140,
        requiresDoor: false,
        requiredFlag: "shortcut_canopy_east_gate",
        triggerMode: "interact",
        direction: "east",
        targetRoomId: "room_07",
        targetSpawnKey: "from_west",
      },
    ],
  },
  room_07: {
    roomId: "room_07",
    regionId: "broken_chasm",
    order: 7,
    title: "07 • THE BROKEN CHASM",
    worldWidth: 2800,
    worldHeight: 1120,
    pitThresholdY: 1090,
    spawns: {
      default: { spawnA: { x: 210, y: 760 }, spawnB: { x: 280, y: 760 } },
      from_west: { spawnA: { x: 210, y: 760 }, spawnB: { x: 280, y: 760 } },
      from_secret: { spawnA: { x: 380, y: 530 }, spawnB: { x: 450, y: 530 } },
      from_nest_above: { spawnA: { x: 710, y: 455 }, spawnB: { x: 775, y: 455 } },
      from_east: { spawnA: { x: 2220, y: 760 }, spawnB: { x: 2290, y: 760 } },
    },
    plates: [],
    door: null,
    crystal: { x: 1660, y: 760, interactRadius: 95 },
    levers: [
      {
        id: "r6_chasm_bridge_lever",
        x: 1580,
        y: 760,
        interactRadius: 95,
        flagId: "lever_chasm_east",
        notice: "Chasm Counterweight Released — East Span to The Listener's Territory Open!",
      },
    ],
    shortcutWalls: [
      {
        id: "r6_chasm_east_gate",
        x: 1840,
        y: 540,
        width: 48,
        height: 220,
        interactRadius: 0,
        flagId: "lever_chasm_east",
        kind: "gate",
        openFromSide: "any",
        notice: "Chasm Portcullis Raised!",
      },
    ],
    enemies: [
      {
        id: "r6_chasm_sentinel_1",
        startX: 1690,
        y: 710,
        minX: 1510,
        maxX: 1800,
        speed: 135,
        hitRadius: 34,
      },
    ],
    listener: {
      id: "room_07_listener",
      startX: 1640,
      y: 760,
      minX: 1470,
      maxX: 1810,
      initialState: "sleeping",
    },
    npc: null,
    waterZones: [],
    metalZones: [{ x: 940, y: 722, width: 170, height: 24 }],
    hideZones: [{ x: 1490, y: 660, width: 80, height: 100 }],
    hazards: [],
    checkpoints: [
      {
        id: "room_07_cp1",
        x: 1020,
        y: 740,
        spawnA: { x: 990, y: 740 },
        spawnB: { x: 1055, y: 740 },
      },
    ],
    secretPaths: [],
    transitions: [
      {
        id: "back_portal",
        x: 110,
        y: 620,
        width: 72,
        height: 140,
        requiresDoor: false,
        direction: "west",
        targetRoomId: "room_06",
        targetSpawnKey: "from_east",
      },
      {
        id: "north_nest_exit",
        x: 772,
        y: 185,
        width: 104,
        height: 110,
        requiresDoor: false,
        direction: "shaft_up",
        targetRoomId: "room_08",
        targetSpawnKey: "from_chasm_below",
      },
      {
        id: "exit_portal",
        x: 2560,
        y: 620,
        width: 96,
        height: 140,
        requiresDoor: false,
        requiredFlag: "lever_chasm_east",
        direction: "east",
        targetRoomId: "room_09",
        targetSpawnKey: "from_chasm",
      },
    ],
  },
  room_08: {
    roomId: "room_08",
    regionId: "glowbug_nest",
    order: 8,
    title: "08 • THE GLOWBUG NEST",
    worldWidth: 2400,
    worldHeight: 1040,
    pitThresholdY: 1010,
    spawns: {
      default: { spawnA: { x: 210, y: 760 }, spawnB: { x: 280, y: 760 } },
      from_chasm_below: { spawnA: { x: 840, y: 530 }, spawnB: { x: 900, y: 530 } },
      from_east: { spawnA: { x: 1940, y: 760 }, spawnB: { x: 2010, y: 760 } },
    },
    plates: [],
    door: null,
    crystal: { x: 1460, y: 760, interactRadius: 95 },
    levers: [
      {
        id: "r7_nest_lever",
        x: 1560,
        y: 520,
        interactRadius: 95,
        flagId: "lever_nest_east",
        notice: "Nest Biolumen Switch Pulled — Canopy Descent Unsealed!",
      },
    ],
    shortcutWalls: [
      {
        id: "r7_nest_east_gate",
        x: 1840,
        y: 540,
        width: 48,
        height: 220,
        interactRadius: 0,
        flagId: "lever_nest_east",
        kind: "gate",
        openFromSide: "any",
        notice: "Nest Gate Opened!",
      },
    ],
    enemies: [
      {
        id: "r7_nest_sentinel_1",
        startX: 1420,
        y: 710,
        minX: 1260,
        maxX: 1620,
        speed: 145,
        hitRadius: 34,
      },
    ],
    listener: {
      id: "room_08_listener",
      startX: 1380,
      y: 760,
      minX: 1160,
      maxX: 1780,
      initialState: "wandering",
    },
    npc: null,
    waterZones: [],
    metalZones: [{ x: 1120, y: 742, width: 170, height: 24 }],
    hideZones: [
      { x: 560, y: 660, width: 80, height: 100 },
      { x: 1240, y: 660, width: 80, height: 100 },
    ],
    hazards: [
      { id: "r7_nest_thorns_1", kind: "thorns", x: 930, y: 742, width: 130, height: 20 },
    ],
    checkpoints: [
      {
        id: "room_08_cp1",
        x: 520,
        y: 760,
        spawnA: { x: 495, y: 760 },
        spawnB: { x: 555, y: 760 },
      },
    ],
    secretPaths: [
      { id: "r7_secret_spore", x: 1140, y: 460, width: 110, height: 120 },
    ],
    transitions: [
      {
        id: "south_drop_chasm",
        x: 740,
        y: 865,
        width: 110,
        height: 115,
        requiresDoor: false,
        direction: "drop_down",
        targetRoomId: "room_07",
        targetSpawnKey: "from_nest_above",
      },
      {
        id: "exit_portal",
        x: 2160,
        y: 620,
        width: 96,
        height: 140,
        requiresDoor: false,
        requiredFlag: "lever_nest_east",
        direction: "east",
        targetRoomId: "room_09",
        targetSpawnKey: "from_nest",
      },
    ],
  },
  room_09: {
    roomId: "room_09",
    regionId: "listener_territory",
    order: 9,
    title: "09 • THE LISTENER'S TERRITORY",
    worldWidth: 2600,
    worldHeight: 1040,
    pitThresholdY: 1010,
    spawns: {
      default: { spawnA: { x: 210, y: 760 }, spawnB: { x: 280, y: 760 } },
      from_chasm: { spawnA: { x: 210, y: 760 }, spawnB: { x: 280, y: 760 } },
      from_nest: { spawnA: { x: 285, y: 560 }, spawnB: { x: 345, y: 560 } },
      from_flooded: { spawnA: { x: 1900, y: 760 }, spawnB: { x: 1965, y: 760 } },
      from_shrine: { spawnA: { x: 2240, y: 760 }, spawnB: { x: 2300, y: 760 } },
    },
    plates: [],
    door: null,
    crystal: { x: 1620, y: 760, interactRadius: 95 },
    levers: [],
    shortcutWalls: [],
    enemies: [
      {
        id: "r8_territory_sentinel_1",
        startX: 1690,
        y: 710,
        minX: 1460,
        maxX: 1950,
        speed: 150,
        hitRadius: 34,
      },
    ],
    listener: {
      id: "room_09_listener",
      startX: 1420,
      y: 760,
      minX: 1230,
      maxX: 1980,
      initialState: "wandering",
    },
    npc: null,
    waterZones: [{ x: 1000, y: 760, width: 220, height: 70 }],
    metalZones: [
      { x: 720, y: 742, width: 200, height: 24 },
      { x: 1340, y: 742, width: 220, height: 24 },
    ],
    hideZones: [
      { x: 620, y: 660, width: 80, height: 100 },
      { x: 1260, y: 660, width: 80, height: 100 },
      { x: 1760, y: 660, width: 80, height: 100 },
    ],
    hazards: [
      { id: "r8_territory_acid_1", kind: "acid_pool", x: 1030, y: 814, width: 160, height: 22 },
    ],
    checkpoints: [
      {
        id: "room_09_cp1",
        x: 520,
        y: 760,
        spawnA: { x: 495, y: 760 },
        spawnB: { x: 555, y: 760 },
      },
    ],
    secretPaths: [],
    transitions: [
      {
        id: "back_portal",
        x: 110,
        y: 620,
        width: 72,
        height: 140,
        requiresDoor: false,
        direction: "west",
        targetRoomId: "room_07",
        targetSpawnKey: "from_east",
      },
      {
        id: "back_to_nest_portal",
        x: 200,
        y: 420,
        width: 84,
        height: 140,
        requiresDoor: false,
        direction: "west",
        targetRoomId: "room_08",
        targetSpawnKey: "from_east",
      },
      {
        id: "drop_flooded_portal",
        x: 2100,
        y: 865,
        width: 110,
        height: 115,
        requiresDoor: false,
        direction: "drop_down",
        targetRoomId: "room_10",
        targetSpawnKey: "from_above",
      },
      {
        id: "exit_portal",
        x: 2420,
        y: 620,
        width: 96,
        height: 140,
        requiresDoor: false,
        requiredFlag: "shortcut_shrine_to_territory",
        direction: "east",
        targetRoomId: "room_11",
        targetSpawnKey: "from_territory",
      },
    ],
  },
  room_10: {
    roomId: "room_10",
    regionId: "flooded_chamber",
    order: 10,
    title: "10 • THE FLOODED CHAMBER",
    worldWidth: 2600,
    worldHeight: 1000,
    pitThresholdY: 970,
    spawns: {
      default: { spawnA: { x: 390, y: 760 }, spawnB: { x: 455, y: 760 } },
      from_above: { spawnA: { x: 390, y: 760 }, spawnB: { x: 455, y: 760 } },
      from_east: { spawnA: { x: 2060, y: 760 }, spawnB: { x: 2125, y: 760 } },
    },
    plates: [],
    door: null,
    crystal: { x: 1180, y: 760, interactRadius: 95 },
    levers: [
      {
        id: "r9_pump_lever",
        x: 1790,
        y: 760,
        interactRadius: 95,
        flagId: "lever_flooded_east",
        notice: "Floodgate Sluice Lever Pulled — Ascent to The Forgotten Shrine Open!",
      },
    ],
    shortcutWalls: [
      {
        id: "r9_flooded_east_gate",
        x: 1960,
        y: 540,
        width: 48,
        height: 220,
        interactRadius: 0,
        flagId: "lever_flooded_east",
        kind: "gate",
        openFromSide: "any",
        notice: "Flooded Bulkhead Opened!",
      },
    ],
    enemies: [
      {
        id: "r9_flooded_sentinel_1",
        startX: 1810,
        y: 710,
        minX: 1715,
        maxX: 1925,
        speed: 140,
        hitRadius: 34,
      },
    ],
    listener: {
      id: "room_10_listener",
      startX: 1180,
      y: 760,
      minX: 1070,
      maxX: 1310,
      initialState: "sleeping",
    },
    npc: null,
    waterZones: [
      { x: 540, y: 740, width: 520, height: 110 },
      { x: 1320, y: 740, width: 380, height: 110 },
    ],
    metalZones: [{ x: 1120, y: 742, width: 160, height: 24 }],
    hideZones: [{ x: 300, y: 660, width: 80, height: 100 }],
    hazards: [
      { id: "r9_shock_1", kind: "acid_pool", x: 1410, y: 832, width: 140, height: 18 },
    ],
    checkpoints: [
      {
        id: "room_10_cp1",
        x: 1140,
        y: 760,
        spawnA: { x: 1110, y: 760 },
        spawnB: { x: 1175, y: 760 },
      },
    ],
    secretPaths: [],
    transitions: [
      {
        id: "back_portal",
        x: 202,
        y: 185,
        width: 104,
        height: 110,
        requiresDoor: false,
        direction: "shaft_up",
        targetRoomId: "room_09",
        targetSpawnKey: "from_flooded",
      },
      {
        id: "exit_portal",
        x: 2360,
        y: 620,
        width: 96,
        height: 140,
        requiresDoor: false,
        requiredFlag: "lever_flooded_east",
        direction: "east",
        targetRoomId: "room_11",
        targetSpawnKey: "from_west",
      },
    ],
  },
  room_11: {
    roomId: "room_11",
    regionId: "forgotten_shrine",
    order: 11,
    title: "11 • THE FORGOTTEN SHRINE",
    worldWidth: 2800,
    worldHeight: 980,
    pitThresholdY: 950,
    spawns: {
      default: { spawnA: { x: 210, y: 760 }, spawnB: { x: 280, y: 760 } },
      from_west: { spawnA: { x: 210, y: 760 }, spawnB: { x: 280, y: 760 } },
      from_territory: { spawnA: { x: 260, y: 460 }, spawnB: { x: 320, y: 460 } },
      from_east: { spawnA: { x: 2120, y: 760 }, spawnB: { x: 2190, y: 760 } },
    },
    plates: [
      { id: "plate_a", x: 820, y: 562, width: 88, height: 18 },
      { id: "plate_b", x: 1380, y: 742, width: 88, height: 18 },
    ],
    door: { x: 1860, y: 540, width: 48, height: 220 },
    crystal: { x: 1580, y: 760, interactRadius: 95 },
    levers: [],
    shortcutWalls: [
      {
        id: "r10_territory_shortcut",
        x: 340,
        y: 320,
        width: 44,
        height: 140,
        interactRadius: 96,
        flagId: "shortcut_shrine_to_territory",
        kind: "breakable",
        openFromSide: "right",
        notice: "Shrine Upper Seal Cleared — Direct Loop Back to The Listener's Territory Open!",
      },
    ],
    enemies: [
      {
        id: "r10_shrine_sentinel_1",
        startX: 1120,
        y: 710,
        minX: 980,
        maxX: 1310,
        speed: 150,
        hitRadius: 34,
      },
    ],
    listener: {
      id: "room_11_listener",
      startX: 1510,
      y: 760,
      minX: 1160,
      maxX: 1810,
      initialState: "sleeping",
    },
    npc: null,
    waterZones: [],
    metalZones: [{ x: 1180, y: 742, width: 170, height: 24 }],
    hideZones: [
      { x: 1000, y: 660, width: 80, height: 100 },
      { x: 1480, y: 660, width: 80, height: 100 },
    ],
    hazards: [],
    checkpoints: [
      {
        id: "room_11_cp1",
        x: 520,
        y: 760,
        spawnA: { x: 495, y: 760 },
        spawnB: { x: 555, y: 760 },
      },
    ],
    secretPaths: [
      { id: "r10_secret_niche", x: 2040, y: 560, width: 110, height: 120 },
    ],
    transitions: [
      {
        id: "back_portal",
        x: 110,
        y: 620,
        width: 72,
        height: 140,
        requiresDoor: false,
        direction: "west",
        targetRoomId: "room_10",
        targetSpawnKey: "from_east",
      },
      {
        id: "back_to_territory_portal",
        x: 200,
        y: 320,
        width: 88,
        height: 140,
        requiresDoor: false,
        requiredFlag: "shortcut_shrine_to_territory",
        direction: "west",
        targetRoomId: "room_09",
        targetSpawnKey: "from_shrine",
      },
      {
        id: "exit_portal",
        x: 2560,
        y: 620,
        width: 96,
        height: 140,
        requiresDoor: true,
        direction: "east",
        targetRoomId: "room_12",
        targetSpawnKey: "from_west",
      },
    ],
  },
  room_12: {
    roomId: "room_12",
    regionId: "last_crossing",
    order: 12,
    title: "12 • THE LAST CROSSING",
    worldWidth: 2800,
    worldHeight: 1040,
    pitThresholdY: 1010,
    spawns: {
      default: { spawnA: { x: 210, y: 760 }, spawnB: { x: 280, y: 760 } },
      from_west: { spawnA: { x: 210, y: 760 }, spawnB: { x: 280, y: 760 } },
      from_east: { spawnA: { x: 2180, y: 760 }, spawnB: { x: 2245, y: 760 } },
    },
    plates: [
      { id: "plate_a", x: 1540, y: 562, width: 88, height: 18 },
      { id: "plate_b", x: 1740, y: 742, width: 88, height: 18 },
    ],
    door: { x: 2020, y: 500, width: 52, height: 260 },
    crystal: { x: 1840, y: 760, interactRadius: 95 },
    levers: [],
    shortcutWalls: [],
    enemies: [
      {
        id: "r11_sentinel_1",
        startX: 1620,
        y: 710,
        minX: 1450,
        maxX: 1960,
        speed: 160,
        hitRadius: 34,
      },
    ],
    listener: {
      id: "room_12_listener",
      startX: 1540,
      y: 760,
      minX: 1290,
      maxX: 1970,
      initialState: "wandering",
    },
    npc: null,
    waterZones: [],
    metalZones: [{ x: 1320, y: 742, width: 170, height: 24 }],
    hideZones: [{ x: 1880, y: 660, width: 80, height: 100 }],
    hazards: [
      { id: "r11_thorns_1", kind: "thorns", x: 980, y: 702, width: 130, height: 20 },
    ],
    checkpoints: [
      {
        id: "room_12_cp1",
        x: 680,
        y: 760,
        spawnA: { x: 650, y: 760 },
        spawnB: { x: 715, y: 760 },
      },
    ],
    secretPaths: [],
    transitions: [
      {
        id: "back_portal",
        x: 110,
        y: 620,
        width: 72,
        height: 140,
        requiresDoor: false,
        direction: "west",
        targetRoomId: "room_11",
        targetSpawnKey: "from_east",
      },
      {
        id: "exit_portal",
        x: 2520,
        y: 620,
        width: 96,
        height: 140,
        requiresDoor: true,
        direction: "east",
        targetRoomId: "room_13",
        targetSpawnKey: "from_west",
      },
    ],
  },
  room_13: {
    roomId: "room_13",
    regionId: "other_world",
    order: 13,
    title: "13 • THE OTHER WORLD",
    worldWidth: 3200,
    worldHeight: 980,
    pitThresholdY: 950,
    isShelter: true,
    spawns: {
      default: { spawnA: { x: 210, y: 760 }, spawnB: { x: 280, y: 760 } },
      from_west: { spawnA: { x: 210, y: 760 }, spawnB: { x: 280, y: 760 } },
    },
    plates: [],
    door: null,
    crystal: { x: 2240, y: 560, interactRadius: 110 },
    levers: [],
    shortcutWalls: [],
    enemies: [],
    listener: null,
    npc: null,
    waterZones: [],
    metalZones: [],
    hideZones: [],
    hazards: [],
    checkpoints: [
      {
        id: "room_13_cp1",
        x: 1920,
        y: 560,
        spawnA: { x: 1895, y: 560 },
        spawnB: { x: 1955, y: 560 },
      },
    ],
    secretPaths: [],
    transitions: [
      {
        id: "back_portal",
        x: 110,
        y: 620,
        width: 72,
        height: 140,
        requiresDoor: false,
        direction: "west",
        targetRoomId: "room_12",
        targetSpawnKey: "from_east",
      },
    ],
  },
};

export function getRoomBlueprint(roomId: string): ServerRoomBlueprint {
  return WORLD_ROOMS[roomId] ?? WORLD_ROOMS.room_01;
}
