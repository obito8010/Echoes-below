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
  regionId: string;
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

  // Upper seal platform + approach step
  colliders.push(
    { left: 340, top: 670, width: 145, height: 38, mossyTop: true, cracked: true },
    {
      left: opts.plateAX - 110,
      top: opts.plateAY + 18,
      width: 220,
      height: 40,
      mossyTop: true,
      cracked: true,
    }
  );

  const climbX = opts.plateAX - 158;
  const climbTop = opts.plateAY + 18;
  const climbZones = [
    { x: climbX, y: climbTop - 32, width: 44, height: 760 - (climbTop - 32) },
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
    levers: [],
    shortcutWalls: [],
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
    colliders: [
      { left: 0, top: 120, width: 56, height: 640, cracked: true },
      { left: 3144, top: 120, width: 56, height: 640, cracked: true },
      // Shortened ceiling wall leaving upper shortcut bypass (390..540) guarded by r1_upper_shortcut
      { left: 2536, top: 120, width: 48, height: 270, cracked: true },
      { left: 0, top: 760, width: 660, height: 200, mossyTop: true, cracked: true },
      { left: 660, top: 830, width: 320, height: 130, cracked: true },
      { left: 980, top: 760, width: 300, height: 200, mossyTop: true, cracked: true },
      { left: 1280, top: 780, width: 520, height: 180, mossyTop: true, cracked: true },
      { left: 1180, top: 680, width: 150, height: 40, mossyTop: true, cracked: true },
      { left: 1390, top: 590, width: 170, height: 40, mossyTop: true, cracked: true },
      { left: 1620, top: 510, width: 190, height: 42, mossyTop: true, cracked: true },
      // High ledges framing upper shortcut loop over the Sealed Ancient Door
      { left: 2150, top: 525, width: 150, height: 34, mossyTop: true, cracked: true },
      { left: 2370, top: 470, width: 145, height: 32, mossyTop: true, cracked: true },
      { left: 2610, top: 510, width: 180, height: 32, mossyTop: true, cracked: true },
      { left: 2680, top: 635, width: 130, height: 32, mossyTop: true, cracked: true },
      { left: 1800, top: 760, width: 1400, height: 200, mossyTop: true, cracked: true },
      { left: 1860, top: 580, width: 220, height: 40, mossyTop: true, cracked: true },
    ],
    climbZones: [
      { x: 1814, y: 548, width: 44, height: 212 },
      { x: 1735, y: 198, width: 42, height: 312 },
    ],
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
    levers: [],
    shortcutWalls: [
      {
        id: "r1_upper_shortcut",
        x: 2560,
        y: 390,
        width: 48,
        height: 150,
        flagId: "shortcut_awakening_loft",
        kind: "root_barrier",
        openFromSide: "right",
      },
    ],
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
    colliders: [
      { left: 0, top: 120, width: 52, height: 640, cracked: true },
      { left: 2348, top: 120, width: 52, height: 640, cracked: true },
      { left: 1632, top: 120, width: 48, height: 420, cracked: true },
      // West entrance platform, Drop-Down Pit walls (gap 340..460), and safe catch floor inside south_drop_shaft
      { left: 0, top: 760, width: 340, height: 360, mossyTop: true, cracked: false },
      { left: 340, top: 1055, width: 120, height: 65, mossyTop: false, cracked: true },
      { left: 460, top: 760, width: 1940, height: 360, mossyTop: true, cracked: false },
      // Upper maintenance loft split cleanly around ladder hatch (625..697) & hidden vent shelf
      { left: 185, top: 540, width: 440, height: 32, mossyTop: false, cracked: true },
      { left: 697, top: 540, width: 213, height: 32, mossyTop: false, cracked: true },
      { left: 498, top: 240, width: 44, height: 180, cracked: true },
      // Ruined crawl-duct lintel guarding upper vent cache (36px crawl gap: y 504..540)
      { left: 330, top: 420, width: 86, height: 84, cracked: true },
      // Stepping stone up from west floor toward upper cache
      { left: 130, top: 650, width: 115, height: 28, cracked: true },
      // East balcony & approach step connecting back into The Overgrowth canopy loop
      { left: 1920, top: 620, width: 110, height: 28, cracked: true },
      { left: 2040, top: 495, width: 308, height: 34, mossyTop: true, cracked: true },
    ],
    climbZones: [{ x: 640, y: 508, width: 42, height: 252 }],
    waterZones: [],
    metalZones: [],
    hideZones: [],
    plates: [],
    door: null,
    crystal: null,
    levers: [
      { id: "r2_east_lever", x: 1480, y: 760, flagId: "lever_shelter_east" },
    ],
    shortcutWalls: [
      {
        id: "r2_east_gate",
        x: 1656,
        y: 540,
        width: 48,
        height: 220,
        flagId: "lever_shelter_east",
        kind: "gate",
        openFromSide: "any",
      },
      {
        id: "r2_west_shortcut_wall",
        x: 520,
        y: 420,
        width: 44,
        height: 120,
        flagId: "shortcut_shelter_vent",
        kind: "breakable",
        openFromSide: "right",
      },
    ],
    enemies: [],
    listener: null,
    npc: { id: "r2_caretaker", name: "The Caretaker", x: 1050, y: 760 },
    hazards: [],
    checkpoints: [{ id: "room_02_cp1", x: 920, y: 760 }],
    secretPaths: [{ id: "r2_crawl_cache", x: 220, y: 435, width: 95, height: 105 }],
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
    colliders: [
      { left: 0, top: 120, width: 52, height: 640, cracked: true },
      { left: 2348, top: 120, width: 52, height: 640, cracked: true },
      { left: 1632, top: 120, width: 48, height: 420, cracked: true },
      { left: 0, top: 760, width: 2400, height: 200, mossyTop: true, cracked: true },
      { left: 380, top: 670, width: 160, height: 38, mossyTop: true, cracked: true },
      { left: 610, top: 550, width: 260, height: 40, mossyTop: true, cracked: true },
      { left: 960, top: 500, width: 240, height: 36, mossyTop: true, cracked: true },
    ],
    climbZones: [{ x: 564, y: 518, width: 44, height: 242 }],
    waterZones: [],
    metalZones: [{ x: 1080, y: 742, width: 180, height: 24 }],
    hideZones: [
      { x: 930, y: 660, width: 80, height: 100 },
      { x: 1320, y: 660, width: 80, height: 100 },
    ],
    plates: [],
    door: null,
    crystal: { x: 1450, y: 760 },
    levers: [],
    shortcutWalls: [
      {
        id: "r3_passage_barrier",
        x: 1656,
        y: 540,
        width: 48,
        height: 220,
        flagId: "shortcut_passage_east",
        kind: "breakable",
        openFromSide: "any",
      },
    ],
    enemies: [{ id: "r3_sentinel_1", startX: 1510, y: 710 }],
    listener: { id: "room_03_listener", startX: 1380, y: 760 },
    hazards: [{ id: "r3_thorns_1", kind: "thorns", x: 960, y: 742, width: 120, height: 20 }],
    checkpoints: [{ id: "room_03_cp1", x: 520, y: 760 }],
    secretPaths: [{ id: "r3_canopy_secret", x: 1020, y: 380, width: 140, height: 120 }],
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
    audio: { trackId: "roots", droneHz: 65.4, harmonyHz: 98.0, ambientKind: "roots" },
    theme: { topColor: 0x05090c, bottomColor: 0x112224, accentColor: 0x5eead4, stoneFill: 0x132226, stoneStroke: 0x355c5e },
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
    colliders: [
      { left: 0, top: 120, width: 52, height: 640, cracked: true },
      { left: 2748, top: 120, width: 52, height: 640, cracked: true },
      // Left ceiling wall above r4_shelter_root_wall (centered 438) & right divider above r4_east_gate (centered 2080)
      { left: 416, top: 120, width: 44, height: 180, cracked: true },
      { left: 2056, top: 120, width: 48, height: 420, cracked: true },
      // Main floor & central acid basin
      { left: 0, top: 760, width: 900, height: 220, mossyTop: true, cracked: true },
      { left: 900, top: 830, width: 240, height: 150, cracked: true },
      { left: 1140, top: 760, width: 1660, height: 220, mossyTop: true, cracked: true },
      // Tiered living-root canopy bridges & shelter-loop upper branch
      { left: 660, top: 645, width: 170, height: 34, mossyTop: true, cracked: true },
      { left: 930, top: 560, width: 240, height: 34, mossyTop: true, cracked: true },
      { left: 1320, top: 530, width: 260, height: 34, mossyTop: true, cracked: true },
      { left: 1700, top: 530, width: 190, height: 34, mossyTop: true, cracked: true },
      { left: 120, top: 440, width: 660, height: 34, mossyTop: true, cracked: true },
    ],
    climbZones: [
      { x: 612, y: 613, width: 44, height: 147 },
      { x: 1584, y: 498, width: 44, height: 262 },
    ],
    waterZones: [{ x: 900, y: 760, width: 240, height: 70 }],
    metalZones: [{ x: 1220, y: 742, width: 180, height: 24 }],
    hideZones: [
      { x: 800, y: 660, width: 80, height: 100 },
      { x: 1300, y: 660, width: 80, height: 100 },
    ],
    plates: [],
    door: null,
    crystal: { x: 1460, y: 760 },
    levers: [
      { id: "r4_canopy_lever", x: 1450, y: 530, flagId: "lever_overgrowth_east" },
    ],
    shortcutWalls: [
      {
        id: "r4_shelter_root_wall",
        x: 438,
        y: 300,
        width: 44,
        height: 140,
        flagId: "shortcut_overgrowth_to_shelter",
        kind: "root_barrier",
        openFromSide: "right",
      },
      {
        id: "r4_east_gate",
        x: 2080,
        y: 540,
        width: 48,
        height: 220,
        flagId: "lever_overgrowth_east",
        kind: "gate",
        openFromSide: "any",
      },
    ],
    enemies: [{ id: "r4_sentinel_1", startX: 1690, y: 710 }],
    listener: { id: "room_04_listener", startX: 1620, y: 760 },
    hazards: [{ id: "r4_acid_1", kind: "acid_pool", x: 940, y: 814, width: 160, height: 22 }],
    checkpoints: [{ id: "room_04_cp1", x: 420, y: 760 }],
    secretPaths: [{ id: "r4_secret_bloom", x: 1740, y: 410, width: 110, height: 120 }],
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
    audio: { trackId: "overgrowth", droneHz: 77.8, harmonyHz: 116.5, ambientKind: "roots" },
    theme: { topColor: 0x030a0b, bottomColor: 0x0c2824, accentColor: 0x34d399, stoneFill: 0x102421, stoneStroke: 0x2e6157 },
  },
  room_05: makeStandardBlueprint({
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
      { id: "r5_sentinel_1", startX: 980, y: 710 },
      { id: "r5_sentinel_2", startX: 1500, y: 710 },
    ],
    audio: { trackId: "fungal", droneHz: 69.3, harmonyHz: 103.8, ambientKind: "roots" },
    theme: { topColor: 0x04090c, bottomColor: 0x0c2426, accentColor: 0x2dd4bf, stoneFill: 0x102225, stoneStroke: 0x2d5b5e },
  }),
  room_06: makeStandardBlueprint({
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
    enemies: [{ id: "r6_sentinel_1", startX: 1510, y: 710 }],
    hazards: [{ id: "r6_thorns_1", kind: "thorns", x: 930, y: 742, width: 130, height: 20 }],
    audio: { trackId: "reliquary", droneHz: 61.7, harmonyHz: 92.5, ambientKind: "sanctuary" },
    theme: { topColor: 0x05080d, bottomColor: 0x111f2b, accentColor: 0x7dd3fc, stoneFill: 0x131e28, stoneStroke: 0x355066 },
  }),
  room_07: makeStandardBlueprint({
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
    hasBasin: true,
    enemies: [{ id: "r7_sentinel_1", startX: 1510, y: 710 }],
    hazards: [{ id: "r7_acid_1", kind: "acid_pool", x: 840, y: 814, width: 160, height: 22 }],
    audio: { trackId: "chasm", droneHz: 58.3, harmonyHz: 87.3, ambientKind: "abyss" },
    theme: { topColor: 0x03060a, bottomColor: 0x0b1722, accentColor: 0x67e8f9, stoneFill: 0x0f1a23, stoneStroke: 0x2b4559 },
  }),
  room_08: makeStandardBlueprint({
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
    hasBasin: true,
    enemies: [{ id: "r8_sentinel_1", startX: 1490, y: 710 }],
    audio: { trackId: "vault", droneHz: 55.0, harmonyHz: 82.4, ambientKind: "water" },
    theme: { topColor: 0x02070c, bottomColor: 0x091f2a, accentColor: 0x38bdf8, stoneFill: 0x0e1d26, stoneStroke: 0x2a4f63 },
  }),
  room_09: makeStandardBlueprint({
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
      { id: "r9_sentinel_1", startX: 980, y: 710 },
      { id: "r9_sentinel_2", startX: 1510, y: 710 },
    ],
    secretPaths: [{ id: "r9_secret_niche", x: 1850, y: 580, width: 110, height: 120 }],
    audio: { trackId: "sanctum", droneHz: 51.9, harmonyHz: 77.8, ambientKind: "roots" },
    theme: { topColor: 0x04070b, bottomColor: 0x0f1e22, accentColor: 0x5eead4, stoneFill: 0x111f22, stoneStroke: 0x33575b },
  }),
  room_10: makeStandardBlueprint({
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
    enemies: [{ id: "r10_sentinel_1", startX: 1500, y: 710 }],
    hazards: [{ id: "r10_thorns_1", kind: "thorns", x: 920, y: 742, width: 140, height: 20 }],
    audio: { trackId: "heart", droneHz: 49.0, harmonyHz: 98.0, ambientKind: "abyss" },
    theme: { topColor: 0x030509, bottomColor: 0x111d28, accentColor: 0x67e8f9, stoneFill: 0x121d27, stoneStroke: 0x3b637a },
  }),
  room_11: makeStandardBlueprint({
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
    audio: { trackId: "heart", droneHz: 49.0, harmonyHz: 98.0, ambientKind: "abyss" },
    theme: { topColor: 0x030509, bottomColor: 0x111d28, accentColor: 0x67e8f9, stoneFill: 0x121d27, stoneStroke: 0x3b637a },
  }),
};

export function getClientRoomBlueprint(roomId: string): RoomBlueprint {
  return WORLD_BLUEPRINTS[roomId] ?? WORLD_BLUEPRINTS.room_01;
}
