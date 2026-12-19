import Phaser from "phaser";

export type ShelterTextureType = "image" | "atlas_source";

export type ShelterAtlasFrameSpec = {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Fraction from frame top (0..1) where solid walkable stone/root deck sits. */
  deckOffsetFrac?: number;
};

export type ShelterAssetEntry = {
  id: string;
  key: string;
  filename: string;
  url: string;
  purpose: string;
  textureType: ShelterTextureType;
  dimensions: { width: number; height: number };
  hasAlpha: boolean;
  intendedLayer:
    | "background_far"
    | "background_mid"
    | "background_chamber"
    | "foreground_frame"
    | "checkpoint_landmark"
    | "terrain_platforms"
    | "climb_and_supports"
    | "decorations"
    | "landmarks"
    | "effects";
  usedInRooms: string[];
  cropSafeRect?: { x: number; y: number; w: number; h: number };
  frames?: Record<string, ShelterAtlasFrameSpec>;
};

export const SHELTER_ASSET_KEYS = {
  BG_FAR: "shelter-bg-far",
  BG_MID: "shelter-bg-mid",
  BG_MID_SOFT: "shelter-bg-mid-soft",
  SAFE_ROOM: "shelter-safe-room",
  SAFE_ROOM_SOFT: "shelter-safe-room-soft",
  FG_ROOTS: "shelter-fg-roots",
  HEARTH: "shelter-hearth",
  PLATFORM_TILES: "shelter-platform-tiles",
  CLIMB_ROOTS: "shelter-climb-roots",
  DECORATIONS: "shelter-decorations",
  LANDMARKS: "shelter-landmarks",
  FX_SHEET: "shelter-fx-sheet",
  SHOP_EXTERIOR: "shelter-shop-exterior",
  SHOP_INTERIOR: "shelter-shop-interior",
  CORRUPTED_KIP: "shelter-corrupted-kip",
} as const;

/**
 * Authoritative manifest for all 10 uploaded hand-painted Shelter assets in
 * `client/public/assets/shelter/`. Zero external generated substitutions are used.
 * Note:
 * - `shelter_bg_far.png`, `shelter_bg_mid.png`, and `shelter_safe_room.png` are RGB
 *   without alpha channels; runtime soft-feathered canvas textures derive masked
 *   depth cutouts from `shelter_bg_mid.png` and `shelter_safe_room.png` so lower
 *   parallax layers remain visible behind them.
 * - All multi-item RGBA sheets have non-uniform layouts and are sliced cleanly via
 *   named frame rects, avoiding the small bottom-right Gemini mark.
 */
