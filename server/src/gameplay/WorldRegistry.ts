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

export type EnemySpawnDef = {
  id: string;
  startX: number;
  y: number;
  minX: number;
  maxX: number;
  speed: number;
  hitRadius: number;
};

export type HazardDef = {
  id: string;
  kind: "thorns" | "acid_pool";
  x: number;
  y: number;
  width: number;
  height: number;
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
};

export type ShortcutWallDef = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  interactRadius: number;
  flagId: string;
  kind: "breakable" | "gate" | "root_barrier";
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
  trainingTarget?: TrainingTargetDef | null;
  levers: LeverDef[];
  shortcutWalls: ShortcutWallDef[];
  enemies: EnemySpawnDef[];
  listener: ListenerSpawnConfig | null;
  npc?: NpcDef | null;
  waterZones: ZoneDef[];
  metalZones: ZoneDef[];
  hideZones: ZoneDef[];
  hazards: HazardDef[];
  checkpoints: CheckpointDef[];
  secretPaths: SecretPathDef[];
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
    pitThresholdY: 930,
    spawns: {
      default: { spawnA: { x: 190, y: 760 }, spawnB: { x: 265, y: 760 } },
      from_west: { spawnA: { x: 190, y: 760 }, spawnB: { x: 265, y: 760 } },
      from_east: { spawnA: { x: 2740, y: 760 }, spawnB: { x: 2810, y: 760 } },
      from_shaft_upper: { spawnA: { x: 1655, y: 510 }, spawnB: { x: 1755, y: 510 } },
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
    enemies: [
      {
        id: "r1_sentinel_1",
        startX: 2380,
        y: 710,
        minX: 2220,
        maxX: 2500,
        speed: 115,
        hitRadius: 34,
      },
    ],
    listener: {
      id: "r1_listener",
      startX: 2360,
      y: 760,
      minX: 1960,
      maxX: 2515,
      initialState: "sleeping",
    },
    waterZones: [{ x: 660, y: 760, width: 320, height: 70 }],
    metalZones: [{ x: 2020, y: 742, width: 210, height: 26 }],
    hideZones: [
      { x: 1820, y: 660, width: 85, height: 100 },
      { x: 2335, y: 660, width: 85, height: 100 },
    ],
    hazards: [],
    checkpoints: [
      {
        id: "r1_cp1",
        x: 1050,
        y: 760,
        spawnA: { x: 1030, y: 760 },
        spawnB: { x: 1085, y: 760 },
      },
    ],
    secretPaths: [
      { id: "r1_alcove", x: 120, y: 580, width: 85, height: 120 },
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
    worldWidth: 2400,
    worldHeight: 1120,
    pitThresholdY: 1100,
    isShelter: true,
    spawns: {
      default: { spawnA: { x: 190, y: 760 }, spawnB: { x: 255, y: 760 } },
      from_west: { spawnA: { x: 190, y: 760 }, spawnB: { x: 255, y: 760 } },
      from_shaft_below: { spawnA: { x: 740, y: 540 }, spawnB: { x: 820, y: 540 } },
      from_east: { spawnA: { x: 1840, y: 760 }, spawnB: { x: 1910, y: 760 } },
      from_overgrowth: { spawnA: { x: 2110, y: 495 }, spawnB: { x: 2175, y: 495 } },
    },
    plates: [],
    door: null,
    crystal: null,
    trainingTarget: { id: "r2_training_dummy", x: 1265, y: 760 },
    levers: [
      {
        id: "r2_east_lever",
        x: 1480,
        y: 760,
        interactRadius: 95,
        flagId: "lever_shelter_east",
        notice: "Rootbound Lock Released — Forgotten Exit Gate Unsealed!",
      },
    ],
    shortcutWalls: [
      {
        id: "r2_east_gate",
        x: 1656,
        y: 540,
        width: 48,
        height: 220,
        interactRadius: 0,
        flagId: "lever_shelter_east",
        kind: "gate",
        openFromSide: "any",
        notice: "Sanctuary East Gate Opened!",
      },
      {
        id: "r2_west_shortcut_wall",
        x: 520,
        y: 420,
        width: 44,
        height: 120,
        interactRadius: 98,
        flagId: "shortcut_shelter_vent",
        kind: "breakable",
        openFromSide: "right",
        notice: "Dormitory Timber Partition Broken — Cache Shortcut Opened!",
      },
    ],
    enemies: [],
    listener: null,
    npc: {
      id: "r2_caretaker",
      name: "The Caretaker",
      x: 1050,
      y: 760,
      interactRadius: 115,
      lines: [
        "Rest beneath these hollowed boughs, little wanderers. The Rootbound Hearth remembers every spark.",
        "Strike the woven husk in the workshop with your Echo Claw to test your reach and awaken Echo resonance.",
        "Follow the cistern root steps or climb the upper canopy — the ancient passages still weave back toward this sanctuary.",
      ],
    },
    waterZones: [{ x: 476, y: 782, width: 144, height: 70 }],
    metalZones: [],
    hideZones: [],
    hazards: [],
    checkpoints: [
      {
        id: "room_02_cp1",
        x: 920,
        y: 760,
        spawnA: { x: 880, y: 760 },
        spawnB: { x: 960, y: 760 },
      },
    ],
    secretPaths: [
      { id: "r2_crawl_cache", x: 220, y: 435, width: 95, height: 105 },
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
        targetRoomId: "room_01",
        targetSpawnKey: "from_east",
      },
      {
        id: "south_drop_shaft",
        x: 400,
        y: 955,
        width: 110,
        height: 115,
        requiresDoor: false,
        direction: "drop_down",
        targetRoomId: "room_01",
        targetSpawnKey: "from_shaft_upper",
      },
      {
        id: "exit_portal",
        x: 2140,
        y: 620,
        width: 96,
        height: 140,
        requiresDoor: false,
        requiredFlag: "lever_shelter_east",
        direction: "east",
        targetRoomId: "room_03",
        targetSpawnKey: "from_west",
      },
      {
        id: "shelter_overgrowth_arch",
        x: 2230,
        y: 355,
        width: 88,
        height: 140,
        requiresDoor: false,
        requiredFlag: "shortcut_overgrowth_to_shelter",
        direction: "east",
        targetRoomId: "room_04",
        targetSpawnKey: "from_shelter",
      },
    ],
  },
  room_03: {
    roomId: "room_03",
    regionId: "forgotten_passage",
    order: 3,
    title: "03 • THE FORGOTTEN PASSAGE",
    worldWidth: 2400,
    worldHeight: 960,
    pitThresholdY: 930,
    spawns: {
      default: { spawnA: { x: 210, y: 760 }, spawnB: { x: 280, y: 760 } },
      from_west: { spawnA: { x: 210, y: 760 }, spawnB: { x: 280, y: 760 } },
      from_east: { spawnA: { x: 1860, y: 760 }, spawnB: { x: 1930, y: 760 } },
      from_secret: { spawnA: { x: 380, y: 540 }, spawnB: { x: 450, y: 540 } },
    },
    plates: [],
    door: null,
    crystal: { x: 1450, y: 760, interactRadius: 95 },
    levers: [],
    shortcutWalls: [
      {
        id: "r3_passage_barrier",
        x: 1656,
        y: 540,
        width: 48,
        height: 220,
        interactRadius: 100,
        flagId: "shortcut_passage_east",
        kind: "breakable",
        openFromSide: "any",
        notice: "Weakened Root Wall Cleared — Passage to The Overgrowth Opened!",
      },
    ],
    enemies: [
      {
        id: "r3_sentinel_1",
        startX: 1510,
        y: 710,
        minX: 1340,
        maxX: 1630,
        speed: 140,
        hitRadius: 34,
      },
    ],
    listener: {
      id: "room_03_listener",
      startX: 1380,
      y: 760,
      minX: 1060,
      maxX: 1635,
      initialState: "sleeping",
    },
    waterZones: [],
    metalZones: [{ x: 1080, y: 742, width: 180, height: 24 }],
    hideZones: [
      { x: 930, y: 660, width: 80, height: 100 },
      { x: 1320, y: 660, width: 80, height: 100 },
    ],
    hazards: [
      { id: "r3_thorns_1", kind: "thorns", x: 960, y: 742, width: 120, height: 20 },
    ],
    checkpoints: [
      {
        id: "room_03_cp1",
        x: 520,
        y: 760,
        spawnA: { x: 500, y: 760 },
        spawnB: { x: 555, y: 760 },
      },
    ],
    secretPaths: [
      { id: "r3_canopy_secret", x: 1020, y: 380, width: 140, height: 120 },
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
        targetRoomId: "room_02",
        targetSpawnKey: "from_east",
      },
      {
        id: "exit_portal",
        x: 2140,
        y: 620,
        width: 96,
        height: 140,
        requiresDoor: false,
        requiredFlag: "shortcut_passage_east",
        direction: "east",
        targetRoomId: "room_04",
        targetSpawnKey: "from_west",
      },
      {
        id: "r3_secret_exit",
        x: 1080,
        y: 390,
        width: 72,
        height: 110,
        requiresDoor: false,
        direction: "secret",
        targetRoomId: "room_05",
        targetSpawnKey: "from_secret",
      },
    ],
  },
  room_04: {
    roomId: "room_04",
    regionId: "overgrowth",
    order: 4,
    title: "04 • THE OVERGROWTH",
    worldWidth: 2800,
    worldHeight: 980,
    pitThresholdY: 950,
    spawns: {
      default: { spawnA: { x: 210, y: 760 }, spawnB: { x: 280, y: 760 } },
      from_west: { spawnA: { x: 210, y: 760 }, spawnB: { x: 280, y: 760 } },
      from_shelter: { spawnA: { x: 295, y: 440 }, spawnB: { x: 355, y: 440 } },
      from_east: { spawnA: { x: 2260, y: 760 }, spawnB: { x: 2330, y: 760 } },
      from_secret: { spawnA: { x: 1740, y: 530 }, spawnB: { x: 1805, y: 530 } },
    },
    plates: [],
    door: null,
    crystal: { x: 1460, y: 760, interactRadius: 95 },
    levers: [
      {
        id: "r4_canopy_lever",
        x: 1450,
        y: 530,
        interactRadius: 95,
        flagId: "lever_overgrowth_east",
        notice: "Root Sluice Lever Pulled — East Path into The Broken Chasm Unsealed!",
      },
    ],
    shortcutWalls: [
      {
        id: "r4_shelter_root_wall",
        x: 438,
        y: 300,
        width: 44,
        height: 140,
        interactRadius: 96,
        flagId: "shortcut_overgrowth_to_shelter",
        kind: "root_barrier",
        openFromSide: "right",
        notice: "Overgrowth Root Barrier Cleared — Canopy Loop Back to The Shelter Unlocked!",
      },
      {
        id: "r4_east_gate",
        x: 2080,
        y: 540,
        width: 48,
        height: 220,
        interactRadius: 0,
        flagId: "lever_overgrowth_east",
        kind: "gate",
        openFromSide: "any",
        notice: "Overgrowth Root Gate Unsealed!",
      },
    ],
    enemies: [
      {
        id: "r4_sentinel_1",
        startX: 1690,
        y: 710,
        minX: 1510,
        maxX: 1960,
        speed: 140,
        hitRadius: 34,
      },
    ],
    listener: {
      id: "room_04_listener",
      startX: 1620,
      y: 760,
      minX: 1200,
      maxX: 2020,
      initialState: "sleeping",
    },
    npc: null,
    waterZones: [{ x: 900, y: 760, width: 240, height: 70 }],
    metalZones: [{ x: 1220, y: 742, width: 180, height: 24 }],
    hideZones: [
      { x: 800, y: 660, width: 80, height: 100 },
      { x: 1300, y: 660, width: 80, height: 100 },
    ],
    hazards: [
      { id: "r4_acid_1", kind: "acid_pool", x: 940, y: 814, width: 160, height: 22 },
    ],
    checkpoints: [
      {
        id: "room_04_cp1",
        x: 420,
        y: 760,
        spawnA: { x: 395, y: 760 },
        spawnB: { x: 455, y: 760 },
      },
    ],
    secretPaths: [
      { id: "r4_secret_bloom", x: 1740, y: 410, width: 110, height: 120 },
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
        targetRoomId: "room_03",
        targetSpawnKey: "from_east",
      },
      {
        id: "back_to_shelter_portal",
        x: 200,
        y: 300,
        width: 88,
        height: 140,
        requiresDoor: false,
        requiredFlag: "shortcut_overgrowth_to_shelter",
        direction: "west",
        targetRoomId: "room_02",
        targetSpawnKey: "from_overgrowth",
      },
      {
        id: "exit_portal",
        x: 2560,
        y: 620,
        width: 96,
        height: 140,
        requiresDoor: false,
        requiredFlag: "lever_overgrowth_east",
        direction: "east",
        targetRoomId: "room_05",
        targetSpawnKey: "from_west",
      },
    ],
  },
  room_05: {
    roomId: "room_05",
    regionId: "broken_chasm",
    order: 5,
    title: "05 • THE BROKEN CHASM",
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
        id: "r5_bridge_lever",
        x: 1580,
        y: 760,
        interactRadius: 95,
        flagId: "lever_chasm_east",
        notice: "Chasm Counterweight Released — East Span to The Listener's Territory Open!",
      },
    ],
    shortcutWalls: [
      {
        id: "r5_east_gate",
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
        id: "r5_sentinel_1",
        startX: 1690,
        y: 710,
        minX: 1510,
        maxX: 1800,
        speed: 135,
        hitRadius: 34,
      },
    ],
    listener: {
      id: "room_05_listener",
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
        id: "room_05_cp1",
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
        targetRoomId: "room_04",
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
        targetRoomId: "room_06",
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
        targetRoomId: "room_07",
        targetSpawnKey: "from_chasm",
      },
    ],
  },
  room_06: {
    roomId: "room_06",
    regionId: "glowbug_nest",
    order: 6,
    title: "06 • THE GLOWBUG NEST",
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
        id: "r6_nest_lever",
        x: 1560,
        y: 520,
        interactRadius: 95,
        flagId: "lever_nest_east",
        notice: "Nest Biolumen Switch Pulled — Canopy Descent Unsealed!",
      },
    ],
    shortcutWalls: [
      {
        id: "r6_east_gate",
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
        id: "r6_sentinel_1",
        startX: 1420,
        y: 710,
        minX: 1260,
        maxX: 1620,
        speed: 145,
        hitRadius: 34,
      },
    ],
    listener: {
      id: "room_06_listener",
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
      { id: "r6_thorns_1", kind: "thorns", x: 930, y: 742, width: 130, height: 20 },
    ],
    checkpoints: [
      {
        id: "room_06_cp1",
        x: 520,
        y: 760,
        spawnA: { x: 495, y: 760 },
        spawnB: { x: 555, y: 760 },
      },
    ],
    secretPaths: [
      { id: "r6_secret_spore", x: 1140, y: 460, width: 110, height: 120 },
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
        targetRoomId: "room_05",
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
        targetRoomId: "room_07",
        targetSpawnKey: "from_nest",
      },
    ],
  },
  room_07: {
    roomId: "room_07",
    regionId: "listener_territory",
    order: 7,
    title: "07 • THE LISTENER'S TERRITORY",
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
        id: "r7_sentinel_1",
        startX: 1690,
        y: 710,
        minX: 1460,
        maxX: 1950,
        speed: 150,
        hitRadius: 34,
      },
    ],
    listener: {
      id: "room_07_listener",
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
      { id: "r7_acid_1", kind: "acid_pool", x: 1030, y: 814, width: 160, height: 22 },
    ],
    checkpoints: [
      {
        id: "room_07_cp1",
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
        targetRoomId: "room_05",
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
        targetRoomId: "room_06",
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
        targetRoomId: "room_08",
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
        targetRoomId: "room_09",
        targetSpawnKey: "from_territory",
      },
    ],
  },
  room_08: {
    roomId: "room_08",
    regionId: "flooded_chamber",
    order: 8,
    title: "08 • THE FLOODED CHAMBER",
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
        id: "r8_pump_lever",
        x: 1790,
        y: 760,
        interactRadius: 95,
        flagId: "lever_flooded_east",
        notice: "Floodgate Sluice Lever Pulled — Ascent to The Forgotten Shrine Open!",
      },
    ],
    shortcutWalls: [
      {
        id: "r8_east_gate",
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
        id: "r8_sentinel_1",
        startX: 1810,
        y: 710,
        minX: 1715,
        maxX: 1925,
        speed: 140,
        hitRadius: 34,
      },
    ],
    listener: {
      id: "room_08_listener",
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
      { id: "r8_shock_1", kind: "acid_pool", x: 1410, y: 832, width: 140, height: 18 },
    ],
    checkpoints: [
      {
        id: "room_08_cp1",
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
        targetRoomId: "room_07",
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
        targetRoomId: "room_09",
        targetSpawnKey: "from_west",
      },
    ],
  },
  room_09: {
    roomId: "room_09",
    regionId: "forgotten_shrine",
    order: 9,
    title: "09 • THE FORGOTTEN SHRINE",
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
        id: "r9_territory_shortcut",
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
        id: "r9_sentinel_1",
        startX: 1120,
        y: 710,
        minX: 980,
        maxX: 1310,
        speed: 150,
        hitRadius: 34,
      },
    ],
    listener: {
      id: "room_09_listener",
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
        id: "room_09_cp1",
        x: 520,
        y: 760,
        spawnA: { x: 495, y: 760 },
        spawnB: { x: 555, y: 760 },
      },
    ],
    secretPaths: [
      { id: "r9_secret_niche", x: 2040, y: 560, width: 110, height: 120 },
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
        targetRoomId: "room_08",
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
        targetRoomId: "room_07",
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
        targetRoomId: "room_10",
        targetSpawnKey: "from_west",
      },
    ],
  },
  room_10: {
    roomId: "room_10",
    regionId: "last_crossing",
    order: 10,
    title: "10 • THE LAST CROSSING",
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
        id: "r10_sentinel_1",
        startX: 1620,
        y: 710,
        minX: 1450,
        maxX: 1960,
        speed: 160,
        hitRadius: 34,
      },
    ],
    listener: {
      id: "room_10_listener",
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
      { id: "r10_thorns_1", kind: "thorns", x: 980, y: 702, width: 130, height: 20 },
    ],
    checkpoints: [
      {
        id: "room_10_cp1",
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
        targetRoomId: "room_09",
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
        targetRoomId: "room_11",
        targetSpawnKey: "from_west",
      },
    ],
  },
  room_11: {
    roomId: "room_11",
    regionId: "other_world",
    order: 11,
    title: "11 • THE OTHER WORLD",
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
        id: "room_11_cp1",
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
        targetRoomId: "room_10",
        targetSpawnKey: "from_east",
      },
    ],
  },
};

export function getRoomBlueprint(roomId: string): ServerRoomBlueprint {
  return WORLD_ROOMS[roomId] ?? WORLD_ROOMS.room_01;
}
