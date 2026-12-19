import { WORLD_BLUEPRINTS } from "./WorldBlueprints";

export type WorldRegionId =
  | "awakening"
  | "shelter"
  | "forgotten_passage"
  | "overgrowth"
  | "drowned_archives"
  | "shattered_canopy"
  | "broken_chasm"
  | "glowbug_nest"
  | "listener_territory"
  | "flooded_chamber"
  | "forgotten_shrine"
  | "last_crossing"
  | "other_world";

export type WorldMapRegionNode = {
  regionId: WorldRegionId;
  roomId: string;
  order: number;
  title: string;
  shortTitle: string;
  isShelter: boolean;
  gridX: number;
  gridY: number;
  cols: number;
  rows: number;
  connectedRegionIds: WorldRegionId[];
};

export type WorldMapEdge = {
  from: WorldRegionId;
  to: WorldRegionId;
  requiredFlag?: string;
  secretTransitionKey?: string;
  label: string;
};

export type CartoBiomeKind =
  | "ruins"
  | "sanctuary"
  | "passage"
  | "canopy"
  | "archives"
  | "shattered_canopy"
  | "chasm"
  | "nest"
  | "industrial"
  | "flooded"
  | "shrine"
  | "threshold"
  | "other_world";

export type CartoProjectedRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type CartoRegionShape = {
  regionId: WorldRegionId;
  roomId: string;
  worldWidth: number;
  worldHeight: number;
  /** Playable bounding box inside continuous underground atlas (`2380x740`). */
  mapBounds: { x: number; y: number; width: number; height: number };
  /** Irregular cave-carved chamber contour tightly hugging real room geometry. */
  silhouettePath: string;
  /** Projected solid terrain shelves/walls from real WORLD_BLUEPRINTS colliders. */
  terrainRects: CartoProjectedRect[];
  /** Projected horizontal ledge/platform contour lines from real WORLD_BLUEPRINTS. */
  interiorPaths: string[];
  /** Projected recessed water/acid pool regions from real WORLD_BLUEPRINTS waterZones. */
  waterRects: CartoProjectedRect[];
  /** Projected vertical vine/chain climbs from real WORLD_BLUEPRINTS climbZones. */
  shaftMarkers: Array<{ x: number; y1: number; y2: number }>;
  /** Sanctuary altar / crystal hearth marker from real blueprint crystal/npc. */
  landmarkPos?: { x: number; y: number; kind: "hearth" | "shrine" | "nest" | "gate" };
  labelPos: { x: number; y: number };
  biome: CartoBiomeKind;
  subtitle: string;
};

export type CartoShopAlcove = {
  roomId: "room_02_shop";
  parentRegionId: "shelter";
  shortTitle: string;
  worldWidth: number;
  worldHeight: number;
  mapBounds: { x: number; y: number; width: number; height: number };
  silhouettePath: string;
  terrainRects: CartoProjectedRect[];
  interiorPaths: string[];
  connectorPath: string;
};

export type CartoRoutePath = {
  id: string;
  from: WorldRegionId;
  to: WorldRegionId;
  pathD: string;
  gatePos: { x: number; y: number };
  requiredFlag?: string;
  secretTransitionKey?: string;
  kind: "horizontal" | "vertical_shaft" | "drop_down" | "shortcut_loop" | "secret";
  label: string;
};

export const WORLD_MAP_CANVAS = {
  width: 2820,
  height: 740,
} as const;

/**
 * Outer continuous subterranean rock massif wrapping the connected cave complex
 * so uncarved regions sit inside solid underground bedrock rather than floating on void.
 */
export const UNDERGROUND_MASSIF_PATHS = {
  outerBedrock:
    "M28,448 L36,392 L92,368 L178,362 L248,320 L278,256 L354,234 L436,220 L452,172 L552,168 L592,216 L660,248 L774,296 L888,266 L944,202 L1068,188 L1164,196 L1194,158 L1436,158 L1556,144 L1678,158 L1716,134 L1824,126 L1902,186 L2002,234 L2094,252 L2172,274 L2298,276 L2436,272 L2554,246 L2692,244 L2800,268 L2808,336 L2802,422 L2754,452 L2618,456 L2504,464 L2346,468 L2200,478 L2112,548 L2000,568 L1874,554 L1836,464 L1712,458 L1610,438 L1458,446 L1370,438 L1220,446 L1132,438 L1008,524 L954,598 L792,614 L644,602 L552,576 L458,472 L348,474 L298,568 L184,586 L74,578 L30,524 Z",
  innerStrataSeamA:
    "M38,418 Q240,396 420,420 T840,404 T1310,398 T1960,414 T2778,394",
  innerStrataSeamB:
    "M48,504 Q300,528 570,488 T1040,518 T1790,528 T2396,446 T2756,432",
  upperStrataSeam:
    "M290,262 Q520,242 780,282 T1530,248 T2196,296 T2746,276",
} as const;

