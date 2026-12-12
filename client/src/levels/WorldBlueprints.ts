import type {
  ColliderBlockSpec,
  LevelEnemySpawnSpec,
  LevelHazardSpec,
  LevelSecretSpec,
  LevelTransitionSpec,
  RoomAudioConfig,
  RoomBlueprint,
  RoomThemeConfig,
} from "./LevelTypes";

function makeStandardBlueprint(opts: {
  roomId: string;
  order: number;
  title: string;
  prevRoomId?: string;
  nextRoomId?: string;
  secretTransition?: LevelTransitionSpec;
  plateAX: number;
  plateAY: number;
  plateBX: number;
  plateBY: number;
  doorX: number;
  crystalX: number;
  enemies: LevelEnemySpawnSpec[];
  hazards?: LevelHazardSpec[];
  secretPaths?: LevelSecretSpec[];
  hasBasin?: boolean;
  audio: RoomAudioConfig;
  theme: RoomThemeConfig;
}): RoomBlueprint {
  const colliders: ColliderBlockSpec[] = [
    { left: 0, top: 120, width: 52, height: 640, cracked: true },
    { left: 2348, top: 120, width: 52, height: 640, cracked: true },
    { left: opts.doorX - 24, top: 120, width: 48, height: 420, cracked: true },
  ];

  const waterZones = opts.hasBasin
    ? [{ x: 820, y: 760, width: 240, height: 70 }]
    : [];

  if (opts.hasBasin) {
    colliders.push(
      { left: 0, top: 760, width: 820, height: 200, mossyTop: true, cracked: true },
      { left: 820, top: 830, width: 240, height: 130, cracked: true },
      { left: 1060, top: 760, width: 1340, height: 200, mossyTop: true, cracked: true }
    );
  } else {
    colliders.push({
      left: 0,
      top: 760,
      width: 2400,
      height: 200,
      mossyTop: true,
      cracked: true,
    });
  }

  // Upper seal platform + approach steps
  colliders.push(
    { left: 380, top: 670, width: 160, height: 38, mossyTop: true, cracked: true },
    {
      left: opts.plateAX - 110,
      top: opts.plateAY + 18,
      width: 220,
      height: 40,
      mossyTop: true,
      cracked: true,
    }
  );

  const climbX = opts.plateAX - 100;
  const climbTop = opts.plateAY + 18;
  const climbZones = [
    { x: climbX, y: climbTop, width: 42, height: 760 - climbTop },
  ];

  const transitions: LevelTransitionSpec[] = [];
  if (opts.prevRoomId) {
    transitions.push({
      id: "back_portal",
      x: 110,
      y: 620,
      width: 72,
      height: 140,
      requiresDoor: false,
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
      targetRoomId: opts.nextRoomId,
      targetSpawnKey: "from_west",
    });
  }
  if (opts.secretTransition) {
    transitions.push(opts.secretTransition);
  }

  return {
    roomId: opts.roomId,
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
    colliders,
    climbZones,
    waterZones,
    metalZones: [{ x: 1080, y: 742, width: 180, height: 24 }],
    hideZones: [
      { x: 930, y: 660, width: 80, height: 100 },
      { x: 1320, y: 660, width: 80, height: 100 },
    ],
    plates: [
      { id: "plate_a", x: opts.plateAX, y: opts.plateAY, width: 88, height: 18 },
      { id: "plate_b", x: opts.plateBX, y: opts.plateBY, width: 88, height: 18 },
    ],
    door: { x: opts.doorX, y: 540, width: 48, height: 220 },
    crystal: { x: opts.crystalX, y: 760 },
    enemies: opts.enemies,
    listener: {
      id: `${opts.roomId}_listener`,
      startX: 1380,
      y: 760,
    },
    hazards: opts.hazards ?? [],
    checkpoints: [{ id: `${opts.roomId}_cp1`, x: 520, y: 760 }],
    secretPaths: opts.secretPaths ?? [],
    transitions,
    audio: opts.audio,
    theme: opts.theme,
  };
}

