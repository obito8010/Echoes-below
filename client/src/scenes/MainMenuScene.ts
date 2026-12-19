import Phaser from "phaser";
import { SoundEngine } from "../audio/SoundEngine";
import { ServerConnection } from "../network/ServerConnection";
import { MainMenuView } from "../ui/MainMenuView";
import { mobileOrientationGuard } from "../ui/MobileOrientationGuard";
import { SettingsStore } from "../ui/SettingsStore";

type FogBand = {
  shape: Phaser.GameObjects.Ellipse;
  speed: number;
  baseAlpha: number;
};

type SporeParticle = {
  shape: Phaser.GameObjects.Arc;
  vy: number;
  vx: number;
  phase: number;
  baseAlpha: number;
};

/**
 * Renders the living dark-fantasy atmosphere behind the Main Menu UI
 * and manages connection presence and menu navigation.
 */
export class MainMenuScene extends Phaser.Scene {
  private backdropGraphics!: Phaser.GameObjects.Graphics;
  private silhouetteGraphics!: Phaser.GameObjects.Graphics;
  private runeGlowGraphics!: Phaser.GameObjects.Graphics;

  private fogBands: FogBand[] = [];
  private spores: SporeParticle[] = [];

  private menuView: MainMenuView | null = null;
  private serverConnection: ServerConnection | null = null;
  private unsubscribeSettings: (() => void) | null = null;
  private ambientEnabled = true;

  constructor() {
    super({ key: "MainMenuScene" });
  }