/**
 * Client-side world map metadata matching server/src/gameplay/WorldGraph.ts.
 */
export const WORLD_MAP_REGIONS: Record<WorldRegionId, WorldMapRegionNode> = {
  awakening: {
    regionId: "awakening",
    roomId: "room_01",
    order: 1,
    title: "01 • THE AWAKENING",
    shortTitle: "Awakening",
    isShelter: false,
    gridX: 0,
    gridY: 3,
    cols: 3,
    rows: 1,
    connectedRegionIds: ["shelter"],
  },
  shelter: {
    regionId: "shelter",
    roomId: "room_02",
    order: 2,
    title: "02 • THE ROOTBOUND SANCTUARY",
    shortTitle: "Rootbound Sanctuary",
    isShelter: true,
    gridX: 3,
    gridY: 2,
    cols: 2,
    rows: 2,
    connectedRegionIds: ["awakening", "forgotten_passage", "overgrowth"],
  },
  forgotten_passage: {
    regionId: "forgotten_passage",
    roomId: "room_03",
    order: 3,
    title: "03 • THE FORGOTTEN PASSAGE",
    shortTitle: "Forgotten Passage",
    isShelter: false,
    gridX: 5,
    gridY: 2,
    cols: 2,
    rows: 1,
    connectedRegionIds: ["shelter", "overgrowth", "broken_chasm"],
  },
  overgrowth: {
    regionId: "overgrowth",
    roomId: "room_04",
    order: 4,
    title: "04 • THE HOLLOW BLOOM",
    shortTitle: "The Hollow Bloom",
    isShelter: false,
    gridX: 5,
    gridY: 1,
    cols: 2,
    rows: 1,
    connectedRegionIds: ["shelter", "forgotten_passage", "drowned_archives"],
  },
  drowned_archives: {
    regionId: "drowned_archives",
    roomId: "room_05",
    order: 5,
    title: "05 • THE DROWNED ARCHIVES",
    shortTitle: "Drowned Archives",
    isShelter: false,
    gridX: 7,
    gridY: 1,
    cols: 2,
    rows: 2,
    connectedRegionIds: ["overgrowth", "shattered_canopy"],
  },
  shattered_canopy: {
    regionId: "shattered_canopy",
    roomId: "room_06",
    order: 6,
    title: "06 • THE SHATTERED CANOPY",
    shortTitle: "Shattered Canopy",
    isShelter: false,
    gridX: 9,
    gridY: 1,
    cols: 2,
    rows: 2,
    connectedRegionIds: ["drowned_archives", "broken_chasm"],
  },
  broken_chasm: {
    regionId: "broken_chasm",
    roomId: "room_07",
    order: 7,
    title: "07 • THE BROKEN CHASM",
    shortTitle: "Broken Chasm",
    isShelter: false,
    gridX: 11,
    gridY: 2,
    cols: 2,
    rows: 2,
    connectedRegionIds: ["shattered_canopy", "glowbug_nest", "listener_territory"],
  },
  glowbug_nest: {
    regionId: "glowbug_nest",
    roomId: "room_08",
    order: 8,
    title: "08 • THE GLOWBUG NEST",
    shortTitle: "Glowbug Nest",
    isShelter: false,
    gridX: 11,
    gridY: 1,
    cols: 2,
    rows: 1,
    connectedRegionIds: ["broken_chasm", "listener_territory"],
  },
  listener_territory: {
    regionId: "listener_territory",
    roomId: "room_09",
    order: 9,
    title: "09 • THE LISTENER'S TERRITORY",
    shortTitle: "Listener's Territory",
    isShelter: false,
    gridX: 13,
    gridY: 3,
    cols: 2,
    rows: 1,
    connectedRegionIds: ["broken_chasm", "glowbug_nest", "flooded_chamber", "forgotten_shrine"],
  },
  flooded_chamber: {
    regionId: "flooded_chamber",
    roomId: "room_10",
    order: 10,
    title: "10 • THE FLOODED CHAMBER",
    shortTitle: "Flooded Chamber",
    isShelter: false,
    gridX: 13,
    gridY: 4,
    cols: 2,
    rows: 1,
    connectedRegionIds: ["listener_territory", "forgotten_shrine"],
  },
  forgotten_shrine: {
    regionId: "forgotten_shrine",
    roomId: "room_11",
    order: 11,
    title: "11 • THE FORGOTTEN SHRINE",
    shortTitle: "Forgotten Shrine",
    isShelter: false,
    gridX: 15,
    gridY: 3,
    cols: 2,
    rows: 1,
    connectedRegionIds: ["listener_territory", "flooded_chamber", "last_crossing"],
  },
  last_crossing: {
    regionId: "last_crossing",
    roomId: "room_12",
    order: 12,
    title: "12 • THE LAST CROSSING",
    shortTitle: "Last Crossing",
    isShelter: false,
    gridX: 17,
    gridY: 3,
    cols: 2,
    rows: 1,
    connectedRegionIds: ["forgotten_shrine", "other_world"],
  },
  other_world: {
    regionId: "other_world",
    roomId: "room_13",
    order: 13,
    title: "13 • THE OTHER WORLD",
    shortTitle: "The Other World",
    isShelter: true,
    gridX: 19,
    gridY: 2,
    cols: 3,
    rows: 2,
    connectedRegionIds: ["last_crossing"],
  },
};

