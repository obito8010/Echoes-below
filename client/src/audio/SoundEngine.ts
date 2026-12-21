import { SettingsStore } from "../ui/SettingsStore";

export type AudioBusName = "music" | "sfx" | "ambience";

/**
 * Shared procedural Web Audio core with separate Music, SFX, and Ambience buses,
 * stereo spatial panning, reusable noise buffers, and clean browser autoplay unlock.
 */
class SoundEngineImpl {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private unlocked = false;
  private listenersInstalled = false;
  private readonly unlockCallbacks = new Set<() => void>();

  constructor() {
    this.installGestureUnlock();
    SettingsStore.subscribe(() => {
      this.applyVolumes();
    });
  }

  installGestureUnlock(): void {
    if (this.listenersInstalled || typeof window === "undefined") {
      return;
    }
    this.listenersInstalled = true;

    const handleGesture = () => {
      this.unlockFromUserGesture();
    };

    window.addEventListener("pointerdown", handleGesture, { capture: true, passive: true });
    window.addEventListener("keydown", handleGesture, { capture: true, passive: true });
    window.addEventListener("touchstart", handleGesture, { capture: true, passive: true });
  }

  unlockFromUserGesture(): void {
    const AudioCtx = window.AudioContext;
    if (!AudioCtx) {
      return;
    }

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.buildBuses(this.ctx);
    }

    const wasUnlocked = this.unlocked;
    this.unlocked = true;

    if (this.ctx.state === "suspended") {
      void this.ctx.resume().then(() => {
        this.applyVolumes();
        this.flushUnlockCallbacks();
      });
    } else if (!wasUnlocked) {
      this.applyVolumes();
      this.flushUnlockCallbacks();
    }
  }

  isUnlocked(): boolean {
    return this.unlocked && this.ctx !== null && this.ctx.state === "running";
  }

  onUnlock(callback: () => void): () => void {
    this.unlockCallbacks.add(callback);
    if (this.unlocked) {
      callback();
    }
    return () => {
      this.unlockCallbacks.delete(callback);
    };
  }

  getContext(): AudioContext | null {
    if (!this.unlocked) {
      return null;
    }
    if (this.ctx && this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  getBus(name: AudioBusName): GainNode | null {
    if (!this.getContext()) {
      return null;
    }
    if (name === "music") {
      return this.musicGain;
    }
    if (name === "sfx") {
      return this.sfxGain;
    }
    return this.ambienceGain;
  }

  getNoiseBuffer(): AudioBuffer | null {
    const ctx = this.getContext();
    if (!ctx) {
      return null;
    }
    if (!this.noiseBuffer) {
      const length = Math.floor(ctx.sampleRate * 1.6);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < length; i += 1) {
        const white = Math.random() * 2 - 1;
        // Softly filtered warm noise suitable for stone, air, and water
        lastOut = (lastOut + 0.08 * white) / 1.08;
        data[i] = white * 0.65 + lastOut * 0.9;
      }
      this.noiseBuffer = buffer;
    }
    return this.noiseBuffer;
  }

  /**
   * Builds a stereo-panned, distance-attenuated audio node chain routed to a bus.
   */
  createSpatialSink(
    bus: AudioBusName,
    sourceX: number,
    listenerX: number,
    maxDistance = 950
  ): { input: AudioNode; attenuation: number } | null {
    const ctx = this.getContext();
    const targetBus = this.getBus(bus);
    if (!ctx || !targetBus) {
      return null;
    }

    const dx = sourceX - listenerX;
    const dist = Math.abs(dx);
    if (dist >= maxDistance) {
      return null;
    }

    const linear = Math.max(0, 1 - dist / maxDistance);
    const attenuation = Math.pow(linear, 1.35);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(attenuation, ctx.currentTime);

    if (typeof ctx.createStereoPanner === "function") {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(
        Math.max(-0.88, Math.min(0.88, dx / 520)),
        ctx.currentTime
      );
      gain.connect(panner);
      panner.connect(targetBus);
    } else {
      gain.connect(targetBus);
    }

    return { input: gain, attenuation };
  }

  private buildBuses(ctx: AudioContext): void {
    this.masterGain = ctx.createGain();
    this.musicGain = ctx.createGain();
    this.sfxGain = ctx.createGain();
    this.ambienceGain = ctx.createGain();

    this.musicGain.connect(this.masterGain);
    this.sfxGain.connect(this.masterGain);
    this.ambienceGain.connect(this.masterGain);
    this.masterGain.connect(ctx.destination);

    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (
      !this.ctx ||
      !this.masterGain ||
      !this.musicGain ||
      !this.sfxGain ||
      !this.ambienceGain
    ) {
      return;
    }

    const settings = SettingsStore.get();
    const now = this.ctx.currentTime;
    const master = settings.muted ? 0.0001 : settings.masterVolume / 100;

    this.masterGain.gain.setTargetAtTime(Math.max(0.0001, master), now, 0.06);
    this.musicGain.gain.setTargetAtTime(settings.musicVolume / 100, now, 0.06);
    this.sfxGain.gain.setTargetAtTime(settings.sfxVolume / 100, now, 0.06);
    this.ambienceGain.gain.setTargetAtTime(
      settings.ambienceVolume / 100,
      now,
      0.06
    );
  }

  public playBossCue(
    kind: "entrance" | "windup" | "cleave" | "slam" | "projectile" | "hit" | "phase" | "defeat"
  ): void {
    const ctx = this.ctx;
    const sfx = this.sfxGain;
    if (!ctx || !sfx || !this.isUnlocked()) {
      return;
    }
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    if (kind === "entrance" || kind === "phase") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(kind === "phase" ? 110 : 82, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.55);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
      osc.connect(gain);
      gain.connect(sfx);
      osc.start(now);
      osc.stop(now + 0.6);
    } else if (kind === "slam" || kind === "defeat") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(kind === "defeat" ? 160 : 120, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + (kind === "defeat" ? 0.85 : 0.35));
      gain.gain.setValueAtTime(kind === "defeat" ? 0.2 : 0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + (kind === "defeat" ? 0.88 : 0.36));
      osc.connect(gain);
      gain.connect(sfx);
      osc.start(now);
      osc.stop(now + (kind === "defeat" ? 0.9 : 0.38));
    } else {
      osc.type = kind === "hit" ? "square" : "triangle";
      const startHz = kind === "windup" ? 180 : kind === "projectile" ? 340 : kind === "cleave" ? 260 : 210;
      const endHz = kind === "windup" ? 280 : kind === "projectile" ? 140 : 95;
      osc.frequency.setValueAtTime(startHz, now);
      osc.frequency.exponentialRampToValueAtTime(endHz, now + 0.16);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain);
      gain.connect(sfx);
      osc.start(now);
      osc.stop(now + 0.19);
    }
  }

  private flushUnlockCallbacks(): void {
    for (const cb of this.unlockCallbacks) {
      cb();
    }
  }
}

export const SoundEngine = new SoundEngineImpl();