export const SHELTER_ASSET_MANIFEST: ShelterAssetEntry[] = [
  {
    id: "bg_far",
    key: SHELTER_ASSET_KEYS.BG_FAR,
    filename: "shelter_bg_far.png",
    url: "/assets/shelter/shelter_bg_far.png",
    purpose: "Distant hollow-tree cavern forest valley, mist, and sunken viaducts",
    textureType: "image",
    dimensions: { width: 3061, height: 1312 },
    hasAlpha: false,
    intendedLayer: "background_far",
    usedInRooms: ["room_02"],
    cropSafeRect: { x: 0, y: 0, w: 2890, h: 1185 },
  },
  {
    id: "bg_mid",
    key: SHELTER_ASSET_KEYS.BG_MID,
    filename: "shelter_bg_mid.png",
    url: "/assets/shelter/shelter_bg_mid.png",
    purpose: "Middle-distance ruined stone arches, guardian sanctums, moss stairs, and roots",
    textureType: "image",
    dimensions: { width: 3061, height: 1312 },
    hasAlpha: false,
    intendedLayer: "background_mid",
    usedInRooms: ["room_02"],
    cropSafeRect: { x: 0, y: 0, w: 2890, h: 1185 },
  },
  {
    id: "safe_room",
    key: SHELTER_ASSET_KEYS.SAFE_ROOM,
    filename: "shelter_safe_room.png",
    url: "/assets/shelter/shelter_safe_room.png",
    purpose: "Sanctuary vaulted tree-root hearth hall backdrop framing safe resting zone",
    textureType: "image",
    dimensions: { width: 3061, height: 1312 },
    hasAlpha: false,
    intendedLayer: "background_chamber",
    usedInRooms: ["room_02"],
    cropSafeRect: { x: 180, y: 0, w: 2660, h: 1185 },
  },
  {
    id: "fg_roots",
    key: SHELTER_ASSET_KEYS.FG_ROOTS,
    filename: "shelter_fg_roots.png",
    url: "/assets/shelter/shelter_fg_roots.png",
    purpose: "Transparent-center ancient root & mossy stone archway framing edges subtly",
    textureType: "image",
    dimensions: { width: 3061, height: 1312 },
    hasAlpha: true,
    intendedLayer: "foreground_frame",
    usedInRooms: ["room_02"],
    cropSafeRect: { x: 0, y: 0, w: 2890, h: 1200 },
  },
  {
    id: "hearth",
    key: SHELTER_ASSET_KEYS.HEARTH,
    filename: "shelter_hearth.png",
    url: "/assets/shelter/shelter_hearth.png",
    purpose: "Hand-painted Sanctuary Hearth monument & checkpoint shrine",
    textureType: "atlas_source",
    dimensions: { width: 2048, height: 2048 },
    hasAlpha: true,
    intendedLayer: "checkpoint_landmark",
    usedInRooms: ["room_02"],
    frames: {
      hearth_shrine: { x: 88, y: 192, w: 1858, h: 1691, deckOffsetFrac: 0.96 },
    },
  },
  {
    id: "platform_tiles",
    key: SHELTER_ASSET_KEYS.PLATFORM_TILES,
    filename: "shelter_platform_tiles.png",
    url: "/assets/shelter/shelter_platform_tiles.png",
    purpose: "Moss-topped stone slabs, root-braced shelves, curved root branches, steps, and pillar walls",
    textureType: "atlas_source",
    dimensions: { width: 2720, height: 1530 },
    hasAlpha: true,
    intendedLayer: "terrain_platforms",
    usedInRooms: ["room_02"],
    frames: {
      plat_moss_long: { x: 160, y: 145, w: 995, h: 375, deckOffsetFrac: 0.16 },
      plat_moss_med: { x: 1275, y: 165, w: 700, h: 340, deckOffsetFrac: 0.126 },
      plat_moss_small: { x: 2095, y: 180, w: 455, h: 235, deckOffsetFrac: 0.115 },
      plat_crumbled_right: { x: 155, y: 610, w: 520, h: 405, deckOffsetFrac: 0.126 },
      plat_thin_slab: { x: 810, y: 650, w: 490, h: 285, deckOffsetFrac: 0.102 },
      plat_root_supported: { x: 1425, y: 625, w: 525, h: 390, deckOffsetFrac: 0.062 },
      plat_root_branch: { x: 2015, y: 620, w: 595, h: 370, deckOffsetFrac: 0.13 },
      plat_stone_steps: { x: 565, y: 1155, w: 340, h: 195, deckOffsetFrac: 0.097 },
      plat_broken_stair: { x: 1065, y: 1070, w: 510, h: 360, deckOffsetFrac: 0.147 },
      plat_pillar_wall: { x: 1780, y: 1050, w: 295, h: 380, deckOffsetFrac: 0.053 },
    },
  },
  {
    id: "climb_roots",
    key: SHELTER_ASSET_KEYS.CLIMB_ROOTS,
    filename: "shelter_climb_roots.png",
    url: "/assets/shelter/shelter_climb_roots.png",
    purpose: "Climbable vines, braided root ropes, rooted stone columns, horizontal branches, and structural trunks",
    textureType: "atlas_source",
    dimensions: { width: 2720, height: 1530 },
    hasAlpha: true,
    intendedLayer: "climb_and_supports",
    usedInRooms: ["room_02"],
    frames: {
      climb_trunk_thick: { x: 95, y: 90, w: 360, h: 1365 },
      climb_vine_twisted: { x: 485, y: 90, w: 315, h: 1365 },
      climb_rope_vine: { x: 825, y: 90, w: 175, h: 1280 },
      climb_stone_roots: { x: 1035, y: 90, w: 505, h: 1365 },
      climb_branch_horiz: { x: 1570, y: 100, w: 635, h: 370 },
      climb_fork_trunk: { x: 1535, y: 555, w: 565, h: 895 },
      climb_arch_root: { x: 1890, y: 90, w: 750, h: 1365 },
    },
  },
  {
    id: "decorations",
    key: SHELTER_ASSET_KEYS.DECORATIONS,
    filename: "shelter_decorations.png",
    url: "/assets/shelter/shelter_decorations.png",
    purpose: "Amber crystals, glowing cyan ferns, fallen statue head, lantern, runes, hanging vines, waterfall, pillars, vase, fungi, and moss tufts",
    textureType: "atlas_source",
    dimensions: { width: 2720, height: 1530 },
    hasAlpha: true,
    intendedLayer: "decorations",
    usedInRooms: ["room_02"],
    frames: {
      dec_amber_crystal: { x: 195, y: 205, w: 290, h: 295 },
      dec_cyan_fern: { x: 620, y: 140, w: 375, h: 360 },
      dec_statue_head: { x: 1100, y: 145, w: 570, h: 375 },
      dec_lantern: { x: 1775, y: 190, w: 240, h: 305 },
      dec_rune_stone: { x: 2180, y: 155, w: 355, h: 365 },
      dec_hanging_vines: { x: 145, y: 630, w: 475, h: 435 },
      dec_waterfall_prop: { x: 705, y: 625, w: 360, h: 510 },
      dec_broken_pillar: { x: 1200, y: 625, w: 330, h: 790 },
      dec_rooted_vase: { x: 1730, y: 655, w: 315, h: 385 },
      dec_shrooms_cyan: { x: 2175, y: 720, w: 187, h: 240 },
      dec_shrooms_amber: { x: 2366, y: 795, w: 192, h: 235 },
      dec_moss_floor: { x: 140, y: 1145, w: 955, h: 265 },
      dec_moss_ledges: { x: 1625, y: 1145, w: 500, h: 270 },
      dec_glow_motes_cluster: { x: 2210, y: 1145, w: 335, h: 245 },
    },
  },
  {
    id: "landmarks",
    key: SHELTER_ASSET_KEYS.LANDMARKS,
    filename: "shelter_landmarks.png",
    url: "/assets/shelter/shelter_landmarks.png",
    purpose: "Sealed Sanctuary door, abandoned sleeping alcove, guardian knight statue, sacred arch, workshop alcove, lift frame, stone bridge, and portal arch",
    textureType: "atlas_source",
    dimensions: { width: 2720, height: 1530 },
    hasAlpha: true,
    intendedLayer: "landmarks",
    usedInRooms: ["room_02"],
    frames: {
      lm_sealed_door: { x: 40, y: 50, w: 730, h: 690 },
      lm_sleeping_alcove: { x: 810, y: 235, w: 625, h: 505 },
      lm_knight_statue: { x: 1490, y: 225, w: 520, h: 515 },
      lm_sacred_arch: { x: 2040, y: 135, w: 645, h: 605 },
      lm_workshop_alcove: { x: 60, y: 955, w: 625, h: 505 },
      lm_lift_cage: { x: 720, y: 785, w: 655, h: 680 },
      lm_stone_bridge: { x: 1390, y: 1065, w: 630, h: 395 },
      lm_portal_arch: { x: 2040, y: 900, w: 630, h: 565 },
    },
  },
  {
    id: "fx_sheet",
    key: SHELTER_ASSET_KEYS.FX_SHEET,
    filename: "shelter_fx_sheet.png",
    url: "/assets/shelter/shelter_fx_sheet.png",
    purpose: "Amber/cyan spore clouds, ambient light orbs, water stream, ripples, falling leaves, dust, wisp ribbon, and water splash",
    textureType: "atlas_source",
    dimensions: { width: 2720, height: 1530 },
    hasAlpha: true,
    intendedLayer: "effects",
    usedInRooms: ["room_02"],
    frames: {
      fx_amber_spores: { x: 150, y: 280, w: 360, h: 350 },
      fx_cyan_spores: { x: 680, y: 280, w: 350, h: 350 },
      fx_amber_orb: { x: 1160, y: 270, w: 400, h: 400 },
      fx_cyan_orb: { x: 1690, y: 280, w: 360, h: 370 },
      fx_water_stream: { x: 2240, y: 190, w: 260, h: 600 },
      fx_water_ripple: { x: 95, y: 1045, w: 500, h: 240 },
      fx_leaves: { x: 695, y: 895, w: 295, h: 420 },
      fx_dust: { x: 1195, y: 955, w: 330, h: 300 },
      fx_wisp: { x: 1685, y: 825, w: 355, h: 545 },
      fx_splash: { x: 2180, y: 1070, w: 405, h: 230 },
    },
  },
  {
    id: "shop_exterior",
    key: SHELTER_ASSET_KEYS.SHOP_EXTERIOR,
    filename: "shelter_shop_exterior.png",
    url: "/assets/shelter/shelter_shop_exterior.png",
    purpose: "Hand-painted Rootbound Curios merchant dwelling grown into living roots and mossy limestone",
    textureType: "image",
    dimensions: { width: 960, height: 654 },
    hasAlpha: true,
    intendedLayer: "landmarks",
    usedInRooms: ["room_02"],
  },
  {
    id: "shop_interior",
    key: SHELTER_ASSET_KEYS.SHOP_INTERIOR,
    filename: "shelter_shop_interior.png",
    url: "/assets/shelter/shelter_shop_interior.png",
    purpose: "Hand-painted subterranean Rootbound Curios shop interior hall with shelves, hearth, and merchant stall",
    textureType: "image",
    dimensions: { width: 1344, height: 756 },
    hasAlpha: false,
    intendedLayer: "background_chamber",
    usedInRooms: ["room_02_shop"],
  },
  {
    id: "corrupted_kip",
    key: SHELTER_ASSET_KEYS.CORRUPTED_KIP,
    filename: "shelter_corrupted_kip.png",
    url: "/assets/shelter/shelter_corrupted_kip.png",
    purpose: "Mysterious Veiled Stalker (The Corrupted Kip) standing in the Upper Shrine Alcove of room_02",
    textureType: "image",
    dimensions: { width: 256, height: 256 },
    hasAlpha: true,
    intendedLayer: "landmarks",
    usedInRooms: ["room_02"],
  },
];