export const WORLD_MAP_EDGES: WorldMapEdge[] = [
  { from: "awakening", to: "shelter", label: "Sanctuary Shaft / Gate" },
  { from: "shelter", to: "forgotten_passage", requiredFlag: "lever_shelter_east", label: "Copper Bulkhead" },
  { from: "shelter", to: "overgrowth", requiredFlag: "shortcut_overgrowth_to_shelter", label: "Canopy Balcony Loop" },
  { from: "forgotten_passage", to: "overgrowth", requiredFlag: "shortcut_passage_east", label: "Root Wall" },
  {
    from: "forgotten_passage",
    to: "broken_chasm",
    secretTransitionKey: "room_03:r3_secret_exit",
    label: "Canopy Secret Route",
  },
  { from: "overgrowth", to: "drowned_archives", requiredFlag: "lever_overgrowth_east", label: "Bloomwarden Sunken Arch" },
  { from: "drowned_archives", to: "shattered_canopy", requiredFlag: "shortcut_archives_siphon_door", label: "Siphon Floodgate" },
  { from: "shattered_canopy", to: "broken_chasm", requiredFlag: "shortcut_canopy_east_gate", label: "Shattered Crown Portal" },
  { from: "broken_chasm", to: "glowbug_nest", label: "Suspended Chain Shaft" },
  { from: "broken_chasm", to: "listener_territory", requiredFlag: "lever_chasm_east", label: "Chasm Bridge Gate" },
  { from: "glowbug_nest", to: "listener_territory", requiredFlag: "lever_nest_east", label: "Canopy Descent" },
  { from: "listener_territory", to: "flooded_chamber", label: "Flooded Conduit Drop" },
  { from: "listener_territory", to: "forgotten_shrine", requiredFlag: "shortcut_shrine_to_territory", label: "Shrine Upper Shortcut" },
  { from: "flooded_chamber", to: "forgotten_shrine", requiredFlag: "lever_flooded_east", label: "Sluice Pump Bulkhead" },
  { from: "forgotten_shrine", to: "last_crossing", label: "Twin Seal Sanctuary Gate" },
  { from: "last_crossing", to: "other_world", label: "The Great Threshold" },
];

type BaseRegionConfig = {
  regionId: WorldRegionId;
  roomId: string;
  mapBounds: { x: number; y: number; width: number; height: number };
  silhouettePath: string;
  landmarkKind?: "hearth" | "shrine" | "nest" | "gate";
  labelPos: { x: number; y: number };
  biome: CartoBiomeKind;
  subtitle: string;
};

