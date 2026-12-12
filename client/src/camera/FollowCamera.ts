import Phaser from "phaser";

/**
 * Smooth side-scrolling camera controller bounded to the current level,
 * with subtle horizontal look-ahead and gentle entrance zoom framing.
 */
export class FollowCamera {
  private readonly camera: Phaser.Cameras.Scene2D.Camera;
  private currentTarget: Phaser.GameObjects.GameObject | null = null;
  private lookAheadX = 0;
  private entranceTween: Phaser.Tweens.Tween | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    worldWidth: number,
    worldHeight: number
  ) {
    this.camera = scene.cameras.main;
    this.camera.setBounds(0, 0, worldWidth, worldHeight);
    this.camera.setDeadzone(64, 42);
  }

  setBounds(worldWidth: number, worldHeight: number): void {
    this.camera.setBounds(0, 0, worldWidth, worldHeight);
  }

  follow(target: Phaser.GameObjects.GameObject, snapImmediately = false): void {
    this.currentTarget = target;
    this.camera.startFollow(target, false, 0.09, 0.12);

    if (snapImmediately && "x" in target && "y" in target) {
      this.lookAheadX = 0;
      this.camera.setFollowOffset(0, 44);
      const positioned = target as unknown as { x: number; y: number };
      this.camera.centerOn(positioned.x, positioned.y - 44);
    }
  }

  update(deltaMs: number, targetVx: number): void {
    if (!this.currentTarget) {
      return;
    }

    const desiredLookAhead =
      Math.abs(targetVx) > 25 ? Math.sign(targetVx) * -76 : 0;
    const t = Math.min(1, (deltaMs / 1000) * 3.2);
    this.lookAheadX = Phaser.Math.Linear(this.lookAheadX, desiredLookAhead, t);
    this.camera.setFollowOffset(this.lookAheadX, 44);
  }

  playEntranceFraming(): void {
    this.entranceTween?.stop();
    this.camera.setZoom(1.045);
    this.entranceTween = this.scene.tweens.add({
      targets: this.camera,
      zoom: 1,
      duration: 580,
      ease: "Sine.easeOut",
    });
  }

  handleResize(width: number, height: number): void {
    this.camera.setSize(width, height);
    if (this.currentTarget) {
      this.camera.startFollow(this.currentTarget, false, 0.09, 0.12);
    }
  }

  destroy(): void {
    this.entranceTween?.stop();
    this.entranceTween = null;
  }
}