export function isDebugCollidersEnabled(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  const params = new URLSearchParams(window.location.search);
  return params.get("debugColliders") === "1" || params.get("debugOutlines") === "1";
}

/**
 * Queues all Shelter assets in Phaser preload (called from BootScene and safely idempotent).
 */
export function preloadShelterAssets(scene: Phaser.Scene): void {
  for (const entry of SHELTER_ASSET_MANIFEST) {
    if (!scene.textures.exists(entry.key)) {
      scene.load.image(entry.key, entry.url);
    }
  }
}

/**
 * Registers clean sub-frame slices onto loaded multi-element Shelter textures
 * and derives soft-feathered midground / chamber backdrop textures from the
 * RGB background paintings so lower parallax layers stay visible behind them.
 * Never aborts all loaded textures if one optional asset fails to load.
 */
export function prepareShelterTextures(scene: Phaser.Scene): boolean {
  let loadedCount = 0;

  for (const entry of SHELTER_ASSET_MANIFEST) {
    if (!scene.textures.exists(entry.key)) {
      continue;
    }
    loadedCount += 1;
    if (entry.frames) {
      const tex = scene.textures.get(entry.key);
      for (const [frameName, spec] of Object.entries(entry.frames)) {
        if (!tex.has(frameName)) {
          tex.add(frameName, 0, spec.x, spec.y, spec.w, spec.h);
        }
      }
    }
  }

  if (scene.textures.exists(SHELTER_ASSET_KEYS.BG_MID)) {
    ensureSoftMidgroundTexture(scene);
  }
  if (scene.textures.exists(SHELTER_ASSET_KEYS.SAFE_ROOM)) {
    ensureSoftSafeRoomTexture(scene);
  }

  return (
    loadedCount > 0 &&
    (scene.textures.exists(SHELTER_ASSET_KEYS.BG_FAR) ||
      scene.textures.exists(SHELTER_ASSET_KEYS.BG_MID) ||
      scene.textures.exists(SHELTER_ASSET_KEYS.SAFE_ROOM) ||
      scene.textures.exists(SHELTER_ASSET_KEYS.PLATFORM_TILES))
  );
}

