import Phaser from "phaser";
import {
  ASH_KIP_SHEET_URL,
  ASH_KIP_SPRITESHEET_KEY,
  FROST_KIP_SHEET_URL,
  FROST_KIP_SPRITESHEET_KEY,
} from "../animation/CharacterAssetManifests";
import { preloadShelterAssets } from "../levels/ShelterAssetManifest";
import { PEBBLE_TUMBLER_ATLAS_KEY } from "../enemies/PebbleTumblerView";
import { LANTERN_MITE_ATLAS_KEY } from "../enemies/LanternMiteView";
import { CORRUPTED_KIP_BOSS_ATLAS_KEY } from "../enemies/CorruptedKipBossView";
import {
  KING_KIP_ATLAS_KEY,
  ECHO_GLIDER_ATLAS_KEY,
  EMBER_STALKER_ATLAS_KEY,
} from "../enemies/KingKipBossView";
import { ECHO_SHARD_ATLAS_KEY } from "../interactions/CoopObjectsView";
import { FINNEAS_ATLAS_KEY } from "../shop/FinneasNpcView";

/**
 * Boot scene responsible for initial startup and preloading original character
 * and environment assets before entering the Main Menu.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: "BootScene" });
  }

  preload(): void {
    // Throttle concurrent asset requests so large multi-megabyte spritesheets and
    // Shelter paintings never contend on browser connection pools, and load via
    // HTMLImageElement to bypass large Blob-URL allocations.
    this.load.maxParallelDownloads = 4;
    this.load.imageLoadType = "HTMLImageElement";

    this.load.on("loaderror", (file: Phaser.Loader.File) => {
      console.warn("[BootScene] Asset failed to load during preload:", file.key, file.url);
    });

    this.load.spritesheet(ASH_KIP_SPRITESHEET_KEY, ASH_KIP_SHEET_URL, {
      frameWidth: 128,
      frameHeight: 128,
    });
    this.load.spritesheet(FROST_KIP_SPRITESHEET_KEY, FROST_KIP_SHEET_URL, {
      frameWidth: 128,
      frameHeight: 128,
    });
    preloadShelterAssets(this);
    this.load.atlas(
      PEBBLE_TUMBLER_ATLAS_KEY,
      "assets/enemies/pebble_tumbler.png",
      "assets/enemies/pebble_tumbler.json"
    );
    this.load.atlas(
      LANTERN_MITE_ATLAS_KEY,
      "assets/enemies/lantern_mite.png",
      "assets/enemies/lantern_mite.json"
    );
    this.load.atlas(
      CORRUPTED_KIP_BOSS_ATLAS_KEY,
      "assets/enemies/corrupted_kip_boss.png",
      "assets/enemies/corrupted_kip_boss.json"
    );
    this.load.atlas(
      KING_KIP_ATLAS_KEY,
      "assets/enemies/king_kip/king_kip_atlas.png",
      "assets/enemies/king_kip/king_kip_atlas.json"
    );
    this.load.atlas(
      ECHO_GLIDER_ATLAS_KEY,
      "assets/enemies/king_kip/echo_glider_atlas.png",
      "assets/enemies/king_kip/echo_glider_atlas.json"
    );
    this.load.atlas(
      EMBER_STALKER_ATLAS_KEY,
      "assets/enemies/king_kip/ember_stalker_atlas.png",
      "assets/enemies/king_kip/ember_stalker_atlas.json"
    );
    this.load.atlas(
      ECHO_SHARD_ATLAS_KEY,
      "assets/items/echo_shards.png",
      "assets/items/echo_shards.json"
    );
    this.load.atlas(
      FINNEAS_ATLAS_KEY,
      "assets/shop/finneas_atlas.png",
      "assets/shop/finneas_atlas.json"
    );
    this.load.image("shop_item_echo_sword", "assets/shop/item_echo_sword.png");
    this.load.image("shop_item_echo_dagger", "assets/shop/item_echo_dagger.png");
    this.load.image("shop_item_echo_amplifier", "assets/shop/item_echo_amplifier.png");
    this.load.image("shop_item_heart_container", "assets/shop/item_heart_container.png");
    this.load.image("shop_stump_front", "assets/shop/stump_front.png");
    this.load.image("shop_counter_fg", "assets/shop/shop_counter_fg.png");
    this.load.image("shop_prop_bottle_emerald", "assets/shop/prop_bottle_emerald.png");
    this.load.image("shop_prop_bottle_amber", "assets/shop/prop_bottle_amber.png");
    this.load.image("shop_prop_jar_ceramic", "assets/shop/prop_jar_ceramic.png");
    this.load.image("shop_prop_crate_wooden", "assets/shop/prop_crate_wooden.png");
    this.load.image("shop_prop_relic_urn", "assets/shop/prop_relic_urn.png");
  }

  create(): void {
    this.scene.start("MainMenuScene");
  }
}
