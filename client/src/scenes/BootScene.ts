import Phaser from "phaser";
import {
  ASH_KIP_SHEET_URL,
  ASH_KIP_SPRITESHEET_KEY,
  FROST_KIP_SHEET_URL,
  FROST_KIP_SPRITESHEET_KEY,
} from "../animation/CharacterAssetManifests";
import { preloadShelterAssets } from "../levels/ShelterAssetManifest";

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
  }

  create(): void {
    this.scene.start("MainMenuScene");
  }
}
