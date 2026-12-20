import Phaser from "phaser";
import { MenuMusicManager } from "../audio/MenuMusicManager";
import { LobbyService } from "../lobby/LobbyService";
import { MatchmakingService } from "../matchmaking/MatchmakingService";
import { ServerConnection } from "../network/ServerConnection";
import { LobbyView } from "../ui/LobbyView";
import { mobileOrientationGuard } from "../ui/MobileOrientationGuard";
import { SettingsStore } from "../ui/SettingsStore";
import { MenuBackdrop } from "./MenuBackdrop";

/**
 * Multiplayer Lobby scene presenting the three primary entry paths:
 * CREATE TEAM, JOIN TEAM CODE, and RANDOM MATCH.
 */
export class LobbyScene extends Phaser.Scene {
  private backdrop: MenuBackdrop | null = null;
  private lobbyView: LobbyView | null = null;
  private serverConnection: ServerConnection | null = null;
  private matchmakingService: MatchmakingService | null = null;
  private unsubscribeSettings: (() => void) | null = null;

  constructor() {
    super({ key: "LobbyScene" });
  }

  preload(): void {
    this.backdrop = new MenuBackdrop(this, "sanctuary");
    this.backdrop.preload();
  }

  create(): void {
    MenuMusicManager.ensurePlaying();
    this.backdrop?.create(SettingsStore.get().ambientEffects);

    const connection = new ServerConnection();
    this.serverConnection = connection;
    const lobbyService = new LobbyService(connection);
    const matchmakingService = new MatchmakingService(connection);
    this.matchmakingService = matchmakingService;

    this.lobbyView = new LobbyView(lobbyService, matchmakingService, {
      onBackToMenu: () => {
        this.scene.start("MainMenuScene");
      },
      onRetryConnection: () => {
        this.connectPresence();
      },
      onEnteredTeam: (teamSession) => {
        this.scene.start("WaitingRoomScene", { teamSession });
      },
    });

    this.connectPresence();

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

  private connectPresence(): void {
    if (!this.serverConnection || !this.lobbyView) {
      return;
    }
    void this.serverConnection.connectPresence((snapshot) => {
      this.lobbyView?.updatePresence(snapshot);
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
    this.lobbyView?.destroy();
    this.lobbyView = null;
    void this.matchmakingService?.cancelRandomMatch();
    this.matchmakingService = null;
    void this.serverConnection?.disconnectPresence();
    this.serverConnection = null;
    this.backdrop?.destroy();
    this.backdrop = null;
  }
}