/**
 * Dynamically loads any missing Shelter textures on demand via browser Image
 * elements + `scene.textures.addImage` (with a hard timeout so room transitions
 * never block if an optional asset is unreachable).
 */
export function ensureShelterAssetsLoaded(scene: Phaser.Scene): Promise<void> {
  const missing = SHELTER_ASSET_MANIFEST.filter(
    (entry) => !scene.textures.exists(entry.key)
  );
  if (missing.length === 0 || typeof Image === "undefined") {
    return Promise.resolve();
  }

  return Promise.all(
    missing.map(
      (entry) =>
        new Promise<void>((resolve) => {
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            window.clearTimeout(timer);
            resolve();
          };
          const timer = window.setTimeout(finish, 4000);
          const img = new Image();
          img.onload = () => {
            try {
              if (!scene.textures.exists(entry.key)) {
                scene.textures.addImage(entry.key, img);
              }
            } catch (err) {
              console.warn(`[ShelterAssetManifest] addImage failed for ${entry.key}:`, err);
            }
            finish();
          };
          img.onerror = () => {
            console.warn(`[ShelterAssetManifest] on-demand image failed for ${entry.url}`);
            finish();
          };
          img.src = entry.url;
        })
    )
  ).then(() => undefined);
}

/**
 * Creates a runtime alpha-feathered version of `shelter_bg_mid.png` so its
 * central upper cavern arch gently reveals `shelter_bg_far.png` behind it.
 */
function ensureSoftMidgroundTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(SHELTER_ASSET_KEYS.BG_MID_SOFT)) {
    return;
  }
  const srcTex = scene.textures.get(SHELTER_ASSET_KEYS.BG_MID);
  const srcImg = srcTex.getSourceImage() as HTMLImageElement | HTMLCanvasElement | undefined;
  if (!srcImg || typeof document === "undefined") {
    return;
  }

  const w = 2890;
  const h = 1185;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return;
  }

  ctx.drawImage(srcImg, 0, 0, w, h, 0, 0, w, h);
  ctx.globalCompositeOperation = "destination-out";

  // Open a wide feathered cathedral valley across the center mist so bg_far giant trees & waterfalls shine clearly
  const archHole = ctx.createRadialGradient(w * 0.48, h * 0.46, 170, w * 0.48, h * 0.48, 860);
  archHole.addColorStop(0, "rgba(0,0,0,0.96)");
  archHole.addColorStop(0.55, "rgba(0,0,0,0.72)");
  archHole.addColorStop(0.85, "rgba(0,0,0,0.28)");
  archHole.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = archHole;
  ctx.fillRect(w * 0.18, 0, w * 0.62, h * 0.94);

  // Also gently soften top-center canopy edge so distant giant trunks connect upward
  const topSkyFade = ctx.createLinearGradient(0, 0, 0, h * 0.24);
  topSkyFade.addColorStop(0, "rgba(0,0,0,0.45)");
  topSkyFade.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = topSkyFade;
  ctx.fillRect(w * 0.22, 0, w * 0.56, h * 0.24);

  scene.textures.addCanvas(SHELTER_ASSET_KEYS.BG_MID_SOFT, canvas);
}

/**
 * Creates a soft-feathered Sanctuary hearth chamber vignette from `shelter_safe_room.png`
 * so the chamber arches blend smoothly into the surrounding ruins without sharp borders.
 */
function ensureSoftSafeRoomTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(SHELTER_ASSET_KEYS.SAFE_ROOM_SOFT)) {
    return;
  }
  const srcTex = scene.textures.get(SHELTER_ASSET_KEYS.SAFE_ROOM);
  const srcImg = srcTex.getSourceImage() as HTMLImageElement | HTMLCanvasElement | undefined;
  if (!srcImg || typeof document === "undefined") {
    return;
  }

  const sx = 180;
  const sy = 0;
  const w = 2660;
  const h = 1185;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return;
  }

  ctx.drawImage(srcImg, sx, sy, w, h, 0, 0, w, h);
  ctx.globalCompositeOperation = "destination-in";

  const vignette = ctx.createRadialGradient(
    w * 0.48,
    h * 0.54,
    w * 0.22,
    w * 0.48,
    h * 0.52,
    w * 0.49
  );
  vignette.addColorStop(0, "rgba(0,0,0,0.98)");
  vignette.addColorStop(0.55, "rgba(0,0,0,0.84)");
  vignette.addColorStop(0.84, "rgba(0,0,0,0.34)");
  vignette.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);

  scene.textures.addCanvas(SHELTER_ASSET_KEYS.SAFE_ROOM_SOFT, canvas);
}
