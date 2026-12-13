import type {
  ColliderBlockSpec,
  LevelCheckpointSpec,
  LevelEnemySpawnSpec,
  LevelHazardSpec,
  LevelSecretSpec,
  LevelTransitionSpec,
  RectBounds,
  RoomAudioConfig,
  RoomBlueprint,
  RoomSpawnPair,
  RoomThemeConfig,
} from "./LevelTypes";

type TiledProperty = {
  name: string;
  type?: string;
  value: unknown;
};

type TiledObject = {
  name?: string;
  type?: string;
  class?: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  properties?: TiledProperty[];
};

type TiledLayer = {
  name: string;
  type: "tilelayer" | "objectgroup" | string;
  width?: number;
  height?: number;
  data?: number[];
  objects?: TiledObject[];
};

export type TiledJsonMap = {
  width: number;
  height: number;
  tilewidth: number;
  tileheight: number;
  layers: TiledLayer[];
  properties?: TiledProperty[];
};

function getProp(
  props: TiledProperty[] | undefined,
  name: string
): unknown {
  return props?.find((p) => p.name === name)?.value;
}

/**
 * Parses standard Tiled JSON (.json / .tmj) exports into a reusable RoomBlueprint,
 * merging horizontal solid tiles into minimal collision rectangles.
 */
export class TiledMapLoader {
  private readonly cache = new Map<string, RoomBlueprint>();

