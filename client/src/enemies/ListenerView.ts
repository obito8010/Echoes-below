import Phaser from "phaser";
import type {
  PebbleThrowBroadcast,
  SoundWaveBroadcast,
  SyncedListenerSnapshot,
} from "../network/GameplaySync";

/**
 * Renders the temporary geometric placeholder for THE LISTENER
 * (blind sound-and-vibration predator with reactive sensory tendrils)
 * plus diegetic sound-wave ripples and thrown distraction pebbles.
 */
export class ListenerView {
  private readonly container: Phaser.GameObjects.Container;
  private readonly aura: Phaser.GameObjects.Arc;
  private readonly bodyShape: Phaser.GameObjects.Polygon;
  private readonly tendrilLeft: Phaser.GameObjects.Rectangle;
  private readonly tendrilRight: Phaser.GameObjects.Rectangle;

  private targetX: number;
  private targetY: number;
  private state: SyncedListenerSnapshot["state"] = "sleeping";
  private facing: -1 | 1 = -1;
  private pulsePhase = 0;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    this.targetX = x;
    this.targetY = y;

    this.aura = scene.add.circle(0, -28, 42, 0x2dd4bf, 0.08);
    // Blind hunched carapace silhouette (no eyes)
    this.bodyShape = scene.add.polygon(
      0,
      -26,
      [-18, 22, -22, -6, -4, -26, 18, -16, 22, 22],
      0x111827,
      0.96
    );
    this.bodyShape.setStrokeStyle(2, 0x5eead4, 0.85);

    this.tendrilLeft = scene.add
      .rectangle(-6, -46, 3.5, 22, 0x99f6e4, 0.85)
      .setOrigin(0.5, 1);
    this.tendrilRight = scene.add
      .rectangle(6, -46, 3.5, 26, 0x67e8f9, 0.85)
      .setOrigin(0.5, 1);

    this.container = scene.add.container(x, y, [
      this.aura,
      this.tendrilLeft,
      this.tendrilRight,
      this.bodyShape,
    ]);
    this.container.setDepth(11);
  }

  applySnapshot(snapshot: SyncedListenerSnapshot): void {
    this.targetX = snapshot.x;
    this.targetY = snapshot.y;
    this.state = snapshot.state;
    this.facing = snapshot.facing;

    const paletteByState: Record<
      SyncedListenerSnapshot["state"],
      { stroke: number; aura: number; alpha: number }
    > = {
      sleeping: { stroke: 0x475569, aura: 0x1e293b, alpha: 0.1 },
      wandering: { stroke: 0x5eead4, aura: 0x2dd4bf, alpha: 0.12 },
      listening: { stroke: 0x67e8f9, aura: 0x38bdf8, alpha: 0.24 },
      investigating: { stroke: 0xfbbf24, aura: 0xf59e0b, alpha: 0.2 },
      searching: { stroke: 0xf59e0b, aura: 0xfbbf24, alpha: 0.22 },
      chasing: { stroke: 0xf87171, aura: 0xef4444, alpha: 0.3 },
      attacking: { stroke: 0xfca5a5, aura: 0xef4444, alpha: 0.45 },
      retreating: { stroke: 0x64748b, aura: 0x334155, alpha: 0.08 },
    };

    const colors = paletteByState[this.state];
    this.bodyShape.setStrokeStyle(2.2, colors.stroke, 0.95);
    this.aura.setFillStyle(colors.aura, colors.alpha);
  }

  update(deltaMs: number): void {
    const dt = Math.min(deltaMs, 50) / 1000;
    this.pulsePhase += dt * 4.5;

    const lerp = Math.min(1, dt * 16);
    this.container.x = Phaser.Math.Linear(this.container.x, this.targetX, lerp);
    this.container.y = Phaser.Math.Linear(this.container.y, this.targetY, lerp);
    this.container.setScale(this.facing, 1);

    if (this.state === "sleeping") {
      this.bodyShape.y = -15;
      this.bodyShape.setScale(1.12, 0.72);
      this.tendrilLeft.setPosition(-6, -26).setAngle(-55);
      this.tendrilRight.setPosition(6, -26).setAngle(48);
    } else if (this.state === "listening") {
      this.bodyShape.y = -28;
      this.bodyShape.setScale(0.96, 1.06);
      const twitch = Math.sin(this.pulsePhase * 2.2) * 14;
      this.tendrilLeft.setPosition(-6, -48).setAngle(-22 + twitch);
      this.tendrilRight.setPosition(6, -48).setAngle(22 - twitch);
    } else if (this.state === "chasing" || this.state === "attacking") {
      this.bodyShape.y = -25;
      this.bodyShape.setScale(1.06, 0.96);
      const lunge = this.state === "attacking" ? 18 : 0;
      this.tendrilLeft.setPosition(-4 + lunge * 0.2, -45).setAngle(-38);
      this.tendrilRight.setPosition(8 + lunge * 0.2, -45).setAngle(12);
    } else {
      this.bodyShape.y = -26;
      this.bodyShape.setScale(1, 1);
      const sway = Math.sin(this.pulsePhase) * 8;
      this.tendrilLeft.setPosition(-6, -46).setAngle(-14 + sway);
      this.tendrilRight.setPosition(6, -46).setAngle(14 + sway);
    }

    this.aura.setScale(1 + 0.08 * Math.sin(this.pulsePhase));
  }

  destroy(): void {
    this.container.destroy();
  }
}

export function spawnSoundWaveVisual(
  scene: Phaser.Scene,
  wave: SoundWaveBroadcast
): void {
  const colorByKind: Record<SoundWaveBroadcast["kind"], number> = {
    footstep: 0x94a3b8,
    run: 0x67e8f9,
    jump: 0x38bdf8,
    land: 0xfbbf24,
    metal: 0xf59e0b,
    splash: 0x0ea5e9,
    pebble: 0x5eead4,
  };

  const color = colorByKind[wave.kind] ?? 0x67e8f9;
  const maxRadius = Math.min(180, Math.max(28, wave.radius * 0.32));

  const ring = scene.add.circle(wave.x, wave.y - 6, 8, color, 0);
  ring.setStrokeStyle(2, color, Math.min(0.9, 0.35 + wave.intensity * 0.5));
  ring.setDepth(13);

  scene.tweens.add({
    targets: ring,
    radius: maxRadius,
    alpha: 0,
    duration: 460,
    ease: "Quad.easeOut",
    onComplete: () => ring.destroy(),
  });
}

export function spawnPebbleArcVisual(
  scene: Phaser.Scene,
  pebble: PebbleThrowBroadcast
): void {
  const stone = scene.add.circle(pebble.startX, pebble.startY, 4.5, 0xe2e8f0, 0.95);
  stone.setStrokeStyle(1.5, 0x5eead4, 1);
  stone.setDepth(14);

  const midX = (pebble.startX + pebble.impactX) / 2;
  const peakY = Math.min(pebble.startY, pebble.impactY) - 85;

  scene.tweens.add({
    targets: stone,
    x: midX,
    y: peakY,
    duration: 160,
    ease: "Quad.easeOut",
    onComplete: () => {
      scene.tweens.add({
        targets: stone,
        x: pebble.impactX,
        y: pebble.impactY - 4,
        duration: 170,
        ease: "Quad.easeIn",
        onComplete: () => stone.destroy(),
      });
    },
  });
}
