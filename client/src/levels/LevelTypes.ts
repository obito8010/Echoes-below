export type Point2D = {
  x: number;
  y: number;
};

export type RectBounds = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type RoomSpawnPair = {
  spawnA: Point2D;
  spawnB: Point2D;
};

export type ColliderBlockSpec = {
  left: number;
  top: number;
  width: number;
  height: number;
  mossyTop?: boolean;
  cracked?: boolean;
};

export type RoomAudioConfig = {
  trackId: string;
  droneHz: number;
  harmonyHz: number;
  ambientKind: "sanctuary" | "shelter" | "choir" | "roots" | "water" | "abyss";
};

export type RoomThemeConfig = {
  topColor: number;
  bottomColor: number;
  accentColor: number;
  stoneFill: number;
  stoneStroke: number;
  useAwakeningArt?: boolean;
  artStyle?: "awakening" | "shelter";
};

export type LevelHazardSpec = {
  id: string;
  kind: "thorns" | "acid_pool";
  x: number;
  y: number;
  width: number;
  height: number;
};

export type LevelCheckpointSpec = {
  id: string;
  x: number;
  y: number;
};

export type LevelSecretSpec = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type LevelTransitionSpec = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  requiresDoor: boolean;
  targetRoomId: string;
  targetSpawnKey: string;
};

export type LevelEnemySpawnSpec = {
  id: string;
  startX: number;
  y: number;
};

export type LevelListenerSpawnSpec = {
  id: string;
  startX: number;
  y: number;
};

export type LevelNpcSpec = {
  id: string;
  name: string;
  x: number;
  y: number;
};

export type RoomBlueprint = {
  roomId: string;
  order: number;
  title: string;
  tiledMapUrl?: string;
  worldWidth: number;
  worldHeight: number;
  pitThresholdY: number;
  spawns: Record<string, RoomSpawnPair>;
  colliders: ColliderBlockSpec[];
  climbZones: RectBounds[];
  waterZones: RectBounds[];
  metalZones: RectBounds[];
  hideZones: RectBounds[];
  plates: [
    { id: "plate_a"; x: number; y: number; width: number; height: number },
    { id: "plate_b"; x: number; y: number; width: number; height: number }
  ];
  door: RectBounds;
  crystal: Point2D;
  enemies: LevelEnemySpawnSpec[];
  listener: LevelListenerSpawnSpec | null;
  npc?: LevelNpcSpec | null;
  hazards: LevelHazardSpec[];
  checkpoints: LevelCheckpointSpec[];
  secretPaths: LevelSecretSpec[];
  transitions: LevelTransitionSpec[];
  audio: RoomAudioConfig;
  theme: RoomThemeConfig;
};
