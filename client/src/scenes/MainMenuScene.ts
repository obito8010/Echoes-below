import Phaser from "phaser";
import { MenuMusicManager } from "../audio/MenuMusicManager";
import { SoundEngine } from "../audio/SoundEngine";
import { ServerConnection } from "../network/ServerConnection";
import { MainMenuView } from "../ui/MainMenuView";
import { mobileOrientationGuard } from "../ui/MobileOrientationGuard";
import { SettingsStore } from "../ui/SettingsStore";
import { MenuBackdrop } from "./MenuBackdrop";

/**
 * Renders the layered hand-painted underground world behind the Main Menu UI
 * and manages connection presence and menu navigation.
 */
export class MainMenuScene extends Phaser.Scene {
  private backdrop: MenuBackdrop | null = null;
  private menuView: MainMenuView | null = null;
  private serverConnection: ServerConnection | null = null;
  private unsubscribeSettings: (() => void) | null = null;

  constructor() {
    super({ key: "MainMenuScene" });
  }

  preload(): void {
    this.backdrop = new MenuBackdrop(this, "awakening");
    this.backdrop.preload();
  }

  create(): void {
    MenuMusicManager.ensurePlaying();
    this.backdrop?.create(SettingsStore.get().ambientEffects);

    this.serverConnection = new ServerConnection();
    this.menuView = new MainMenuView({
      onPlay: () => {
        void mobileOrientationGuard.requestLandscapeFromGesture();
        this.scene.start("LobbyScene");
      },
      onLocalTest: () => {
        SoundEngine.unlockFromUserGesture();
        void mobileOrientationGuard.requestLandscapeFromGesture();
        const params = new URLSearchParams(window.location.search);
        const testRoom = params.get("testRoom");
        const testSpawn = params.get("testSpawn");
        const roomId =
          testRoom && /^room_\d{2}(?:_[a-z]+)?$/.test(testRoom) ? testRoom : "room_01";
        this.scene.start("GameScene", {
          roomId,
          spawnKey: testSpawn ?? undefined,
          localTwoPlayerTest: true,
        });
      },
      onRetryConnection: () => {
        this.connectToServer();
      },
    });

    this.connectToServer();

    this.unsubscribeSettings = SettingsStore.subscribe((settings) => {
      this.backdrop?.setAmbientEnabled(settings.ambientEffects);
    });

    this.scale.on("resize", this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
    mobileOrientationGuard.sync();
  }

  override update(_time: number, delta: number): void {
    this.backdrop?.update(delta);
  }

  private connectToServer(): void {
    if (!this.serverConnection || !this.menuView) {
      return;
    }
    void this.serverConnection.connectPresence((snapshot) => {
      this.menuView?.updatePresence(snapshot);
    });
  }

  private handleResize(gameSize: Phaser.Structs.Size): void {
    this.cameras.resize(gameSize.width, gameSize.height);
    this.backdrop?.resize(gameSize.width, gameSize.height);
  }

  private cleanup(): void {
    this.scale.off("resize", this.handleResize, this);
    this.unsubscribeSettings?.();
    this.unsubscribeSettings = null;
    this.menuView?.destroy();
    this.menuView = null;
    void this.serverConnection?.disconnectPresence();
    this.serverConnection = null;
    this.backdrop?.destroy();
    this.backdrop = null;
  }
}
