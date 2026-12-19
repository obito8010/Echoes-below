import "./ui/menu.css";
import "./ui/lobby.css";
import "./ui/waitingRoom.css";
import "./ui/mobileHud.css";
import Phaser from "phaser";
import { createGameConfig } from "./game/GameConfig";

new Phaser.Game(createGameConfig());
