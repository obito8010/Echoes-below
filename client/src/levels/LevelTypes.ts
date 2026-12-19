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
  artStyle?:
    | "awakening"
    | "shelter"
    | "shop"
    | "passage"
    | "hollow_bloom"
    | "drowned_archives"
    | "shattered_canopy";
};

export type WaterZoneSpec = RectBounds & {
  drainedFlagId?: string;
  drainedTopOffset?: number;
  oscillateMs?: number;
  oscillateOffset?: number;
};

export type LevelCurrentZoneSpec = RectBounds & {
  id: string;
  vx: number;
  vy: number;
  activeFlagId?: string;
};

export type LevelHazardSpec = {
  id: string;
  kind: "thorns" | "acid_pool" | "spikes";
  x: number;
  y: number;
  width: number;
  height: number;
};

export type LevelMovingPlatformSpec = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  endX: number;
  endY: number;
  periodMs: number;
  phaseOffsetMs?: number;
  orbitCenterX?: number;
  orbitCenterY?: number;
  orbitRadius?: number;
  orbitStartAngleRad?: number;
  style?: "chain_stone" | "gear_lift" | "aqueduct_slab" | "archive_ring" | "archive_bookshelf";
};

export type LevelFallingPlatformSpec = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  delayMs?: number;
  respawnMs?: number;
  variant?: "crumbling" | "false_floor";
};

export type LevelTimedTrapSpec =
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
      kind: "water_jet";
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

export type LevelGearSwitchSpec = {
  id: string;
  x: number;
  y: number;
  flagId: string;
  timedDurationMs?: number;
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
  triggerMode?: "touch" | "interact";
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
  kind: "breakable" | "gate" | "root_barrier" | "echo_bridge";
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
  characterId?: "character_a" | "character_b";
  label?: string;
};

export type EchoResonancePuzzleSpec = {
  id: string;
  flagId: string;
  syncWindowMs: number;
  amberCrystal: { id: string; x: number; y: number };
  cyanCrystal: { id: string; x: number; y: number };
  centerX: number;
  centerY: number;
};

export type LevelEchoShardSpec = {
  id: string;
  x: number;
  y: number;
  label?: string;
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
  waterZones: WaterZoneSpec[];
  currentZones?: LevelCurrentZoneSpec[];
  metalZones: RectBounds[];
  hideZones: RectBounds[];
  plates: Array<{ id: "plate_a" | "plate_b"; x: number; y: number; width: number; height: number }>;
  door: RectBounds | null;
  crystal: Point2D | null;
  trainingTarget?: LevelTrainingTargetSpec | null;
  trainingTargets?: LevelTrainingTargetSpec[];
  echoResonancePuzzle?: EchoResonancePuzzleSpec | null;
  levers?: LevelLeverSpec[];
  shortcutWalls?: LevelShortcutWallSpec[];
  enemies: LevelEnemySpawnSpec[];
  listener: LevelListenerSpawnSpec | null;
  npc?: LevelNpcSpec | null;
  hazards: LevelHazardSpec[];
  movingPlatforms?: LevelMovingPlatformSpec[];
  fallingPlatforms?: LevelFallingPlatformSpec[];
  timedTraps?: LevelTimedTrapSpec[];
  gearSwitches?: LevelGearSwitchSpec[];
  checkpoints: LevelCheckpointSpec[];
  secretPaths: LevelSecretSpec[];
  echoShards?: LevelEchoShardSpec[];
  transitions: LevelTransitionSpec[];
  audio: RoomAudioConfig;
  theme: RoomThemeConfig;
};
