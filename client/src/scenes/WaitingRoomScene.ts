import Phaser from "phaser";
import {
  TeamSession,
  type ExpeditionStartedPayload,
} from "../lobby/TeamSession";
import { ServerConnection } from "../network/ServerConnection";
import { mobileOrientationGuard } from "../ui/MobileOrientationGuard";
import { WaitingRoomView } from "../ui/WaitingRoomView";

type WaitingRoomSceneData = {
  teamSession: TeamSession;
};

/**
 * Two-player Team Waiting Room scene.
 * Coordinates live TeamRoom state with WaitingRoomView, supports reconnection
 * on unexpected drops, and launches GameScene only after both players are READY.
 */
export class WaitingRoomScene extends Phaser.Scene {
  private backdrop!: Phaser.GameObjects.Graphics;
  private view: WaitingRoomView | null = null;
  private teamSession: TeamSession | null = null;
  private transitionToGame = false;
  private isLeaving = false;
  private lastReconnectToken = "";

  constructor() {
    super({ key: "WaitingRoomScene" });
  }

  create(data?: WaitingRoomSceneData): void {
    if (!data?.teamSession) {
      this.scene.start("LobbyScene");
      return;
    }

    this.transitionToGame = false;
    this.isLeaving = false;
    this.teamSession = data.teamSession;
    this.lastReconnectToken = data.teamSession.reconnectionToken;

    this.backdrop = this.add.graphics();
    this.drawBackdrop(this.scale.width, this.scale.height);

    this.view = new WaitingRoomView(this.teamSession.mySessionId, {
      onSelectCharacter: (characterId) => {
        this.teamSession?.selectCharacter(characterId);
      },
      onToggleReady: () => {
        this.teamSession?.toggleReady();
      },
      onStartExpedition: () => {
        this.teamSession?.startExpedition();
      },
      onLeaveTeam: () => {
        void this.leaveAndReturnToLobby();
      },
      onReconnect: () => {
        void this.attemptReconnect();
      },
    });

    this.teamSession.attach({
      onState: (state) => {
        if (this.isLeaving || this.transitionToGame || !this.scene.isActive()) {
          return;
        }
        this.view?.renderState(state);
      },
      onNotice: (message) => {
        if (this.isLeaving || this.transitionToGame || !this.scene.isActive()) {
          return;
        }
        this.view?.showNotice(message);
      },
      onStarted: (payload: ExpeditionStartedPayload) => {
        if (this.isLeaving || this.transitionToGame || !this.scene.isActive()) {
          return;
        }
        this.transitionToGame = true;
        this.scene.start("GameScene", {
          teamSession: this.teamSession,
          expedition: payload,
          roomId: payload.currentRoomId ?? "room_01",
        });
      },
      onDisconnected: () => {
        if (this.isLeaving || this.transitionToGame || !this.scene.isActive()) {
          return;
        }
        this.view?.showDisconnected();
      },
    });

    this.scale.on("resize", this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
    mobileOrientationGuard.sync();
  }

  private async attemptReconnect(): Promise<void> {
    if (this.isLeaving || this.transitionToGame || !this.scene.isActive()) {
      return;
    }
    this.view?.setReconnecting(true);
    const connection = new ServerConnection();
    const reconnected = await TeamSession.tryReconnect(
      connection,
      this.lastReconnectToken
    );

    if (this.isLeaving || this.transitionToGame || !this.scene.isActive()) {
      if (reconnected) {
        void reconnected.leave();
      }
      return;
    }

    if (!reconnected) {
      this.view?.setReconnecting(false);
      this.view?.showNotice(
        "Reconnection window expired or room closed. Click Leave Team to return to the lobby."
      );
      return;
    }

    this.teamSession?.detach();
    this.teamSession = null;
    this.scene.restart({ teamSession: reconnected });
  }

  private async leaveAndReturnToLobby(): Promise<void> {
    if (this.isLeaving || this.transitionToGame) {
      return;
    }
    this.isLeaving = true;
    this.view?.setLeaving(true);
    const session = this.teamSession;
    this.teamSession = null;
    if (session) {
      session.detach();
      await session.leave();
    } else {
      TeamSession.clearReconnectToken();
    }
    this.view?.destroy();
    this.view = null;
    if (this.scene.isActive()) {
      this.scene.start("LobbyScene");
    }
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

    this.backdrop.fillStyle(0x16424c, 0.2);
    this.backdrop.fillEllipse(
      width * 0.5,
      height * 0.48,
      Math.max(420, width * 0.65),
      Math.max(300, height * 0.54)
    );
  }

  private handleResize(gameSize: Phaser.Structs.Size): void {
    this.cameras.resize(gameSize.width, gameSize.height);
    this.drawBackdrop(gameSize.width, gameSize.height);
  }

  private cleanup(): void {
    this.scale.off("resize", this.handleResize, this);
    this.view?.destroy();
    this.view = null;

    if (this.teamSession) {
      this.teamSession.detach();
      if (!this.transitionToGame) {
        void this.teamSession.leave();
      }
      this.teamSession = null;
    }
  }
}
