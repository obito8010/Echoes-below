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

function makeStandardRoom(opts: {
  roomId: string;
  regionId: WorldRegionId;
  order: number;
  title: string;
  prevRoomId?: string;
  nextRoomId?: string;
  secretTransition?: TransitionDef;
  plateAX: number;
  plateAY: number;
  plateBX: number;
  plateBY: number;
  doorX: number;
  crystalX: number;
  enemies: EnemySpawnDef[];
  listener?: ListenerSpawnConfig | null;
  waterZones?: ZoneDef[];
  metalZones?: ZoneDef[];
  hideZones?: ZoneDef[];
  hazards?: HazardDef[];
  checkpoints?: CheckpointDef[];
  secretPaths?: SecretPathDef[];
}): ServerRoomBlueprint {
  const transitions: TransitionDef[] = [];

  if (opts.prevRoomId) {
    transitions.push({
      id: "back_portal",
      x: 110,
      y: 620,
      width: 72,
      height: 140,
      requiresDoor: false,
      direction: "west",
      targetRoomId: opts.prevRoomId,
      targetSpawnKey: "from_east",
    });
  }

  if (opts.nextRoomId) {
    transitions.push({
      id: "exit_portal",
      x: 2140,
      y: 620,
      width: 96,
      height: 140,
      requiresDoor: true,
      direction: "east",
      targetRoomId: opts.nextRoomId,
      targetSpawnKey: "from_west",
    });
  }

  if (opts.secretTransition) {
    transitions.push(opts.secretTransition);
  }

  return {
    roomId: opts.roomId,
    regionId: opts.regionId,
    order: opts.order,
    title: opts.title,
    worldWidth: 2400,
    worldHeight: 960,
    pitThresholdY: 930,
    spawns: {
      default: { spawnA: { x: 210, y: 760 }, spawnB: { x: 280, y: 760 } },
      from_west: { spawnA: { x: 210, y: 760 }, spawnB: { x: 280, y: 760 } },
      from_east: {
        spawnA: { x: opts.doorX + 180, y: 760 },
        spawnB: { x: opts.doorX + 240, y: 760 },
      },
      from_secret: { spawnA: { x: 380, y: 540 }, spawnB: { x: 450, y: 540 } },
    },
    plates: [
      { id: "plate_a", x: opts.plateAX, y: opts.plateAY, width: 88, height: 18 },
      { id: "plate_b", x: opts.plateBX, y: opts.plateBY, width: 88, height: 18 },
    ],
    door: { x: opts.doorX, y: 540, width: 48, height: 220 },
    crystal: { x: opts.crystalX, y: 760, interactRadius: 95 },
    levers: [],
    shortcutWalls: [],
    enemies: opts.enemies,
    listener:
      opts.listener !== undefined
        ? opts.listener
        : {
            id: `${opts.roomId}_listener`,
            startX: 1380,
            y: 760,
            minX: 1060,
            maxX: opts.doorX - 45,
            initialState: opts.order % 2 === 0 ? "wandering" : "sleeping",
          },
    npc: null,
    waterZones: opts.waterZones ?? [],
    metalZones: opts.metalZones ?? [{ x: 1080, y: 742, width: 180, height: 24 }],
    hideZones: opts.hideZones ?? [
      { x: 930, y: 660, width: 80, height: 100 },
      { x: 1320, y: 660, width: 80, height: 100 },
    ],
    hazards: opts.hazards ?? [],
    checkpoints: opts.checkpoints ?? [
      {
        id: `${opts.roomId}_cp1`,
        x: 520,
        y: 760,
        spawnA: { x: 500, y: 760 },
        spawnB: { x: 555, y: 760 },
      },
    ],
    secretPaths: opts.secretPaths ?? [],
    transitions,
  };
}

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
    title: "02 • THE SHELTER",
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
    levers: [
      {
        id: "r2_east_lever",
        x: 1480,
        y: 760,
        interactRadius: 95,
        flagId: "lever_shelter_east",
        notice: "Bulkhead Lever Pulled — East Gate into The Forgotten Passage Unsealed!",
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
        notice: "East Maintenance Bulkhead Opened!",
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
        notice: "Upper Vent Grate Broken — Shortcut to Shelter Cache Opened!",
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
        "Rest beneath the amber lantern, little wanderers. This hearth remembers those who shelter here.",
        "Vertical shafts and old vents weave these ruins together — high roots above The Passage even loop back to our east balcony.",
        "Pull the copper bulkhead lever to the east when you are ready to step into The Forgotten Passage.",
      ],
    },
    waterZones: [],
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
  room_05: makeStandardRoom({
    roomId: "room_05",
    regionId: "broken_chasm",
    order: 5,
    title: "05 • THE BROKEN CHASM",
    prevRoomId: "room_04",
    nextRoomId: "room_06",
    plateAX: 660,
    plateAY: 572,
    plateBX: 1200,
    plateBY: 742,
    doorX: 1680,
    crystalX: 1420,
    enemies: [
      {
        id: "r5_sentinel_1",
        startX: 980,
        y: 710,
        minX: 820,
        maxX: 1120,
        speed: 130,
        hitRadius: 34,
      },
      {
        id: "r5_sentinel_2",
        startX: 1500,
        y: 710,
        minX: 1340,
        maxX: 1630,
        speed: 150,
        hitRadius: 34,
      },
    ],
  }),
  room_06: makeStandardRoom({
    roomId: "room_06",
    regionId: "glowbug_nest",
    order: 6,
    title: "06 • THE GLOWBUG NEST",
    prevRoomId: "room_05",
    nextRoomId: "room_07",
    plateAX: 700,
    plateAY: 612,
    plateBX: 1210,
    plateBY: 742,
    doorX: 1680,
    crystalX: 1460,
    enemies: [
      {
        id: "r6_sentinel_1",
        startX: 1510,
        y: 710,
        minX: 1320,
        maxX: 1630,
        speed: 155,
        hitRadius: 34,
      },
    ],
    hazards: [
      { id: "r6_thorns_1", kind: "thorns", x: 930, y: 742, width: 130, height: 20 },
    ],
  }),
  room_07: makeStandardRoom({
    roomId: "room_07",
    regionId: "listener_territory",
    order: 7,
    title: "07 • THE LISTENER'S TERRITORY",
    prevRoomId: "room_06",
    nextRoomId: "room_08",
    plateAX: 670,
    plateAY: 572,
    plateBX: 1220,
    plateBY: 742,
    doorX: 1680,
    crystalX: 1450,
    waterZones: [{ x: 820, y: 760, width: 240, height: 70 }],
    enemies: [
      {
        id: "r7_sentinel_1",
        startX: 1510,
        y: 710,
        minX: 1350,
        maxX: 1630,
        speed: 160,
        hitRadius: 34,
      },
    ],
    hazards: [
      { id: "r7_acid_1", kind: "acid_pool", x: 840, y: 814, width: 160, height: 22 },
    ],
  }),
  room_08: makeStandardRoom({
    roomId: "room_08",
    regionId: "flooded_chamber",
    order: 8,
    title: "08 • THE FLOODED CHAMBER",
    prevRoomId: "room_07",
    nextRoomId: "room_09",
    plateAX: 650,
    plateAY: 612,
    plateBX: 1190,
    plateBY: 742,
    doorX: 1660,
    crystalX: 1430,
    waterZones: [{ x: 820, y: 760, width: 240, height: 70 }],
    enemies: [
      {
        id: "r8_sentinel_1",
        startX: 1490,
        y: 710,
        minX: 1310,
        maxX: 1610,
        speed: 165,
        hitRadius: 34,
      },
    ],
  }),
  room_09: makeStandardRoom({
    roomId: "room_09",
    regionId: "forgotten_shrine",
    order: 9,
    title: "09 • THE FORGOTTEN SHRINE",
    prevRoomId: "room_08",
    nextRoomId: "room_10",
    plateAX: 690,
    plateAY: 552,
    plateBX: 1220,
    plateBY: 742,
    doorX: 1680,
    crystalX: 1450,
    enemies: [
      {
        id: "r9_sentinel_1",
        startX: 980,
        y: 710,
        minX: 830,
        maxX: 1120,
        speed: 155,
        hitRadius: 34,
      },
      {
        id: "r9_sentinel_2",
        startX: 1510,
        y: 710,
        minX: 1350,
        maxX: 1630,
        speed: 170,
        hitRadius: 34,
      },
    ],
    secretPaths: [
      { id: "r9_secret_niche", x: 1850, y: 580, width: 110, height: 120 },
    ],
  }),
  room_10: makeStandardRoom({
    roomId: "room_10",
    regionId: "last_crossing",
    order: 10,
    title: "10 • THE LAST CROSSING",
    prevRoomId: "room_09",
    nextRoomId: "room_11",
    plateAX: 660,
    plateAY: 592,
    plateBX: 1200,
    plateBY: 742,
    doorX: 1680,
    crystalX: 1440,
    enemies: [
      {
        id: "r10_sentinel_1",
        startX: 1500,
        y: 710,
        minX: 1330,
        maxX: 1630,
        speed: 175,
        hitRadius: 34,
      },
    ],
    hazards: [
      { id: "r10_thorns_1", kind: "thorns", x: 920, y: 742, width: 140, height: 20 },
    ],
  }),
  room_11: makeStandardRoom({
    roomId: "room_11",
    regionId: "other_world",
    order: 11,
    title: "11 • THE OTHER WORLD",
    prevRoomId: "room_10",
    plateAX: 660,
    plateAY: 592,
    plateBX: 1200,
    plateBY: 742,
    doorX: 1680,
    crystalX: 1440,
    enemies: [],
    listener: null,
  }),
};

export function getRoomBlueprint(roomId: string): ServerRoomBlueprint {
  return WORLD_ROOMS[roomId] ?? WORLD_ROOMS.room_01;
}
