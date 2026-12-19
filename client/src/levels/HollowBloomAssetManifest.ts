import Phaser from "phaser";
import { ensureShelterAssetsLoaded } from "./ShelterAssetManifest";

export const HOLLOW_BLOOM_ASSET_KEYS = {
  BG_FAR: "hollow-bloom-bg-far",
  MUSH_PROPS: "hollow-bloom-mushrooms-props",
  ARCH: "hollow-bloom-architecture",
  GREENHOUSE: "hollow-bloom-greenhouse",
  ARENA_LOTUS: "hollow-bloom-arena-lotus",
} as const;

export type HollowBloomFrameSpec = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export const HOLLOW_BLOOM_PROP_FRAMES: Record<string, HollowBloomFrameSpec> = {
  hb_mush_giant_A: { x: 0, y: 0, width: 768, height: 768 },
  hb_mush_giant_B: { x: 768, y: 0, width: 640, height: 768 },
  hb_mush_medium: { x: 1408, y: 0, width: 640, height: 512 },
  hb_mush_shelf: { x: 1408, y: 512, width: 640, height: 384 },
  hb_tendril_vine: { x: 1408, y: 896, width: 280, height: 640 },
  hb_thorn_briar: { x: 1688, y: 896, width: 360, height: 320 },
  hb_lotus_small: { x: 1688, y: 1216, width: 360, height: 320 },
  hb_banner_violet: { x: 0, y: 768, width: 340, height: 768 },
  hb_pillar_mossy: { x: 340, y: 768, width: 340, height: 768 },
  hb_platform_floral: { x: 680, y: 768, width: 680, height: 384 },
  hb_waterwheel_moss: { x: 680, y: 1152, width: 680, height: 384 },
};

export const HOLLOW_BLOOM_ARCH_FRAMES: Record<string, HollowBloomFrameSpec> = {
  hb_arch_support: { x: 0, y: 0, width: 720, height: 620 },
  hb_root_canopy_bough: { x: 720, y: 0, width: 860, height: 420 },
  hb_aqueduct_spout: { x: 1580, y: 0, width: 468, height: 420 },
  hb_root_wrap_left: { x: 0, y: 620, width: 680, height: 404 },
  hb_ruin_wall_arch: { x: 680, y: 420, width: 680, height: 604 },
  hb_hanging_bell_flora: { x: 1360, y: 420, width: 688, height: 604 },
};

const ASSET_URLS: Array<[string, string]> = [
  [HOLLOW_BLOOM_ASSET_KEYS.BG_FAR, "/assets/hollow_bloom/bloom_bg_far.png"],
  [HOLLOW_BLOOM_ASSET_KEYS.MUSH_PROPS, "/assets/hollow_bloom/bloom_mushrooms_props.png"],
  [HOLLOW_BLOOM_ASSET_KEYS.ARCH, "/assets/hollow_bloom/bloom_architecture.png"],
  [HOLLOW_BLOOM_ASSET_KEYS.GREENHOUSE, "/assets/hollow_bloom/bloom_greenhouse.png"],
  [HOLLOW_BLOOM_ASSET_KEYS.ARENA_LOTUS, "/assets/hollow_bloom/bloom_arena_lotus.png"],
];

let pendingBloomLoad: Promise<void> | null = null;

export function registerHollowBloomAtlasFrames(scene: Phaser.Scene): boolean {
  const propTex = scene.textures.get(HOLLOW_BLOOM_ASSET_KEYS.MUSH_PROPS);
  const archTex = scene.textures.get(HOLLOW_BLOOM_ASSET_KEYS.ARCH);
  if (!propTex || propTex.key === "__MISSING" || !archTex || archTex.key === "__MISSING") {
    return false;
  }

  for (const [name, f] of Object.entries(HOLLOW_BLOOM_PROP_FRAMES)) {
    if (!propTex.has(name)) {
      propTex.add(name, 0, f.x, f.y, f.width, f.height);
    }
  }
  for (const [name, f] of Object.entries(HOLLOW_BLOOM_ARCH_FRAMES)) {
    if (!archTex.has(name)) {
      archTex.add(name, 0, f.x, f.y, f.width, f.height);
    }
  }
  return true;
}

export async function ensureHollowBloomAssetsLoaded(scene: Phaser.Scene): Promise<void> {
  await ensureShelterAssetsLoaded(scene);

  const missing = ASSET_URLS.filter(([key]) => !scene.textures.exists(key));
  if (missing.length === 0) {
    registerHollowBloomAtlasFrames(scene);
    return;
  }

  if (!pendingBloomLoad) {
    pendingBloomLoad = new Promise<void>((resolve) => {
      for (const [key, url] of missing) {
        scene.load.image(key, url);
      }
      const onComplete = () => {
        scene.load.off("loaderror", onError);
        registerHollowBloomAtlasFrames(scene);
        pendingBloomLoad = null;
        resolve();
      };
      const onError = (file: Phaser.Loader.File) => {
        console.warn(`[HollowBloom] Failed loading asset: ${file.key}`);
      };
      scene.load.once("complete", onComplete);
      scene.load.on("loaderror", onError);
      scene.load.start();
    });
  }

  await pendingBloomLoad;
}
