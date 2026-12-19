import Phaser from "phaser";
import { LobbyService } from "../lobby/LobbyService";
import { MatchmakingService } from "../matchmaking/MatchmakingService";
import { ServerConnection } from "../network/ServerConnection";
import { LobbyView } from "../ui/LobbyView";
import { mobileOrientationGuard } from "../ui/MobileOrientationGuard";
import { SettingsStore } from "../ui/SettingsStore";

type SporeParticle = {
  shape: Phaser.GameObjects.Arc;
  vy: number;
  phase: number;
  baseAlpha: number;
};

/**
 * Multiplayer Lobby scene presenting the three primary entry paths:
 * CREATE TEAM, JOIN TEAM CODE, and RANDOM MATCH.
 */
export class LobbyScene extends Phaser.Scene {
  private backdrop!: Phaser.GameObjects.Graphics;
  private spores: SporeParticle[] = [];

  private lobbyView: LobbyView | null = null;
  private serverConnection: ServerConnection | null = null;
  private matchmakingService: MatchmakingService | null = null;
  private ambientEnabled = true;

  constructor() {
    super({ key: "LobbyScene" });
  }

  create(): void {
    this.ambientEnabled = SettingsStore.get().ambientEffects;

    this.backdrop = this.add.graphics();
    this.drawBackdrop(this.scale.width, this.scale.height);
    this.createSpores(this.scale.width, this.scale.height);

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

    this.scale.on("resize", this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
    mobileOrientationGuard.sync();
  }

  override update(_time: number, delta: number): void {
    if (!this.ambientEnabled) {
      return;
    }

    const dt = delta / 1000;
    const width = this.scale.width;
    const height = this.scale.height;

    for (const spore of this.spores) {
      spore.phase += dt * 1.2;
      spore.shape.y -= spore.vy * dt;
      spore.shape.alpha =
        spore.baseAlpha * (0.65 + 0.35 * Math.sin(spore.phase));

      if (spore.shape.y < -10) {
        spore.shape.y = height + 10;
        spore.shape.x = Phaser.Math.Between(0, Math.max(1, Math.floor(width)));
      }
    }
  }

  private connectPresence(): void {
    if (!this.serverConnection || !this.lobbyView) {
      return;
    }
    void this.serverConnection.connectPresence((snapshot) => {
      this.lobbyView?.updatePresence(snapshot);
    });
  }

  private drawBackdrop(width: number, height: number): void {
    this.backdrop.clear();
    this.backdrop.fillGradientStyle(
      0x04080b,
      0x04080b,
      0x0d2228,
      0x08151a,
      1
    );
    this.backdrop.fillRect(0, 0, width, height);

    this.backdrop.fillStyle(0x16424c, 0.18);
    this.backdrop.fillEllipse(
      width * 0.5,
      height * 0.48,
      Math.max(400, width * 0.6),
      Math.max(280, height * 0.5)
    );
  }

  private createSpores(width: number, height: number): void {
    this.clearSpores();
    if (!this.ambientEnabled) {
      return;
    }

    for (let i = 0; i < 16; i += 1) {
      const x = Phaser.Math.Between(0, Math.max(1, Math.floor(width)));
      const y = Phaser.Math.Between(0, Math.max(1, Math.floor(height)));
      const radius = Phaser.Math.FloatBetween(1.3, 2.8);
      const baseAlpha = Phaser.Math.FloatBetween(0.18, 0.45);
      const shape = this.add.circle(x, y, radius, 0x5eead4, baseAlpha);

      this.spores.push({
        shape,
        vy: Phaser.Math.FloatBetween(8, 18),
        phase: Phaser.Math.FloatBetween(0, Math.PI * 2),
        baseAlpha,
      });
    }
  }

  private clearSpores(): void {
    for (const spore of this.spores) {
      spore.shape.destroy();
    }
    this.spores = [];
  }

  private handleResize(gameSize: Phaser.Structs.Size): void {
    this.cameras.resize(gameSize.width, gameSize.height);
    this.drawBackdrop(gameSize.width, gameSize.height);
  }

  private cleanup(): void {
    this.scale.off("resize", this.handleResize, this);
    this.lobbyView?.destroy();
    this.lobbyView = null;
    void this.matchmakingService?.cancelRandomMatch();
    this.matchmakingService = null;
    void this.serverConnection?.disconnectPresence();
    this.serverConnection = null;
    this.clearSpores();
  }
}
