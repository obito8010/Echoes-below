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

export type TransitionDirection =
  | "east"
  | "west"
  | "north"
  | "south"
  | "shaft_up"
  | "drop_down"
  | "secret";

export type LevelTransitionSpec = {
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

export type LevelLeverSpec = {
  id: string;
  x: number;
  y: number;
  flagId: string;
};

export type LevelShortcutWallSpec = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  flagId: string;
  kind: "breakable" | "gate" | "root_barrier";
  openFromSide?: "any" | "left" | "right" | "above" | "below";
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

export type LevelTrainingTargetSpec = {
  id: string;
  x: number;
  y: number;
};

export type RoomBlueprint = {
  roomId: string;
  regionId?: string;
  order: number;
  title: string;
  tiledMapUrl?: string;
  worldWidth: number;
  worldHeight: number;
  pitThresholdY: number;
  isShelter?: boolean;
  spawns: Record<string, RoomSpawnPair>;
  colliders: ColliderBlockSpec[];
  climbZones: RectBounds[];
  waterZones: RectBounds[];
  metalZones: RectBounds[];
  hideZones: RectBounds[];
  plates: Array<{ id: "plate_a" | "plate_b"; x: number; y: number; width: number; height: number }>;
  door: RectBounds | null;
  crystal: Point2D | null;
  trainingTarget?: LevelTrainingTargetSpec | null;
  levers?: LevelLeverSpec[];
  shortcutWalls?: LevelShortcutWallSpec[];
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