function projectBlueprintDetails(
  roomId: string,
  mapBounds: { x: number; y: number; width: number; height: number },
  landmarkKind?: "hearth" | "shrine" | "nest" | "gate"
): {
  worldWidth: number;
  worldHeight: number;
  terrainRects: CartoProjectedRect[];
  interiorPaths: string[];
  waterRects: CartoProjectedRect[];
  shaftMarkers: Array<{ x: number; y1: number; y2: number }>;
  landmarkPos?: { x: number; y: number; kind: "hearth" | "shrine" | "nest" | "gate" };
} {
  const bp = WORLD_BLUEPRINTS[roomId];
  const wW = bp?.worldWidth ?? 2800;
  const wH = bp?.worldHeight ?? 1000;
  const sx = mapBounds.width / wW;
  const sy = mapBounds.height / wH;

  const terrainRects: CartoProjectedRect[] = [];
  const interiorPaths: string[] = [];

  for (const col of bp?.colliders ?? []) {
    // Skip very thin perimeter boundary walls so carved cave openings read clearly
    const isLeftBoundaryWall = col.left <= 4 && col.width <= 64 && col.height >= wH * 0.45;
    const isRightBoundaryWall =
      col.left + col.width >= wW - 4 && col.width <= 64 && col.height >= wH * 0.45;
    const isCeilingCap = col.top <= 4 && col.width >= wW * 0.8 && col.height <= 120;
    if (isLeftBoundaryWall || isRightBoundaryWall || isCeilingCap) {
      continue;
    }

    const rx = mapBounds.x + col.left * sx;
    const ry = mapBounds.y + col.top * sy;
    const rw = Math.max(2.2, col.width * sx);
    const rh = Math.max(2.2, col.height * sy);

    terrainRects.push({
      x: Number(rx.toFixed(1)),
      y: Number(ry.toFixed(1)),
      width: Number(rw.toFixed(1)),
      height: Number(rh.toFixed(1)),
    });

    // Crisp playable upper surface contour
    interiorPaths.push(
      `M${rx.toFixed(1)},${ry.toFixed(1)} L${(rx + rw).toFixed(1)},${ry.toFixed(1)}`
    );
  }

  const waterRects: CartoProjectedRect[] = (bp?.waterZones ?? []).map((wz) => ({
    x: Number((mapBounds.x + wz.x * sx).toFixed(1)),
    y: Number((mapBounds.y + wz.y * sy).toFixed(1)),
    width: Number(Math.max(4, wz.width * sx).toFixed(1)),
    height: Number(Math.max(3, wz.height * sy).toFixed(1)),
  }));

  const shaftMarkers = (bp?.climbZones ?? []).map((cz) => ({
    x: Number((mapBounds.x + (cz.x + cz.width * 0.5) * sx).toFixed(1)),
    y1: Number((mapBounds.y + cz.y * sy).toFixed(1)),
    y2: Number((mapBounds.y + (cz.y + cz.height) * sy).toFixed(1)),
  }));

  let landmarkPos: { x: number; y: number; kind: "hearth" | "shrine" | "nest" | "gate" } | undefined;
  if (landmarkKind && bp?.crystal) {
    landmarkPos = {
      x: Number((mapBounds.x + bp.crystal.x * sx).toFixed(1)),
      y: Number((mapBounds.y + (bp.crystal.y - 45) * sy).toFixed(1)),
      kind: landmarkKind,
    };
  }

  return {
    worldWidth: wW,
    worldHeight: wH,
    terrainRects,
    interiorPaths,
    waterRects,
    shaftMarkers,
    landmarkPos,
  };
}