export const WORLD_BLUEPRINTS: Record<string, RoomBlueprint> = {
  room_01: {
    roomId: "room_01",
    order: 1,
    title: "01 • THE AWAKENING",
    worldWidth: 3200,
    worldHeight: 960,
    pitThresholdY: 930,
    spawns: {
      default: { spawnA: { x: 190, y: 760 }, spawnB: { x: 265, y: 760 } },
      from_west: { spawnA: { x: 190, y: 760 }, spawnB: { x: 265, y: 760 } },
      from_east: { spawnA: { x: 2740, y: 760 }, spawnB: { x: 2810, y: 760 } },
    },
    colliders: [
      { left: 0, top: 120, width: 56, height: 640, cracked: true },
      { left: 3144, top: 120, width: 56, height: 640, cracked: true },
      { left: 2536, top: 120, width: 48, height: 420, cracked: true },
      { left: 0, top: 760, width: 660, height: 200, mossyTop: true, cracked: true },
      { left: 660, top: 830, width: 320, height: 130, cracked: true },
      { left: 980, top: 760, width: 300, height: 200, mossyTop: true, cracked: true },
      { left: 1280, top: 780, width: 520, height: 180, mossyTop: true, cracked: true },
      { left: 1180, top: 680, width: 150, height: 40, mossyTop: true, cracked: true },
      { left: 1390, top: 590, width: 170, height: 40, mossyTop: true, cracked: true },
      { left: 1620, top: 510, width: 190, height: 42, mossyTop: true, cracked: true },
      { left: 1800, top: 760, width: 1400, height: 200, mossyTop: true, cracked: true },
      { left: 1860, top: 580, width: 220, height: 40, mossyTop: true, cracked: true },
    ],
    climbZones: [{ x: 1865, y: 580, width: 42, height: 180 }],
    waterZones: [{ x: 660, y: 760, width: 320, height: 70 }],
    metalZones: [{ x: 2020, y: 742, width: 210, height: 26 }],
    hideZones: [
      { x: 1820, y: 660, width: 85, height: 100 },
      { x: 2335, y: 660, width: 85, height: 100 },
    ],
    plates: [
      { id: "plate_a", x: 1970, y: 562, width: 88, height: 18 },
      { id: "plate_b", x: 2140, y: 742, width: 88, height: 18 },
    ],
    door: { x: 2560, y: 540, width: 48, height: 220 },
    crystal: { x: 2295, y: 760 },
    enemies: [{ id: "r1_sentinel_1", startX: 2380, y: 710 }],
    listener: { id: "r1_listener", startX: 2360, y: 760 },
    hazards: [],
    checkpoints: [{ id: "r1_cp1", x: 1050, y: 760 }],
    secretPaths: [{ id: "r1_alcove", x: 120, y: 580, width: 85, height: 120 }],
    transitions: [
      {
        id: "exit_portal",
        x: 2940,
        y: 620,
        width: 96,
        height: 140,
        requiresDoor: true,
        targetRoomId: "room_02",
        targetSpawnKey: "from_west",
      },
    ],
    audio: { trackId: "awakening", droneHz: 73.4, harmonyHz: 110, ambientKind: "sanctuary" },
    theme: {
      topColor: 0x03070b,
      bottomColor: 0x0b1d24,
      accentColor: 0x5eead4,
      stoneFill: 0x101d24,
      stoneStroke: 0x2c4c59,
      useAwakeningArt: true,
    },
  },
  room_02: {
    roomId: "room_02",
    order: 2,
    title: "02 • THE SHELTER",
    worldWidth: 2400,
    worldHeight: 960,
    pitThresholdY: 930,
    spawns: {
      default: { spawnA: { x: 210, y: 760 }, spawnB: { x: 280, y: 760 } },
      from_west: { spawnA: { x: 210, y: 760 }, spawnB: { x: 280, y: 760 } },
      from_east: { spawnA: { x: 1840, y: 760 }, spawnB: { x: 1910, y: 760 } },
    },
    colliders: [
      { left: 0, top: 120, width: 52, height: 640, cracked: true },
      { left: 2348, top: 120, width: 52, height: 640, cracked: true },
      { left: 1656, top: 120, width: 48, height: 420, cracked: true },
      // Continuous calm sanctuary stone floor
      { left: 0, top: 760, width: 2400, height: 200, mossyTop: true, cracked: false },
      // Upper maintenance catwalk for Plate A
      { left: 620, top: 610, width: 290, height: 32, mossyTop: false, cracked: true },
      // Stepping stone and hidden upper crawl cache ledge
      { left: 410, top: 685, width: 110, height: 28, cracked: true },
      { left: 185, top: 615, width: 170, height: 28, cracked: true },
    ],
    climbZones: [{ x: 640, y: 610, width: 42, height: 150 }],
    waterZones: [],
    metalZones: [],
    hideZones: [],
    plates: [
      { id: "plate_a", x: 740, y: 592, width: 88, height: 18 },
      { id: "plate_b", x: 1320, y: 742, width: 88, height: 18 },
    ],
    door: { x: 1680, y: 540, width: 48, height: 220 },
    crystal: { x: 1520, y: 760 },
    enemies: [],
    listener: null,
    npc: { id: "r2_caretaker", name: "The Caretaker", x: 1050, y: 760 },
    hazards: [],
    checkpoints: [{ id: "room_02_cp1", x: 920, y: 760 }],
    secretPaths: [{ id: "r2_crawl_cache", x: 220, y: 510, width: 95, height: 105 }],
    transitions: [
      {
        id: "back_portal",
        x: 110,
        y: 620,
        width: 72,
        height: 140,
        requiresDoor: false,
        targetRoomId: "room_01",
        targetSpawnKey: "from_east",
      },
      {
        id: "exit_portal",
        x: 2140,
        y: 620,
        width: 96,
        height: 140,
        requiresDoor: true,
        targetRoomId: "room_03",
        targetSpawnKey: "from_west",
      },
    ],
    audio: { trackId: "shelter", droneHz: 98, harmonyHz: 146.8, ambientKind: "shelter" },
    theme: {
      topColor: 0x060c12,
      bottomColor: 0x102029,
      accentColor: 0xfbbf24,
      stoneFill: 0x132028,
      stoneStroke: 0x2f4d59,
      artStyle: "shelter",
    },
  },
  room_03: makeStandardBlueprint({
    roomId: "room_03",
    order: 3,
    title: "03 • PALE ROOT HOLLOW",
    prevRoomId: "room_02",
    nextRoomId: "room_04",
    secretTransition: {
      id: "r3_secret_exit",
      x: 1080,
      y: 390,
      width: 72,
      height: 110,
      requiresDoor: false,
      targetRoomId: "room_05",
      targetSpawnKey: "from_secret",
    },
    plateAX: 720,
    plateAY: 532,
    plateBX: 1240,
    plateBY: 742,
    doorX: 1680,
    crystalX: 1450,
    enemies: [{ id: "r3_sentinel_1", startX: 1510, y: 710 }],
    hazards: [{ id: "r3_thorns_1", kind: "thorns", x: 960, y: 742, width: 120, height: 20 }],
    secretPaths: [{ id: "r3_canopy_secret", x: 1020, y: 380, width: 140, height: 120 }],
    audio: { trackId: "roots", droneHz: 65.4, harmonyHz: 98.0, ambientKind: "roots" },
    theme: { topColor: 0x05090c, bottomColor: 0x112224, accentColor: 0x5eead4, stoneFill: 0x132226, stoneStroke: 0x355c5e },
  }),
  room_04: makeStandardBlueprint({
    roomId: "room_04",
    order: 4,
    title: "04 • WEEPING AQUEDUCT",
    prevRoomId: "room_03",
    nextRoomId: "room_05",
    plateAX: 680,
    plateAY: 612,
    plateBX: 1180,
    plateBY: 742,
    doorX: 1660,
    crystalX: 1440,
    hasBasin: true,
    enemies: [{ id: "r4_sentinel_1", startX: 1490, y: 710 }],
    hazards: [{ id: "r4_acid_1", kind: "acid_pool", x: 840, y: 814, width: 160, height: 22 }],
    audio: { trackId: "aqueduct", droneHz: 77.8, harmonyHz: 116.5, ambientKind: "water" },
    theme: { topColor: 0x03080e, bottomColor: 0x0b2330, accentColor: 0x38bdf8, stoneFill: 0x0f1f29, stoneStroke: 0x2d546a },
  }),
  room_05: makeStandardBlueprint({
    roomId: "room_05",
    order: 5,
    title: "05 • FUNGAL TERRACE",
    prevRoomId: "room_04",
    nextRoomId: "room_06",
    plateAX: 660,
    plateAY: 572,
    plateBX: 1200,
    plateBY: 742,
    doorX: 1680,
    crystalX: 1420,
    enemies: [
      { id: "r5_sentinel_1", startX: 980, y: 710 },
      { id: "r5_sentinel_2", startX: 1500, y: 710 },
    ],
    audio: { trackId: "fungal", droneHz: 69.3, harmonyHz: 103.8, ambientKind: "roots" },
    theme: { topColor: 0x04090c, bottomColor: 0x0c2426, accentColor: 0x2dd4bf, stoneFill: 0x102225, stoneStroke: 0x2d5b5e },
  }),
  room_06: makeStandardBlueprint({
    roomId: "room_06",
    order: 6,
    title: "06 • SHATTERED RELIQUARY",
    prevRoomId: "room_05",
    nextRoomId: "room_07",
    plateAX: 700,
    plateAY: 612,
    plateBX: 1210,
    plateBY: 742,
    doorX: 1680,
    crystalX: 1460,
    enemies: [{ id: "r6_sentinel_1", startX: 1510, y: 710 }],
    hazards: [{ id: "r6_thorns_1", kind: "thorns", x: 930, y: 742, width: 130, height: 20 }],
    audio: { trackId: "reliquary", droneHz: 61.7, harmonyHz: 92.5, ambientKind: "sanctuary" },
    theme: { topColor: 0x05080d, bottomColor: 0x111f2b, accentColor: 0x7dd3fc, stoneFill: 0x131e28, stoneStroke: 0x355066 },
  }),
  room_07: makeStandardBlueprint({
    roomId: "room_07",
    order: 7,
    title: "07 • WHISPERING CHASM",
    prevRoomId: "room_06",
    nextRoomId: "room_08",
    plateAX: 670,
    plateAY: 572,
    plateBX: 1220,
    plateBY: 742,
    doorX: 1680,
    crystalX: 1450,
    hasBasin: true,
    enemies: [{ id: "r7_sentinel_1", startX: 1510, y: 710 }],
    hazards: [{ id: "r7_acid_1", kind: "acid_pool", x: 840, y: 814, width: 160, height: 22 }],
    audio: { trackId: "chasm", droneHz: 58.3, harmonyHz: 87.3, ambientKind: "abyss" },
    theme: { topColor: 0x03060a, bottomColor: 0x0b1722, accentColor: 0x67e8f9, stoneFill: 0x0f1a23, stoneStroke: 0x2b4559 },
  }),
  room_08: makeStandardBlueprint({
    roomId: "room_08",
    order: 8,
    title: "08 • FLOODED VAULT",
    prevRoomId: "room_07",
    nextRoomId: "room_09",
    plateAX: 650,
    plateAY: 612,
    plateBX: 1190,
    plateBY: 742,
    doorX: 1660,
    crystalX: 1430,
    hasBasin: true,
    enemies: [{ id: "r8_sentinel_1", startX: 1490, y: 710 }],
    audio: { trackId: "vault", droneHz: 55.0, harmonyHz: 82.4, ambientKind: "water" },
    theme: { topColor: 0x02070c, bottomColor: 0x091f2a, accentColor: 0x38bdf8, stoneFill: 0x0e1d26, stoneStroke: 0x2a4f63 },
  }),
  room_09: makeStandardBlueprint({
    roomId: "room_09",
    order: 9,
    title: "09 • ROOTBOUND SANCTUM",
    prevRoomId: "room_08",
    nextRoomId: "room_10",
    plateAX: 690,
    plateAY: 552,
    plateBX: 1220,
    plateBY: 742,
    doorX: 1680,
    crystalX: 1450,
    enemies: [
      { id: "r9_sentinel_1", startX: 980, y: 710 },
      { id: "r9_sentinel_2", startX: 1510, y: 710 },
    ],
    secretPaths: [{ id: "r9_secret_niche", x: 1850, y: 580, width: 110, height: 120 }],
    audio: { trackId: "sanctum", droneHz: 51.9, harmonyHz: 77.8, ambientKind: "roots" },
    theme: { topColor: 0x04070b, bottomColor: 0x0f1e22, accentColor: 0x5eead4, stoneFill: 0x111f22, stoneStroke: 0x33575b },
  }),
  room_10: makeStandardBlueprint({
    roomId: "room_10",
    order: 10,
    title: "10 • THE HEART BELOW",
    prevRoomId: "room_09",
    plateAX: 660,
    plateAY: 592,
    plateBX: 1200,
    plateBY: 742,
    doorX: 1680,
    crystalX: 1440,
    enemies: [{ id: "r10_sentinel_1", startX: 1500, y: 710 }],
    hazards: [{ id: "r10_thorns_1", kind: "thorns", x: 920, y: 742, width: 140, height: 20 }],
    audio: { trackId: "heart", droneHz: 49.0, harmonyHz: 98.0, ambientKind: "abyss" },
    theme: { topColor: 0x030509, bottomColor: 0x111d28, accentColor: 0x67e8f9, stoneFill: 0x121d27, stoneStroke: 0x3b637a },
  }),
};

export function getClientRoomBlueprint(roomId: string): RoomBlueprint {
  return WORLD_BLUEPRINTS[roomId] ?? WORLD_BLUEPRINTS.room_01;
}
