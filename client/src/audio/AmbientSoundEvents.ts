import Phaser from "phaser";
import { SoundEngine } from "./SoundEngine";

export type CavernSoundKind = "drip" | "echo" | "rumble";

export type EnvironmentalSoundCue = {
  x: number;
  y: number;
  radius: number;
  intensity: number;
  kind: CavernSoundKind;
  wakeSleeping: boolean;
};

/**
 * Emits periodic environmental cavern sound cues with subtle visual sound-ripples
 * and positional Web Audio ambience tones routed through SoundEngine.
 */
export class AmbientSoundEvents {
  private nextEmitTimerMs = 3600;

  constructor(private readonly scene: Phaser.Scene) {}

  update(
    deltaMs: number,
    nearX: number,
    nearY: number,
    onEmit: (cue: EnvironmentalSoundCue) => void
  ): void {
    this.nextEmitTimerMs -= deltaMs;
    if (this.nextEmitTimerMs > 0) {
      return;
    }

    this.nextEmitTimerMs = Phaser.Math.Between(4200, 6800);
    const offsetX = (Math.random() < 0.5 ? -1 : 1) * Phaser.Math.Between(120, 260);
    const kind: CavernSoundKind =
      Math.random() < 0.45 ? "drip" : Math.random() < 0.75 ? "echo" : "rumble";

    const cue: EnvironmentalSoundCue = {
      x: Phaser.Math.Clamp(nearX + offsetX, 80, 3120),
      y: Math.max(240, nearY - Phaser.Math.Between(20, 120)),
      radius: 420,
      intensity: kind === "rumble" ? 1.0 : 0.65,
      kind,
      wakeSleeping: kind === "rumble",
    };

    this.triggerVisualAndAudio(cue, nearX);
    onEmit(cue);
  }

  emitManualCue(
    x: number,
    y: number,
    onEmit: (cue: EnvironmentalSoundCue) => void
  ): void {
    const cue: EnvironmentalSoundCue = {
      x,
      y,
      radius: 480,
      intensity: 1.0,
      kind: "echo",
      wakeSleeping: true,
    };
    this.triggerVisualAndAudio(cue, x);
    onEmit(cue);
  }

  private triggerVisualAndAudio(
    cue: EnvironmentalSoundCue,
    listenerX: number
  ): void {
    const color =
      cue.kind === "drip"
        ? 0x67e8f9
        : cue.kind === "echo"
        ? 0x5eead4
        : 0xfbbf24;

    const ring = this.scene.add.circle(cue.x, cue.y, 6, color, 0);
    ring.setStrokeStyle(2, color, 0.75);
    this.scene.tweens.add({
      targets: ring,
      radius: 56,
      alpha: 0,
      duration: 650,
      ease: "Quad.easeOut",
      onComplete: () => ring.destroy(),
    });

    this.playSubtleProceduralTone(cue.kind, cue.x, listenerX);
  }

  private playSubtleProceduralTone(
    kind: CavernSoundKind,
    sourceX: number,
    listenerX: number
  ): void {
    const ctx = SoundEngine.getContext();
    const sink = SoundEngine.createSpatialSink("ambience", sourceX, listenerX, 950);
    if (!ctx || !sink) {
      return;
    }

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const vol = 0.065;

      if (kind === "drip") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(720, now);
        osc.frequency.exponentialRampToValueAtTime(1180, now + 0.09);
      } else if (kind === "echo") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(420, now);
        osc.frequency.exponentialRampToValueAtTime(330, now + 0.25);
      } else {
        osc.type = "sine";
        osc.frequency.setValueAtTime(95, now);
        osc.frequency.exponentialRampToValueAtTime(55, now + 0.35);
      }

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

      osc.connect(gain);
      gain.connect(sink.input);
      osc.start(now);
      osc.stop(now + 0.36);
    } catch {
      // Ignore Web Audio edge errors
    }
  }

  destroy(): void {
    // Shared audio graph is owned by SoundEngine
  }
}
