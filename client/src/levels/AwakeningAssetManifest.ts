import Phaser from "phaser";
import { ensureShelterAssetsLoaded } from "./ShelterAssetManifest";

export const AWAKENING_ASSET_KEYS = {
  NATURE_RUINS: "awakening-nature-ruins",
  BG_PANORAMIC: "awakening-bg-panoramic",
  TEMPLE_PACK: "awakening-temple-pack",
} as const;

export type AwakeningFrameSpec = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export const AWAKENING_NATURE_FRAMES: Record<string, AwakeningFrameSpec> = {
  awk_ceiling_arch: { x: 0, y: 0, width: 760, height: 480 },
  awk_waterfall_spout: { x: 760, y: 0, width: 560, height: 520 },
  awk_broken_ring: { x: 1320, y: 0, width: 600, height: 520 },
  awk_hanging_vine_curved: { x: 0, y: 480, width: 640, height: 600 },
  awk_climb_grip_vine: { x: 640, y: 520, width: 640, height: 560 },
  awk_crystal_altar: { x: 1280, y: 520, width: 640, height: 560 },
};

export const AWAKENING_TEMPLE_FRAMES: Record<string, AwakeningFrameSpec> = {
  awk_leafy_ceiling: { x: 0, y: 0, width: 620, height: 440 },
  awk_oculus_waterfall: { x: 682, y: 4, width: 316, height: 248 },
  awk_golden_doorway: { x: 1082, y: 12, width: 436, height: 460 },
  awk_masonry_slab: { x: 1546, y: 24, width: 496, height: 306 },
  awk_fluted_pillar: { x: 0, y: 460, width: 320, height: 564 },
  awk_sun_pedestal: { x: 404, y: 786, width: 312, height: 228 },
  awk_moon_pedestal: { x: 808, y: 678, width: 464, height: 336 },
  awk_crystal_flora: { x: 1280, y: 500, width: 520, height: 524 },
};

const ASSET_URLS: Array<[string, string]> = [
  [AWAKENING_ASSET_KEYS.NATURE_RUINS, "/assets/awakening/awakening_nature_ruins.png"],
  [AWAKENING_ASSET_KEYS.BG_PANORAMIC, "/assets/awakening/awakening_bg_panoramic.png"],
  [AWAKENING_ASSET_KEYS.TEMPLE_PACK, "/assets/awakening/awakening_temple_pack.png"],
];

let pendingAwakeningLoad: Promise<void> | null = null;

export function registerAwakeningAtlasFrames(scene: Phaser.Scene): boolean {
  const specs: Array<[string, Record<string, AwakeningFrameSpec>]> = [
    [AWAKENING_ASSET_KEYS.NATURE_RUINS, AWAKENING_NATURE_FRAMES],
    [AWAKENING_ASSET_KEYS.TEMPLE_PACK, AWAKENING_TEMPLE_FRAMES],
  ];
  for (const [key, frames] of specs) {
    const tex = scene.textures.get(key);
    if (!tex || tex.key === "__MISSING") {
      return false;
    }
    for (const [name, f] of Object.entries(frames)) {
      if (!tex.has(name)) {
        tex.add(name, 0, f.x, f.y, f.width, f.height);
      }
    }
  }
  return true;
}

export async function ensureAwakeningAssetsLoaded(scene: Phaser.Scene): Promise<void> {
  await ensureShelterAssetsLoaded(scene);

  const missing = ASSET_URLS.filter(([key]) => !scene.textures.exists(key));
  if (missing.length === 0) {
    registerAwakeningAtlasFrames(scene);
    return;
  }

  if (!pendingAwakeningLoad) {
    pendingAwakeningLoad = new Promise<void>((resolve) => {
      for (const [key, url] of missing) {
        scene.load.image(key, url);
      }
      const onComplete = () => {
        scene.load.off("loaderror", onError);
        registerAwakeningAtlasFrames(scene);
        pendingAwakeningLoad = null;
        resolve();
      };
      const onError = (file: Phaser.Loader.File) => {
        console.warn(`[Awakening] Failed loading asset: ${file.key}`);
      };
      scene.load.once("complete", onComplete);
      scene.load.on("loaderror", onError);
      scene.load.start();
    });
  }

  return pendingAwakeningLoad;
}
