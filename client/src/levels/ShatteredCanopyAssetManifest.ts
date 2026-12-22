import Phaser from "phaser";
import { ensureShelterAssetsLoaded } from "./ShelterAssetManifest";

export const SHATTERED_CANOPY_ASSET_KEYS = {
  BG_FAR: "shattered-canopy-bg-far",
  CENTERPIECE: "shattered-canopy-arena-centerpiece",
  CLIFFS: "shattered-canopy-cliffs-and-island",
  SHEET_PLATFORMS: "shattered-canopy-sheet-platforms",
  SHEET_ARCHITECTURE: "shattered-canopy-sheet-architecture",
  SHEET_WATER: "shattered-canopy-sheet-water",
  WATER_SEAMLESS: "shattered-canopy-water-seamless",
} as const;

export type ShatteredCanopyFrameSpec = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export const SC_CENTERPIECE_FRAMES: Record<string, ShatteredCanopyFrameSpec> = {
  sc_world_tree_canopy: { x: 0, y: 0, width: 1080, height: 1024 },
};

export const SC_CLIFF_FRAMES: Record<string, ShatteredCanopyFrameSpec> = {
  sc_left_cliff: { x: 60, y: 8, width: 559, height: 1008 },
  sc_right_cliff: { x: 1439, y: 8, width: 549, height: 1008 },
};

// Exact connected-component bounding boxes from supplied 1024x576 Platforms Sheet
export const SC_PLATFORM_SHEET_FRAMES: Record<string, ShatteredCanopyFrameSpec> = {
  plat_moss_round: { x: 38, y: 45, width: 226, height: 149 },
  plat_central_arena: { x: 323, y: 75, width: 378, height: 214 },
  plat_wood_plank: { x: 705, y: 37, width: 101, height: 67 },
  plat_small_crimson: { x: 847, y: 45, width: 122, height: 60 },
  plat_wide_crimson: { x: 744, y: 125, width: 244, height: 100 },
  plat_root_island: { x: 180, y: 197, width: 150, height: 125 },
  plat_tiny_crimson: { x: 715, y: 252, width: 75, height: 62 },
  plat_stairs_right: { x: 28, y: 236, width: 176, height: 96 },
  plat_stairs_left: { x: 821, y: 236, width: 176, height: 96 },
  plat_arch_ledge_left: { x: 16, y: 355, width: 135, height: 140 },
  plat_arch_ledge_right: { x: 885, y: 355, width: 122, height: 133 },
  plat_waterfall_ledge: { x: 194, y: 349, width: 189, height: 131 },
  plat_carved_bridge: { x: 423, y: 326, width: 178, height: 87 },
  plat_vine_long: { x: 646, y: 302, width: 44, height: 250 },
  plat_vine_short: { x: 821, y: 358, width: 42, height: 187 },
  plat_pillar_vine: { x: 710, y: 365, width: 98, height: 180 },
  plat_mound_moss: { x: 80, y: 466, width: 183, height: 87 },
  plat_mound_crystal: { x: 287, y: 471, width: 124, height: 76 },
  plat_mound_roots: { x: 450, y: 465, width: 163, height: 89 },
};

// Exact connected-component bounding boxes from supplied 1024x576 Architecture Sheet
export const SC_ARCH_SHEET_FRAMES: Record<string, ShatteredCanopyFrameSpec> = {
  arch_eclipse_ring: { x: 16, y: 25, width: 255, height: 171 },
  arch_gothic_left: { x: 279, y: 27, width: 146, height: 169 },
  arch_gothic_right: { x: 436, y: 35, width: 151, height: 161 },
  portal_cyan: { x: 592, y: 55, width: 141, height: 141 },
  portal_golden: { x: 744, y: 58, width: 109, height: 136 },
  banner_purple_1: { x: 858, y: 59, width: 75, height: 134 },
  banner_purple_2: { x: 933, y: 59, width: 75, height: 135 },
  canopy_crimson_bough: { x: 16, y: 221, width: 291, height: 204 },
  canopy_weeping_branch: { x: 287, y: 238, width: 181, height: 185 },
  roots_tangled: { x: 471, y: 232, width: 222, height: 196 },
  vine_red_ivy: { x: 682, y: 232, width: 116, height: 224 },
  vines_hanging_1: { x: 813, y: 232, width: 192, height: 109 },
  vines_hanging_2: { x: 815, y: 336, width: 190, height: 96 },
  crystal_purple_large: { x: 24, y: 422, width: 126, height: 134 },
  crystal_purple_med: { x: 165, y: 450, width: 92, height: 104 },
  crystal_cyan_small: { x: 271, y: 479, width: 77, height: 75 },
  statue_wolf: { x: 601, y: 468, width: 68, height: 87 },
  brazier_fire: { x: 684, y: 459, width: 53, height: 94 },
  chest_treasure: { x: 752, y: 500, width: 64, height: 54 },
  runestone_tablet: { x: 828, y: 464, width: 69, height: 90 },
  mushrooms_glowing: { x: 902, y: 466, width: 103, height: 87 },
};

