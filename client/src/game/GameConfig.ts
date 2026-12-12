import Phaser from "phaser";
import { BootScene } from "../scenes/BootScene";
import { GameScene } from "../scenes/GameScene";
import { LobbyScene } from "../scenes/LobbyScene";
import { MainMenuScene } from "../scenes/MainMenuScene";
import { WaitingRoomScene } from "../scenes/WaitingRoomScene";

export function createGameConfig(): Phaser.Types.Core.GameConfig {
  return {
    type: Phaser.AUTO,
    parent: "game-container",
    width: window.innerWidth,
    height: window.innerHeight,
    backgroundColor: "#04080b",
    scale: {
      mode: Phaser.Scale.RESIZE,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    physics: {
      default: "arcade",
      arcade: {
        gravity: { x: 0, y: 1350 },
        debug: false,
      },
    },
    input: {
      activePointers: 3,
    },
    scene: [BootScene, MainMenuScene, LobbyScene, WaitingRoomScene, GameScene],
  };
}