  create(): void {
    this.ambientEnabled = SettingsStore.get().ambientEffects;

    this.backdropGraphics = this.add.graphics();
    this.silhouetteGraphics = this.add.graphics();
    this.runeGlowGraphics = this.add.graphics();

    this.drawBackdrop(this.scale.width, this.scale.height);
    this.createFogAndParticles(this.scale.width, this.scale.height);
    this.applyAmbientVisibility();

    this.tweens.add({
      targets: this.runeGlowGraphics,
      alpha: { from: 0.35, to: 0.9 },
      duration: 2800,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });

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
          testRoom && /^room_\d{2}$/.test(testRoom) ? testRoom : "room_01";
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
      this.ambientEnabled = settings.ambientEffects;
      this.applyAmbientVisibility();
    });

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

    for (const band of this.fogBands) {
      band.shape.x += band.speed * dt;
      const halfWidth = band.shape.width / 2;
      if (band.speed > 0 && band.shape.x - halfWidth > width + 80) {
        band.shape.x = -halfWidth - 80;
      } else if (band.speed < 0 && band.shape.x + halfWidth < -80) {
        band.shape.x = width + halfWidth + 80;
      }
    }

    for (const spore of this.spores) {
      spore.phase += dt * 1.4;
      spore.shape.y -= spore.vy * dt;
      spore.shape.x += (spore.vx + Math.sin(spore.phase) * 8) * dt;
      spore.shape.alpha =
        spore.baseAlpha * (0.6 + 0.4 * Math.sin(spore.phase * 1.3));

      if (spore.shape.y < -12) {
        spore.shape.y = height + 12;
        spore.shape.x = Phaser.Math.Between(0, Math.max(1, Math.floor(width)));
      }
    }
  }

  private connectToServer(): void {
    if (!this.serverConnection || !this.menuView) {
      return;
    }
    void this.serverConnection.connectPresence((snapshot) => {
      this.menuView?.updatePresence(snapshot);
    });
  }

  private drawBackdrop(width: number, height: number): void {
    this.backdropGraphics.clear();
    this.backdropGraphics.fillGradientStyle(
      0x04080b,
      0x04080b,
      0x0d2228,
      0x09161b,
      1
    );
    this.backdropGraphics.fillRect(0, 0, width, height);

    // Subtle deep cyan atmospheric pool behind center menu
    this.backdropGraphics.fillStyle(0x16424c, 0.22);
    this.backdropGraphics.fillEllipse(
      width * 0.5,
      height * 0.48,
      Math.max(420, width * 0.62),
      Math.max(300, height * 0.52)
    );

    // Ancient stone pillar and arch silhouettes
    this.silhouetteGraphics.clear();
    this.runeGlowGraphics.clear();

    const pillars = [
      { xRatio: 0.08, w: 68, hRatio: 0.84, color: 0x081318 },
      { xRatio: 0.21, w: 46, hRatio: 0.66, color: 0x0b191f },
      { xRatio: 0.79, w: 50, hRatio: 0.7, color: 0x0b191f },
      { xRatio: 0.92, w: 72, hRatio: 0.86, color: 0x081318 },
    ];

    for (const pillar of pillars) {
      const x = width * pillar.xRatio;
      const pHeight = height * pillar.hRatio;
      const topY = height - pHeight;

      this.silhouetteGraphics.fillStyle(pillar.color, 0.88);
      this.silhouetteGraphics.fillRect(x - pillar.w / 2, topY, pillar.w, pHeight);

      // Stepped stone capital
      this.silhouetteGraphics.fillRect(
        x - pillar.w * 0.65,
        topY,
        pillar.w * 1.3,
        14
      );

      // Faint teal bioluminescent rune line carved into each monolith
      this.runeGlowGraphics.lineStyle(1.5, 0x2dd4bf, 0.38);
      this.runeGlowGraphics.beginPath();
      this.runeGlowGraphics.moveTo(x, topY + 34);
      this.runeGlowGraphics.lineTo(x, topY + pHeight * 0.42);
      this.runeGlowGraphics.strokePath();

      this.runeGlowGraphics.fillStyle(0x5eead4, 0.45);
      this.runeGlowGraphics.fillCircle(x, topY + 26, 2.5);
    }

    // Foreground cave floor silhouette
    this.silhouetteGraphics.fillStyle(0x050b0f, 0.95);
    this.silhouetteGraphics.fillRect(0, height - 36, width, 36);
  }

  private createFogAndParticles(width: number, height: number): void {
    this.clearAmbientObjects();

    const fogConfigs = [
      { yRatio: 0.78, w: 520, h: 120, speed: 14, color: 0x1a4650, alpha: 0.14 },
      { yRatio: 0.86, w: 680, h: 150, speed: -10, color: 0x11323b, alpha: 0.18 },
      { yRatio: 0.62, w: 460, h: 110, speed: 8, color: 0x163b45, alpha: 0.1 },
    ];

    fogConfigs.forEach((cfg, index) => {
      const x = (width / fogConfigs.length) * (index + 0.5);
      const ellipse = this.add.ellipse(
        x,
        height * cfg.yRatio,
        cfg.w,
        cfg.h,
        cfg.color,
        cfg.alpha
      );
      this.fogBands.push({
        shape: ellipse,
        speed: cfg.speed,
        baseAlpha: cfg.alpha,
      });
    });

    const sporeCount = 26;
    for (let i = 0; i < sporeCount; i += 1) {
      const x = Phaser.Math.Between(0, Math.max(1, Math.floor(width)));
      const y = Phaser.Math.Between(0, Math.max(1, Math.floor(height)));
      const radius = Phaser.Math.FloatBetween(1.3, 3.1);
      const color = i % 3 === 0 ? 0x67e8f9 : 0x5eead4;
      const baseAlpha = Phaser.Math.FloatBetween(0.22, 0.58);

      const dot = this.add.circle(x, y, radius, color, baseAlpha);
      this.spores.push({
        shape: dot,
        vy: Phaser.Math.FloatBetween(10, 24),
        vx: Phaser.Math.FloatBetween(-6, 6),
        phase: Phaser.Math.FloatBetween(0, Math.PI * 2),
        baseAlpha,
      });
    }
  }

  private applyAmbientVisibility(): void {
    for (const band of this.fogBands) {
      band.shape.setVisible(this.ambientEnabled);
      band.shape.setAlpha(this.ambientEnabled ? band.baseAlpha : 0);
    }
    for (const spore of this.spores) {
      spore.shape.setVisible(this.ambientEnabled);
    }
  }

  private clearAmbientObjects(): void {
    for (const band of this.fogBands) {
      band.shape.destroy();
    }
    for (const spore of this.spores) {
      spore.shape.destroy();
    }
    this.fogBands = [];
    this.spores = [];
  }

  private handleResize(gameSize: Phaser.Structs.Size): void {
    const width = gameSize.width;
    const height = gameSize.height;
    this.cameras.resize(width, height);
    this.drawBackdrop(width, height);
  }

  private cleanup(): void {
    this.scale.off("resize", this.handleResize, this);
    this.unsubscribeSettings?.();
    this.unsubscribeSettings = null;
    this.menuView?.destroy();
    this.menuView = null;
    void this.serverConnection?.disconnectPresence();
    this.serverConnection = null;
    this.clearAmbientObjects();
  }
}