// Exact connected-component bounding boxes from supplied 1024x576 Water Sheet
export const SC_WATER_SHEET_FRAMES: Record<string, ShatteredCanopyFrameSpec> = {
  water_fall_tile: { x: 19, y: 19, width: 131, height: 137 },
  water_fall_spout: { x: 169, y: 19, width: 111, height: 137 },
  water_fall_straight: { x: 286, y: 19, width: 128, height: 137 },
  water_fall_arc: { x: 413, y: 18, width: 84, height: 138 },
  water_fall_impact: { x: 507, y: 37, width: 133, height: 120 },
  water_splash_crown: { x: 651, y: 80, width: 117, height: 77 },
  water_mist_puff: { x: 785, y: 42, width: 99, height: 114 },
  water_splash_small: { x: 903, y: 80, width: 93, height: 77 },
  water_surface_a: { x: 19, y: 187, width: 221, height: 102 },
  water_surface_b: { x: 258, y: 188, width: 221, height: 101 },
  water_ripple_ring: { x: 497, y: 215, width: 128, height: 49 },
  water_wave_crest: { x: 640, y: 190, width: 150, height: 99 },
  water_submerged_rock: { x: 19, y: 317, width: 173, height: 116 },
  water_sunken_bridge: { x: 210, y: 324, width: 207, height: 109 },
  water_sunken_pillar: { x: 435, y: 310, width: 148, height: 123 },
  water_stepping_stone: { x: 602, y: 361, width: 172, height: 72 },
  water_seabed_strip: { x: 793, y: 366, width: 212, height: 67 },
  water_submerged_roots: { x: 19, y: 451, width: 218, height: 110 },
  water_coral_cyan: { x: 271, y: 467, width: 99, height: 94 },
  water_fern_purple: { x: 410, y: 468, width: 124, height: 93 },
  water_crystals_sub: { x: 573, y: 461, width: 113, height: 100 },
  water_kelp: { x: 727, y: 458, width: 117, height: 103 },
  water_mushrooms_sub: { x: 883, y: 466, width: 122, height: 95 },
};

const ASSET_URLS: Array<[string, string]> = [
  [SHATTERED_CANOPY_ASSET_KEYS.BG_FAR, "/assets/shattered_canopy/sc_bg_far.png"],
  [SHATTERED_CANOPY_ASSET_KEYS.CENTERPIECE, "/assets/shattered_canopy/sc_arena_centerpiece.png"],
  [SHATTERED_CANOPY_ASSET_KEYS.CLIFFS, "/assets/shattered_canopy/sc_cliffs_and_island.png"],
  [SHATTERED_CANOPY_ASSET_KEYS.SHEET_PLATFORMS, "/assets/shattered_canopy/sc_sheet_platforms.png"],
  [SHATTERED_CANOPY_ASSET_KEYS.SHEET_ARCHITECTURE, "/assets/shattered_canopy/sc_sheet_architecture.png"],
  [SHATTERED_CANOPY_ASSET_KEYS.SHEET_WATER, "/assets/shattered_canopy/sc_sheet_water.png"],
  [SHATTERED_CANOPY_ASSET_KEYS.WATER_SEAMLESS, "/assets/shattered_canopy/sc_water_seamless.png"],
];

let pendingCanopyLoad: Promise<void> | null = null;

export function registerShatteredCanopyAtlasFrames(scene: Phaser.Scene): boolean {
  const specs: Array<[string, Record<string, ShatteredCanopyFrameSpec>]> = [
    [SHATTERED_CANOPY_ASSET_KEYS.CENTERPIECE, SC_CENTERPIECE_FRAMES],
    [SHATTERED_CANOPY_ASSET_KEYS.CLIFFS, SC_CLIFF_FRAMES],
    [SHATTERED_CANOPY_ASSET_KEYS.SHEET_PLATFORMS, SC_PLATFORM_SHEET_FRAMES],
    [SHATTERED_CANOPY_ASSET_KEYS.SHEET_ARCHITECTURE, SC_ARCH_SHEET_FRAMES],
    [SHATTERED_CANOPY_ASSET_KEYS.SHEET_WATER, SC_WATER_SHEET_FRAMES],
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