const REGION_CONFIGS: BaseRegionConfig[] = [
  {
    regionId: "awakening",
    roomId: "room_01",
    mapBounds: { x: 66, y: 448, width: 218, height: 86 },
    silhouettePath:
      "M64,462 L116,458 L170,446 L196,446 L204,458 L282,456 L286,518 L250,536 L154,538 L120,544 L66,536 Z",
    landmarkKind: "hearth",
    labelPos: { x: 175, y: 562 },
    biome: "ruins",
    subtitle: "Collapsed Cradle",
  },
  {
    regionId: "shelter",
    roomId: "room_02",
    mapBounds: { x: 316, y: 286, width: 232, height: 98 },
    silhouettePath:
      "M314,316 L342,296 L418,284 L516,284 L548,298 L550,356 L544,384 L446,386 L362,384 L316,382 Z",
    landmarkKind: "hearth",
    labelPos: { x: 432, y: 406 },
    biome: "sanctuary",
    subtitle: "Echo Nest Sanctuary",
  },
  {
    regionId: "forgotten_passage",
    roomId: "room_03",
    mapBounds: { x: 584, y: 434, width: 354, height: 116 },
    silhouettePath:
      "M582,462 L646,448 L748,432 L788,432 L826,448 L938,448 L940,532 L890,552 L730,554 L634,552 L584,534 Z",
    landmarkKind: "shrine",
    labelPos: { x: 762, y: 576 },
    biome: "passage",
    subtitle: "Subterranean Labyrinth",
  },
  {
    regionId: "overgrowth",
    roomId: "room_04",
    mapBounds: { x: 960, y: 224, width: 214, height: 112 },
    silhouettePath:
      "M958,244 L1006,226 L1068,224 L1106,238 L1138,228 L1174,244 L1176,306 L1120,312 L1094,336 L996,336 L960,314 Z",
    landmarkKind: "shrine",
    labelPos: { x: 1067, y: 204 },
    biome: "canopy",
    subtitle: "Bioluminescent Fungal Forest",
  },
  {
    regionId: "drowned_archives",
    roomId: "room_05",
    mapBounds: { x: 1200, y: 186, width: 218, height: 118 },
    silhouettePath:
      "M1198,214 L1248,186 L1370,186 L1418,204 L1420,278 L1378,304 L1212,304 L1198,284 Z",
    landmarkKind: "shrine",
    labelPos: { x: 1309, y: 164 },
    biome: "archives",
    subtitle: "Submerged Astrolabe Library",
  },
  {
    regionId: "shattered_canopy",
    roomId: "room_06",
    mapBounds: { x: 1438, y: 186, width: 224, height: 118 },
    silhouettePath:
      "M1436,214 L1494,186 L1606,184 L1660,208 L1662,276 L1616,304 L1452,304 L1436,282 Z",
    landmarkKind: "shrine",
    labelPos: { x: 1550, y: 164 },
    biome: "shattered_canopy",
    subtitle: "Monumental Crown Ruins",
  },
  {
    regionId: "broken_chasm",
    roomId: "room_07",
    mapBounds: { x: 1670, y: 312, width: 192, height: 98 },
    silhouettePath:
      "M1668,334 L1710,310 L1740,310 L1768,324 L1862,324 L1864,396 L1820,412 L1714,412 L1670,394 Z",
    labelPos: { x: 1766, y: 434 },
    biome: "chasm",
    subtitle: "Shattered Abyss",
  },
  {
    regionId: "glowbug_nest",
    roomId: "room_08",
    mapBounds: { x: 1678, y: 170, width: 164, height: 92 },
    silhouettePath:
      "M1676,192 L1716,168 L1804,168 L1842,192 L1844,246 L1806,262 L1710,262 L1678,248 Z",
    landmarkKind: "nest",
    labelPos: { x: 1760, y: 148 },
    biome: "nest",
    subtitle: "Bioluminescent Dome",
  },
  {
    regionId: "listener_territory",
    roomId: "room_09",
    mapBounds: { x: 1898, y: 294, width: 178, height: 92 },
    silhouettePath:
      "M1896,314 L1960,294 L2040,294 L2076,314 L2078,372 L2040,386 L1942,386 L1898,374 Z",
    labelPos: { x: 1987, y: 274 },
    biome: "industrial",
    subtitle: "Acoustic Ironworks",
  },
  {
    regionId: "flooded_chamber",
    roomId: "room_10",
    mapBounds: { x: 1898, y: 438, width: 178, height: 88 },
    silhouettePath:
      "M1896,456 L1938,438 L2038,438 L2076,456 L2078,514 L2036,528 L1932,528 L1898,512 Z",
    labelPos: { x: 1987, y: 552 },
    biome: "flooded",
    subtitle: "Submerged Vaults",
  },
  {
    regionId: "forgotten_shrine",
    roomId: "room_11",
    mapBounds: { x: 2112, y: 336, width: 192, height: 86 },
    silhouettePath:
      "M2110,352 L2170,334 L2252,336 L2304,354 L2306,408 L2258,424 L2154,424 L2112,410 Z",
    landmarkKind: "shrine",
    labelPos: { x: 2208, y: 446 },
    biome: "shrine",
    subtitle: "Twin Sanctum",
  },
  {
    regionId: "last_crossing",
    roomId: "room_12",
    mapBounds: { x: 2338, y: 334, width: 192, height: 92 },
    silhouettePath:
      "M2336,352 L2396,334 L2474,334 L2530,352 L2532,412 L2486,428 L2380,428 L2338,412 Z",
    labelPos: { x: 2434, y: 450 },
    biome: "threshold",
    subtitle: "Twin Seal Causeway",
  },
  {
    regionId: "other_world",
    roomId: "room_13",
    mapBounds: { x: 2564, y: 306, width: 218, height: 98 },
    silhouettePath:
      "M2562,338 L2634,312 L2724,304 L2782,322 L2784,390 L2730,406 L2616,404 L2564,392 Z",
    landmarkKind: "gate",
    labelPos: { x: 2673, y: 428 },
    biome: "other_world",
    subtitle: "Horizon Threshold",
  },
];

