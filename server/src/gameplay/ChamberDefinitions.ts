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

export type EnemyPatrolDef = {
  startX: number;
  y: number;
  minX: number;
  maxX: number;
  speed: number;
  hitRadius: number;
};

export type ExitGateDef = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type ChamberConfig = {
  chamberId: number;
  title: string;
  worldWidth: number;
  worldHeight: number;
  spawnA: { x: number; y: number };
  spawnB: { x: number; y: number };
  plates: [PlateDef, PlateDef];
  door: DoorDef;
  crystal: CrystalDef;
  enemy: EnemyPatrolDef;
  exitGate: ExitGateDef;
};

export const CHAMBERS: Record<number, ChamberConfig> = {
  1: {
    chamberId: 1,
    title: "THE AWAKENING",
    worldWidth: 3200,
    worldHeight: 960,
    spawnA: { x: 190, y: 760 },
    spawnB: { x: 265, y: 760 },
    plates: [
      { id: "plate_a", x: 1970, y: 562, width: 88, height: 18 },
      { id: "plate_b", x: 2140, y: 742, width: 88, height: 18 },
    ],
    door: { x: 2560, y: 540, width: 48, height: 220 },
    crystal: { x: 2295, y: 760, interactRadius: 95 },
    enemy: {
      startX: 2380,
      y: 710,
      minX: 2220,
      maxX: 2500,
      speed: 115,
      hitRadius: 34,
    },
    exitGate: { x: 2940, y: 620, width: 96, height: 140 },
  },
  2: {
    chamberId: 2,
    title: "Chamber II — The Sunken Choir",
    worldWidth: 2400,
    worldHeight: 960,
    spawnA: { x: 180, y: 740 },
    spawnB: { x: 260, y: 740 },
    plates: [
      { id: "plate_a", x: 640, y: 614, width: 84, height: 18 },
      { id: "plate_b", x: 1160, y: 724, width: 84, height: 18 },
    ],
    door: { x: 1640, y: 540, width: 44, height: 200 },
    crystal: { x: 1420, y: 740, interactRadius: 95 },
    enemy: {
      startX: 1480,
      y: 690,
      minX: 1280,
      maxX: 1590,
      speed: 145,
      hitRadius: 34,
    },
    exitGate: { x: 2090, y: 610, width: 90, height: 130 },
  },
};
