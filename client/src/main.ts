import "./ui/menu.css";
import "./ui/lobby.css";
import "./ui/waitingRoom.css";
import "./ui/mobileHud.css";
import Phaser from "phaser";
import { installViewportResizeSync } from "./controls/DeviceDetection";
import { createGameConfig } from "./game/GameConfig";
import { mobileOrientationGuard } from "./ui/MobileOrientationGuard";

const game = new Phaser.Game(createGameConfig());
installViewportResizeSync(game);
mobileOrientationGuard.init();
