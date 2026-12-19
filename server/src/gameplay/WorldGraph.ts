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

export type WorldRegionMeta = {
  regionId: WorldRegionId;
  roomId: string;
  order: number;
  title: string;
  isShelter: boolean;
  // Map grid bounds prepared for Stage 2 World Map rendering
  gridX: number;
  gridY: number;
  cols: number;
  rows: number;
  connectedRegionIds: WorldRegionId[];
};

/**
 * Planned 11-region interconnected world graph for ECHOES BELOW.
 * Supports east/west, north/south, vertical shafts, and looping shortcuts.
 */
export const WORLD_REGION_GRAPH: Record<WorldRegionId, WorldRegionMeta> = {
  awakening: {
    regionId: "awakening",
    roomId: "room_01",
    order: 1,
    title: "01 • THE AWAKENING",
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
    isShelter: true,
    gridX: 19,
    gridY: 2,
    cols: 3,
    rows: 2,
    connectedRegionIds: ["last_crossing"],
  },
};
