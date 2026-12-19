import Phaser from "phaser";
import { ensureShelterAssetsLoaded } from "./ShelterAssetManifest";

export const SHATTERED_CANOPY_ASSET_KEYS = {
  BG_FAR: "shattered-canopy-bg-far",
  CENTERPIECE: "shattered-canopy-arena-centerpiece",
  ARCH: "shattered-canopy-architecture",
  PROPS: "shattered-canopy-props",
} as const;

export type ShatteredCanopyFrameSpec = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export const SC_CENTERPIECE_FRAMES: Record<string, ShatteredCanopyFrameSpec> = {
  sc_world_tree_canopy: { x: 0, y: 0, width: 1080, height: 1024 },
  sc_eclipse_arch: { x: 1080, y: 0, width: 720, height: 720 },
  sc_arena_rune_floor: { x: 1080, y: 720, width: 720, height: 304 },
};

export const SC_ARCH_FRAMES: Record<string, ShatteredCanopyFrameSpec> = {
  sc_gothic_colonnade: { x: 0, y: 0, width: 620, height: 600 },
  sc_portal_cyan: { x: 620, y: 0, width: 360, height: 440 },
  sc_portal_golden: { x: 980, y: 0, width: 360, height: 440 },
  sc_ruined_staircase: { x: 1340, y: 0, width: 560, height: 340 },
  sc_broken_pillar: { x: 0, y: 600, width: 280, height: 424 },
  sc_canopy_bough_left: { x: 280, y: 600, width: 680, height: 424 },
  sc_banner_canopy: { x: 960, y: 440, width: 220, height: 520 },
  sc_floating_island_ruin: { x: 1350, y: 340, width: 345, height: 340 },
  sc_waterfall_crest: { x: 1700, y: 340, width: 348, height: 684 },
};

export const SC_PROP_FRAMES: Record<string, ShatteredCanopyFrameSpec> = {
  sc_platform_crimson_stone: { x: 0, y: 0, width: 640, height: 260 },
  sc_arena_plinth_pedestal: { x: 640, y: 0, width: 460, height: 340 },
  sc_amethyst_cluster: { x: 1100, y: 0, width: 320, height: 300 },
  sc_crimson_flora: { x: 1100, y: 300, width: 380, height: 300 },
  sc_corrupted_root_thorns: { x: 0, y: 260, width: 460, height: 280 },
  sc_hanging_roots_long: { x: 460, y: 260, width: 320, height: 764 },
  sc_echo_bridge_stone: { x: 780, y: 600, width: 560, height: 220 },
};

const ASSET_URLS: Array<[string, string]> = [
  [SHATTERED_CANOPY_ASSET_KEYS.BG_FAR, "/assets/shattered_canopy/sc_bg_far.png"],
  [SHATTERED_CANOPY_ASSET_KEYS.CENTERPIECE, "/assets/shattered_canopy/sc_arena_centerpiece.png"],
  [SHATTERED_CANOPY_ASSET_KEYS.ARCH, "/assets/shattered_canopy/sc_architecture.png"],
  [SHATTERED_CANOPY_ASSET_KEYS.PROPS, "/assets/shattered_canopy/sc_canopy_props.png"],
];

let pendingCanopyLoad: Promise<void> | null = null;

export function registerShatteredCanopyAtlasFrames(scene: Phaser.Scene): boolean {
  const specs: Array<[string, Record<string, ShatteredCanopyFrameSpec>]> = [
    [SHATTERED_CANOPY_ASSET_KEYS.CENTERPIECE, SC_CENTERPIECE_FRAMES],
    [SHATTERED_CANOPY_ASSET_KEYS.ARCH, SC_ARCH_FRAMES],
    [SHATTERED_CANOPY_ASSET_KEYS.PROPS, SC_PROP_FRAMES],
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

export async function ensureShatteredCanopyAssetsLoaded(scene: Phaser.Scene): Promise<void> {
  await ensureShelterAssetsLoaded(scene);

  const missing = ASSET_URLS.filter(([key]) => !scene.textures.exists(key));
  if (missing.length === 0) {
    registerShatteredCanopyAtlasFrames(scene);
    return;
  }

  if (!pendingCanopyLoad) {
    pendingCanopyLoad = new Promise<void>((resolve) => {
      for (const [key, url] of missing) {
        scene.load.image(key, url);
      }
      const onComplete = () => {
        scene.load.off("loaderror", onError);
        registerShatteredCanopyAtlasFrames(scene);
        pendingCanopyLoad = null;
        resolve();
      };
      const onError = (file: Phaser.Loader.File) => {
        console.warn(`[ShatteredCanopy] Failed loading asset: ${file.key}`);
      };
      scene.load.once("complete", onComplete);
      scene.load.on("loaderror", onError);
      scene.load.start();
    });
  }

  return pendingCanopyLoad;
}
