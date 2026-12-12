import Phaser from "phaser";
import type { SyncedEnemySnapshot } from "../network/GameplaySync";

/**
 * Renders the server-synchronized patrolling Cavern Sentinel placeholder.
 * Uses strictly temporary geometric shapes until original creature artwork is provided.
 */
export class SentinelView {
  private readonly body: Phaser.GameObjects.Polygon;
  private readonly core: Phaser.GameObjects.Arc;
  private readonly statusRing: Phaser.GameObjects.Arc;

  private targetX: number;
  private targetY: number;
  private mode: SyncedEnemySnapshot["mode"] = "patrol";

  constructor(scene: Phaser.Scene, x: number, y: number) {
    this.targetX = x;
    this.targetY = y;

    this.statusRing = scene.add.circle(x, y, 28, 0xf59e0b, 0.14);
    this.statusRing.setDepth(8);

    this.body = scene.add.polygon(
      x,
      y,
      [0, -22, 18, 0, 0, 22, -18, 0],
      0x1f2937,
      0.95
    );
    this.body.setStrokeStyle(2, 0xfbbf24, 0.9);
    this.body.setDepth(9);

    this.core = scene.add.circle(x, y, 6, 0xfbbf24, 1);
    this.core.setDepth(10);
  }

  applySnapshot(snapshot: SyncedEnemySnapshot): void {
    this.targetX = snapshot.x;
    this.targetY = snapshot.y;
    this.mode = snapshot.mode;

    if (snapshot.mode === "stunned") {
      this.body.setStrokeStyle(2, 0x67e8f9, 0.85);
      this.core.setFillStyle(0x67e8f9, 0.75);
      this.statusRing.setFillStyle(0x38bdf8, 0.12);
    } else if (snapshot.mode === "alert") {
      this.body.setStrokeStyle(2.5, 0xf87171, 1);
      this.core.setFillStyle(0xef4444, 1);
      this.statusRing.setFillStyle(0xef4444, 0.22);
    } else {
      this.body.setStrokeStyle(2, 0xfbbf24, 0.9);
      this.core.setFillStyle(0xfbbf24, 1);
      this.statusRing.setFillStyle(0xf59e0b, 0.14);
    }
  }

  update(time: number, deltaMs: number): void {
    const lerp = Math.min(1, (deltaMs / 1000) * 16);
    const hoverOffset =
      this.mode === "stunned" ? 6 : Math.sin(time * 0.005) * 5;

    const nextX = Phaser.Math.Linear(this.body.x, this.targetX, lerp);
    const nextY = Phaser.Math.Linear(
      this.body.y,
      this.targetY + hoverOffset,
      lerp
    );

    this.body.setPosition(nextX, nextY);
    this.core.setPosition(nextX, nextY);
    this.statusRing.setPosition(nextX, nextY);
  }

  destroy(): void {
    this.statusRing.destroy();
    this.body.destroy();
    this.core.destroy();
  }
}