  async load(url: string, fallback: RoomBlueprint): Promise<RoomBlueprint> {
    const cached = this.cache.get(url);
    if (cached) {
      return cached;
    }

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to fetch Tiled map: ${url}`);
    }
    const json = (await response.json()) as TiledJsonMap;
    const blueprint = TiledMapLoader.parse(json, fallback);
    this.cache.set(url, blueprint);
    return blueprint;
  }

  static parse(json: TiledJsonMap, base: RoomBlueprint): RoomBlueprint {
    const worldWidth = json.width * json.tilewidth;
    const worldHeight = json.height * json.tileheight;

    const colliders: ColliderBlockSpec[] = [];
    const climbZones: RectBounds[] = [];
    const waterZones: RectBounds[] = [];
    const metalZones: RectBounds[] = [];
    const hideZones: RectBounds[] = [];
    const enemies: LevelEnemySpawnSpec[] = [];
    const hazards: LevelHazardSpec[] = [];
    const checkpoints: LevelCheckpointSpec[] = [];
    const secretPaths: LevelSecretSpec[] = [];
    const transitions: LevelTransitionSpec[] = [];
    const spawns: Record<string, RoomSpawnPair> = { ...base.spawns };

    let plateA = base.plates[0] ? { ...base.plates[0] } : null;
    let plateB = base.plates[1] ? { ...base.plates[1] } : null;
    let door = base.door ? { ...base.door } : null;
    let crystal = base.crystal ? { ...base.crystal } : null;

    for (const layer of json.layers) {
      const layerName = layer.name.toLowerCase();

      if (
        layer.type === "tilelayer" &&
        (layerName.includes("collision") || layerName.includes("solid")) &&
        Array.isArray(layer.data)
      ) {
        const cols = layer.width ?? json.width;
        const rows = layer.height ?? json.height;
        colliders.push(
          ...TiledMapLoader.mergeSolidTiles(
            layer.data,
            cols,
            rows,
            json.tilewidth,
            json.tileheight
          )
        );
        continue;
      }

      if (layer.type !== "objectgroup" || !Array.isArray(layer.objects)) {
        continue;
      }

      for (const obj of layer.objects) {
        const kind = (obj.type || obj.class || obj.name || "").toLowerCase();
        const w = obj.width ?? 36;
        const h = obj.height ?? 36;

        if (layerName.includes("collision") || kind === "solid") {
          colliders.push({
            left: obj.x,
            top: obj.y,
            width: w,
            height: h,
            mossyTop: Boolean(getProp(obj.properties, "mossyTop")),
            cracked: getProp(obj.properties, "cracked") !== false,
          });
        } else if (layerName.includes("spawn") || kind.startsWith("spawn")) {
          const spawnKey = String(
            getProp(obj.properties, "spawnKey") ?? "default"
          );
          const slot = String(getProp(obj.properties, "slot") ?? obj.name ?? "");
          if (!spawns[spawnKey]) {
            spawns[spawnKey] = {
              spawnA: { x: obj.x, y: obj.y },
              spawnB: { x: obj.x + 60, y: obj.y },
            };
          }
          if (slot.toLowerCase().includes("b") || slot.includes("2")) {
            spawns[spawnKey].spawnB = { x: obj.x, y: obj.y };
          } else {
            spawns[spawnKey].spawnA = { x: obj.x, y: obj.y };
          }
        } else if (kind === "plate_a") {
          plateA = { id: "plate_a", x: obj.x + w / 2, y: obj.y, width: w, height: h };
        } else if (kind === "plate_b") {
          plateB = { id: "plate_b", x: obj.x + w / 2, y: obj.y, width: w, height: h };
        } else if (kind === "sealed_door" || kind === "door") {
          door = { x: obj.x + w / 2, y: obj.y, width: w, height: h };
        } else if (kind === "crystal" || kind === "resonance_crystal") {
          crystal = { x: obj.x, y: obj.y };
        } else if (layerName.includes("enem") || kind === "enemy_spawn") {
          enemies.push({
            id: obj.name || `enemy_${enemies.length + 1}`,
            startX: obj.x,
            y: obj.y,
          });
        } else if (layerName.includes("hazard") || kind === "thorns" || kind === "acid_pool") {
          hazards.push({
            id: obj.name || `hazard_${hazards.length + 1}`,
            kind: kind === "acid_pool" ? "acid_pool" : "thorns",
            x: obj.x,
            y: obj.y,
            width: w,
            height: h,
          });
        } else if (layerName.includes("checkpoint") || kind === "checkpoint") {
          checkpoints.push({
            id: obj.name || `cp_${checkpoints.length + 1}`,
            x: obj.x,
            y: obj.y,
          });
        } else if (layerName.includes("secret") || kind === "secret_path") {
          secretPaths.push({
            id: obj.name || `secret_${secretPaths.length + 1}`,
            x: obj.x,
            y: obj.y,
            width: w,
            height: h,
          });
        } else if (layerName.includes("transition") || kind === "transition") {
          transitions.push({
            id: obj.name || `trans_${transitions.length + 1}`,
            x: obj.x + w / 2,
            y: obj.y,
            width: w,
            height: h,
            requiresDoor: getProp(obj.properties, "requiresDoor") !== false,
            targetRoomId: String(
              getProp(obj.properties, "targetRoomId") ?? base.roomId
            ),
            targetSpawnKey: String(
              getProp(obj.properties, "targetSpawnKey") ?? "default"
            ),
          });
        } else if (kind === "water") {
          waterZones.push({ x: obj.x, y: obj.y, width: w, height: h });
        } else if (kind === "climb") {
          climbZones.push({ x: obj.x, y: obj.y, width: w, height: h });
        } else if (kind === "metal") {
          metalZones.push({ x: obj.x, y: obj.y, width: w, height: h });
        } else if (kind === "hide") {
          hideZones.push({ x: obj.x, y: obj.y, width: w, height: h });
        }
      }
    }

    const audio: RoomAudioConfig = { ...base.audio };
    const theme: RoomThemeConfig = { ...base.theme };

    return {
      ...base,
      worldWidth,
      worldHeight,
      spawns,
      colliders: colliders.length > 0 ? colliders : base.colliders,
      climbZones: climbZones.length > 0 ? climbZones : base.climbZones,
      waterZones: waterZones.length > 0 ? waterZones : base.waterZones,
      metalZones: metalZones.length > 0 ? metalZones : base.metalZones,
      hideZones: hideZones.length > 0 ? hideZones : base.hideZones,
      plates: [plateA, plateB].filter(
        (p): p is { id: "plate_a" | "plate_b"; x: number; y: number; width: number; height: number } =>
          Boolean(p)
      ),
      door,
      crystal,
      enemies: enemies.length > 0 ? enemies : base.enemies,
      hazards: hazards.length > 0 ? hazards : base.hazards,
      checkpoints: checkpoints.length > 0 ? checkpoints : base.checkpoints,
      secretPaths: secretPaths.length > 0 ? secretPaths : base.secretPaths,
      transitions: transitions.length > 0 ? transitions : base.transitions,
      audio,
      theme,
    };
  }

  private static mergeSolidTiles(
    data: number[],
    cols: number,
    rows: number,
    tileW: number,
    tileH: number
  ): ColliderBlockSpec[] {
    const rects: ColliderBlockSpec[] = [];

    for (let row = 0; row < rows; row += 1) {
      let runStart = -1;
      for (let col = 0; col <= cols; col += 1) {
        const solid = col < cols && data[row * cols + col] > 0;
        if (solid && runStart === -1) {
          runStart = col;
        } else if (!solid && runStart !== -1) {
          const tileCount = col - runStart;
          rects.push({
            left: runStart * tileW,
            top: row * tileH,
            width: tileCount * tileW,
            height: tileH,
            cracked: true,
          });
          runStart = -1;
        }
      }
    }

    return rects;
  }
}
