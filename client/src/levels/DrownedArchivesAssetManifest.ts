import Phaser from "phaser";
import { ensureShelterAssetsLoaded } from "./ShelterAssetManifest";

export const DROWNED_ARCHIVES_ASSET_KEYS = {
  BG_FAR: "drowned-archives-bg-far",
  ARCH: "drowned-archives-architecture",
  STACKS: "drowned-archives-rotating-stacks",
  PROPS: "drowned-archives-props",
  SHOP: "drowned-archives-curio-shop",
  ABYSSAL_VAULTS: "drowned-archives-abyssal-vaults",
  DETAILS: "drowned-archives-library-details",
  MURAL_WEST: "drowned-archives-mural-west",
  MURAL_CENTER: "drowned-archives-mural-center",
  MURAL_EAST: "drowned-archives-mural-east",
} as const;

export type DrownedArchivesFrameSpec = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export const DROWNED_ARCHIVES_ARCH_FRAMES: Record<string, DrownedArchivesFrameSpec> = {
  da_gothic_arch: { x: 0, y: 0, width: 680, height: 620 },
  da_rose_window: { x: 680, y: 0, width: 560, height: 560 },
  da_sunken_ribs: { x: 1240, y: 0, width: 808, height: 420 },
  da_ruin_pillar: { x: 0, y: 620, width: 320, height: 404 },
  da_hanging_vine_drape: { x: 320, y: 620, width: 420, height: 404 },
  da_waterwheel: { x: 740, y: 620, width: 400, height: 404 },
  da_library_alcove: { x: 1140, y: 420, width: 540, height: 604 },
  da_sluice_gate: { x: 1680, y: 420, width: 368, height: 604 },
};

export const DROWNED_ARCHIVES_STACK_FRAMES: Record<string, DrownedArchivesFrameSpec> = {
  da_astrolabe_backdrop: { x: 0, y: 0, width: 1024, height: 1024 },
  da_orbit_bookshelf: { x: 1024, y: 0, width: 576, height: 340 },
  da_ring_platform: { x: 1024, y: 340, width: 576, height: 300 },
  da_colossal_bust: { x: 1024, y: 640, width: 576, height: 384 },
};

export const DROWNED_ARCHIVES_PROP_FRAMES: Record<string, DrownedArchivesFrameSpec> = {
  da_moss_platform: { x: 0, y: 0, width: 640, height: 260 },
  da_banner_archives: { x: 640, y: 0, width: 240, height: 520 },
  da_aquatic_flora_cluster: { x: 880, y: 0, width: 400, height: 340 },
  da_lantern_brazier: { x: 1280, y: 0, width: 320, height: 340 },
  da_coral_thorn_cluster: { x: 880, y: 340, width: 440, height: 280 },
  da_water_jet_nozzle: { x: 1320, y: 340, width: 280, height: 280 },
  da_book_lectern: { x: 0, y: 260, width: 320, height: 360 },
  da_hanging_drape_roots: { x: 320, y: 260, width: 320, height: 764 },
  da_fish_silhouette_school: { x: 640, y: 620, width: 480, height: 240 },
  da_crumbling_arch_slab: { x: 1120, y: 620, width: 480, height: 404 },
};

export const DROWNED_ARCHIVES_SHOP_FRAMES: Record<string, DrownedArchivesFrameSpec> = {
  da_shop_pavilion: { x: 0, y: 0, width: 900, height: 768 },
  da_shop_keeper: { x: 900, y: 0, width: 500, height: 768 },
};

export const DROWNED_ARCHIVES_ABYSSAL_FRAMES: Record<string, DrownedArchivesFrameSpec> = {
  da_vault_observatory: { x: 0, y: 0, width: 760, height: 760 },
  da_vault_statue_giant: { x: 760, y: 0, width: 520, height: 720 },
  da_vault_collapsed_tower: { x: 1280, y: 0, width: 520, height: 620 },
  da_vault_treasure_chest: { x: 760, y: 720, width: 340, height: 304 },
  da_vault_pressure_piston: { x: 1100, y: 620, width: 340, height: 404 },
  da_vault_abyssal_flora: { x: 1440, y: 620, width: 360, height: 404 },
};