const shopBounds = { x: 474, y: 212, width: 88, height: 52 };
const shopProjected = projectBlueprintDetails("room_02_shop", shopBounds);

export const CARTO_SHOP_ALCOVE: CartoShopAlcove = {
  roomId: "room_02_shop",
  parentRegionId: "shelter",
  shortTitle: "Rootbound Curios",
  worldWidth: shopProjected.worldWidth,
  worldHeight: shopProjected.worldHeight,
  mapBounds: shopBounds,
  silhouettePath: "M472,226 L496,212 L542,212 L562,226 L562,256 L538,264 L486,264 L472,254 Z",
  terrainRects: shopProjected.terrainRects,
  interiorPaths: shopProjected.interiorPaths,
  connectorPath: "M526,264 L526,286",
};

/**
 * Real-geometry cartographic shapes for all 11 regions derived from WORLD_BLUEPRINTS.
 */
export const CARTO_REGIONS: Record<WorldRegionId, CartoRegionShape> = Object.fromEntries(
  REGION_CONFIGS.map((cfg) => {
    const projected = projectBlueprintDetails(cfg.roomId, cfg.mapBounds, cfg.landmarkKind);
    const shape: CartoRegionShape = {
      regionId: cfg.regionId,
      roomId: cfg.roomId,
      worldWidth: projected.worldWidth,
      worldHeight: projected.worldHeight,
      mapBounds: cfg.mapBounds,
      silhouettePath: cfg.silhouettePath,
      terrainRects: projected.terrainRects,
      interiorPaths: projected.interiorPaths,
      waterRects: projected.waterRects,
      shaftMarkers: projected.shaftMarkers,
      landmarkPos: projected.landmarkPos,
      labelPos: cfg.labelPos,
      biome: cfg.biome,
      subtitle: cfg.subtitle,
    };
    return [cfg.regionId, shape];
  })
) as Record<WorldRegionId, CartoRegionShape>;

/**
 * Carved rock corridors, climbing shafts, and shortcuts aligned cleanly with
 * each room's actual doorway and shaft portal coordinates.
 */
