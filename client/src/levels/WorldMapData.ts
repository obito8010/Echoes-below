export type WorldRegionId =
  | "awakening"
  | "shelter"
  | "forgotten_passage"
  | "overgrowth"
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

/**
 * Client-side world map metadata matching server/src/gameplay/WorldGraph.ts.
 * Only discovered regions and their adjacent unknown exit stubs are rendered.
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
    title: "04 • THE OVERGROWTH",
    shortTitle: "The Overgrowth",
    isShelter: false,
    gridX: 5,
    gridY: 1,
    cols: 2,
    rows: 1,
    connectedRegionIds: ["shelter", "forgotten_passage", "broken_chasm"],
  },
  broken_chasm: {
    regionId: "broken_chasm",
    roomId: "room_05",
    order: 5,
    title: "05 • THE BROKEN CHASM",
    shortTitle: "Broken Chasm",
    isShelter: false,
    gridX: 7,
    gridY: 2,
    cols: 2,
    rows: 2,
    connectedRegionIds: ["overgrowth", "glowbug_nest", "listener_territory"],
  },
  glowbug_nest: {
    regionId: "glowbug_nest",
    roomId: "room_06",
    order: 6,
    title: "06 • THE GLOWBUG NEST",
    shortTitle: "Glowbug Nest",
    isShelter: false,
    gridX: 7,
    gridY: 1,
    cols: 2,
    rows: 1,
    connectedRegionIds: ["broken_chasm", "listener_territory"],
  },
  listener_territory: {
    regionId: "listener_territory",
    roomId: "room_07",
    order: 7,
    title: "07 • THE LISTENER'S TERRITORY",
    shortTitle: "Listener's Territory",
    isShelter: false,
    gridX: 9,
    gridY: 3,
    cols: 2,
    rows: 1,
    connectedRegionIds: ["broken_chasm", "glowbug_nest", "flooded_chamber", "forgotten_shrine"],
  },
  flooded_chamber: {
    regionId: "flooded_chamber",
    roomId: "room_08",
    order: 8,
    title: "08 • THE FLOODED CHAMBER",
    shortTitle: "Flooded Chamber",
    isShelter: false,
    gridX: 9,
    gridY: 4,
    cols: 2,
    rows: 1,
    connectedRegionIds: ["listener_territory", "forgotten_shrine"],
  },
  forgotten_shrine: {
    regionId: "forgotten_shrine",
    roomId: "room_09",
    order: 9,
    title: "09 • THE FORGOTTEN SHRINE",
    shortTitle: "Forgotten Shrine",
    isShelter: false,
    gridX: 11,
    gridY: 3,
    cols: 2,
    rows: 1,
    connectedRegionIds: ["listener_territory", "flooded_chamber", "last_crossing"],
  },
  last_crossing: {
    regionId: "last_crossing",
    roomId: "room_10",
    order: 10,
    title: "10 • THE LAST CROSSING",
    shortTitle: "Last Crossing",
    isShelter: false,
    gridX: 13,
    gridY: 3,
    cols: 2,
    rows: 1,
    connectedRegionIds: ["forgotten_shrine", "other_world"],
  },
  other_world: {
    regionId: "other_world",
    roomId: "room_11",
    order: 11,
    title: "11 • THE OTHER WORLD",
    shortTitle: "The Other World",
    isShelter: true,
    gridX: 15,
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
  { from: "overgrowth", to: "broken_chasm", requiredFlag: "lever_overgrowth_east", label: "Root Sluice Gate" },
  { from: "broken_chasm", to: "glowbug_nest", label: "Suspended Chain Shaft" },
  { from: "broken_chasm", to: "listener_territory", requiredFlag: "lever_chasm_east", label: "Chasm Bridge Gate" },
  { from: "glowbug_nest", to: "listener_territory", requiredFlag: "lever_nest_east", label: "Canopy Descent" },
  { from: "listener_territory", to: "flooded_chamber", label: "Flooded Conduit Drop" },
  { from: "listener_territory", to: "forgotten_shrine", requiredFlag: "shortcut_shrine_to_territory", label: "Shrine Upper Shortcut" },
  { from: "flooded_chamber", to: "forgotten_shrine", requiredFlag: "lever_flooded_east", label: "Sluice Pump Bulkhead" },
  { from: "forgotten_shrine", to: "last_crossing", label: "Twin Seal Sanctuary Gate" },
  { from: "last_crossing", to: "other_world", label: "The Great Threshold" },
];