export const DROWNED_ARCHIVES_DETAIL_FRAMES: Record<string, DrownedArchivesFrameSpec> = {
  da_ruined_bookshelf: { x: 0, y: 0, width: 512, height: 512 },
  da_scholar_desk: { x: 512, y: 0, width: 512, height: 512 },
  da_brass_clockwork: { x: 1024, y: 0, width: 512, height: 512 },
  da_inscribed_column: { x: 0, y: 512, width: 512, height: 512 },
  da_relic_display_case: { x: 512, y: 512, width: 512, height: 512 },
  da_mural_archway: { x: 1024, y: 512, width: 512, height: 512 },
};

const ASSET_URLS: Array<[string, string]> = [
  [DROWNED_ARCHIVES_ASSET_KEYS.BG_FAR, "/assets/drowned_archives/da_bg_far.png"],
  [DROWNED_ARCHIVES_ASSET_KEYS.ARCH, "/assets/drowned_archives/da_architecture.png"],
  [DROWNED_ARCHIVES_ASSET_KEYS.STACKS, "/assets/drowned_archives/da_rotating_stacks.png"],
  [DROWNED_ARCHIVES_ASSET_KEYS.PROPS, "/assets/drowned_archives/da_archive_props.png"],
  [DROWNED_ARCHIVES_ASSET_KEYS.SHOP, "/assets/drowned_archives/da_curio_shop.png"],
  [DROWNED_ARCHIVES_ASSET_KEYS.ABYSSAL_VAULTS, "/assets/drowned_archives/da_abyssal_vaults.png"],
  [DROWNED_ARCHIVES_ASSET_KEYS.DETAILS, "/assets/drowned_archives/da_library_details.png"],
  [DROWNED_ARCHIVES_ASSET_KEYS.MURAL_WEST, "/assets/drowned_archives/da_mural_west.png"],
  [DROWNED_ARCHIVES_ASSET_KEYS.MURAL_CENTER, "/assets/drowned_archives/da_mural_center.png"],
  [DROWNED_ARCHIVES_ASSET_KEYS.MURAL_EAST, "/assets/drowned_archives/da_mural_east.png"],
];

let pendingArchivesLoad: Promise<void> | null = null;

export function registerDrownedArchivesAtlasFrames(scene: Phaser.Scene): boolean {
  const specs: Array<[string, Record<string, DrownedArchivesFrameSpec>]> = [
    [DROWNED_ARCHIVES_ASSET_KEYS.ARCH, DROWNED_ARCHIVES_ARCH_FRAMES],
    [DROWNED_ARCHIVES_ASSET_KEYS.STACKS, DROWNED_ARCHIVES_STACK_FRAMES],
    [DROWNED_ARCHIVES_ASSET_KEYS.PROPS, DROWNED_ARCHIVES_PROP_FRAMES],
    [DROWNED_ARCHIVES_ASSET_KEYS.SHOP, DROWNED_ARCHIVES_SHOP_FRAMES],
    [DROWNED_ARCHIVES_ASSET_KEYS.ABYSSAL_VAULTS, DROWNED_ARCHIVES_ABYSSAL_FRAMES],
    [DROWNED_ARCHIVES_ASSET_KEYS.DETAILS, DROWNED_ARCHIVES_DETAIL_FRAMES],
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

export async function ensureDrownedArchivesAssetsLoaded(scene: Phaser.Scene): Promise<void> {
  await ensureShelterAssetsLoaded(scene);

  const missing = ASSET_URLS.filter(([key]) => !scene.textures.exists(key));
  if (missing.length === 0) {
    registerDrownedArchivesAtlasFrames(scene);
    return;
  }

  if (!pendingArchivesLoad) {
    pendingArchivesLoad = new Promise<void>((resolve) => {
      for (const [key, url] of missing) {
        scene.load.image(key, url);
      }
      const onComplete = () => {
        scene.load.off("loaderror", onError);
        registerDrownedArchivesAtlasFrames(scene);
        pendingArchivesLoad = null;
        resolve();
      };
      const onError = (file: Phaser.Loader.File) => {
        console.warn(`[DrownedArchives] Failed loading asset: ${file.key}`);
      };
      scene.load.once("complete", onComplete);
      scene.load.on("loaderror", onError);
      scene.load.start();
    });
  }

  return pendingArchivesLoad;
}