export const CARTO_ROUTES: CartoRoutePath[] = [
  {
    id: "awakening_to_shelter_east",
    from: "awakening",
    to: "shelter",
    pathD: "M284,504 L302,504 L302,344 L316,344",
    gatePos: { x: 302, y: 424 },
    kind: "horizontal",
    label: "Sanctuary Lower Gate",
  },
  {
    id: "awakening_to_shelter_shaft",
    from: "awakening",
    to: "shelter",
    pathD: "M183,448 L183,335 L316,335",
    gatePos: { x: 224, y: 335 },
    kind: "vertical_shaft",
    label: "Root-Climb Shaft",
  },
  {
    id: "shelter_to_passage",
    from: "shelter",
    to: "forgotten_passage",
    pathD: "M548,340 L566,340 L566,501 L584,501",
    gatePos: { x: 566, y: 420 },
    requiredFlag: "lever_shelter_east",
    kind: "horizontal",
    label: "Copper Bulkhead",
  },
  {
    id: "shelter_to_overgrowth_loop",
    from: "shelter",
    to: "overgrowth",
    pathD: "M548,307 L618,307 L652,256 L960,256",
    gatePos: { x: 758, y: 256 },
    requiredFlag: "shortcut_overgrowth_to_shelter",
    kind: "shortcut_loop",
    label: "Sanctuary Canopy Loop",
  },
  {
    id: "passage_to_overgrowth",
    from: "forgotten_passage",
    to: "overgrowth",
    pathD: "M938,501 L950,501 L950,290 L960,290",
    gatePos: { x: 950, y: 400 },
    requiredFlag: "shortcut_passage_east",
    kind: "horizontal",
    label: "Eastern Root Wall",
  },
  {
    id: "passage_to_chasm_secret",
    from: "forgotten_passage",
    to: "broken_chasm",
    pathD: "M769,434 L769,388 L1652,388 L1670,358",
    gatePos: { x: 1210, y: 388 },
    secretTransitionKey: "room_03:r3_secret_exit",
    kind: "secret",
    label: "Rose Canopy Secret Route",
  },
  {
    id: "overgrowth_to_archives",
    from: "overgrowth",
    to: "drowned_archives",
    pathD: "M1174,292 L1188,292 L1188,204 L1200,204",
    gatePos: { x: 1188, y: 248 },
    requiredFlag: "lever_overgrowth_east",
    kind: "horizontal",
    label: "Bloomwarden Sunken Arch",
  },
  {
    id: "archives_to_canopy",
    from: "drowned_archives",
    to: "shattered_canopy",
    pathD: "M1214,304 L1214,328 L1426,328 L1426,245 L1438,245",
    gatePos: { x: 1426, y: 284 },
    requiredFlag: "shortcut_archives_siphon_door",
    kind: "drop_down",
    label: "Siphon Floodgate",
  },
  {
    id: "canopy_to_chasm",
    from: "shattered_canopy",
    to: "broken_chasm",
    pathD: "M1662,245 L1666,245 L1666,358 L1670,358",
    gatePos: { x: 1666, y: 302 },
    requiredFlag: "shortcut_canopy_east_gate",
    kind: "horizontal",
    label: "Shattered Crown Portal",
  },
  {
    id: "chasm_to_nest_shaft",
    from: "broken_chasm",
    to: "glowbug_nest",
    pathD: "M1723,312 L1723,288 L1728,288 L1728,262",
    gatePos: { x: 1726, y: 288 },
    kind: "vertical_shaft",
    label: "Suspended Chain Shaft",
  },
  {
    id: "chasm_to_territory",
    from: "broken_chasm",
    to: "listener_territory",
    pathD: "M1862,366 L1880,366 L1880,349 L1898,349",
    gatePos: { x: 1880, y: 358 },
    requiredFlag: "lever_chasm_east",
    kind: "horizontal",
    label: "Chasm Bridge Gate",
  },
  {
    id: "nest_to_territory",
    from: "glowbug_nest",
    to: "listener_territory",
    pathD: "M1842,225 L1880,225 L1880,331 L1898,331",
    gatePos: { x: 1880, y: 278 },
    requiredFlag: "lever_nest_east",
    kind: "horizontal",
    label: "Canopy Descent",
  },
  {
    id: "territory_to_flooded_drop",
    from: "listener_territory",
    to: "flooded_chamber",
    pathD: "M2042,386 L2042,412 L1912,412 L1912,438",
    gatePos: { x: 1977, y: 412 },
    kind: "drop_down",
    label: "Flooded Conduit Drop",
  },
  {
    id: "territory_to_shrine_shortcut",
    from: "listener_territory",
    to: "forgotten_shrine",
    pathD: "M2076,349 L2094,349 L2094,364 L2112,364",
    gatePos: { x: 2094, y: 356 },
    requiredFlag: "shortcut_shrine_to_territory",
    kind: "shortcut_loop",
    label: "Shrine Upper Shortcut",
  },
  {
    id: "flooded_to_shrine",
    from: "flooded_chamber",
    to: "forgotten_shrine",
    pathD: "M2076,492 L2094,492 L2094,390 L2112,390",
    gatePos: { x: 2094, y: 441 },
    requiredFlag: "lever_flooded_east",
    kind: "horizontal",
    label: "Sluice Pump Bulkhead",
  },
  {
    id: "shrine_to_crossing",
    from: "forgotten_shrine",
    to: "last_crossing",
    pathD: "M2304,390 L2338,389",
    gatePos: { x: 2321, y: 390 },
    kind: "horizontal",
    label: "Twin Seal Sanctuary Gate",
  },
  {
    id: "crossing_to_other_world",
    from: "last_crossing",
    to: "other_world",
    pathD: "M2530,389 L2547,389 L2547,368 L2564,368",
    gatePos: { x: 2547, y: 378 },
    kind: "horizontal",
    label: "The Great Threshold",
  },
];
