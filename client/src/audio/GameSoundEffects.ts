import type { ListenerState, SoundKind } from "../network/GameplaySync";
import { SoundEngine } from "./SoundEngine";

export type SurfaceKind = "stone" | "moss" | "metal" | "water" | "wood";

/**
 * Pure procedural Web Audio sound effect synthesizer for ECHOES BELOW.
 * Generates surface-aware footsteps, water/plant/creature textures, Listener cues,
 * doors, puzzles, and story stingers with zero copyrighted assets.
 */
class GameSoundEffectsImpl {
  private lastFootstepMs = 0;
  private lastPartnerFootstepMs = 0;
  private lastSwimMs = 0;
  private lastDropMs = 0;
  private lastPlantChimeMs = 0;
  private lastCreatureCallMs = 0;

  playFootstep(
    surface: SurfaceKind,
    sourceX: number,
    listenerX: number,
    running: boolean,
    isRemote = false
  ): void {
    const nowMs = performance.now();
    const cadence = running ? 210 : 340;
    if (isRemote) {
      if (nowMs - this.lastPartnerFootstepMs < cadence) {
        return;
      }
      this.lastPartnerFootstepMs = nowMs;
    } else {
      if (nowMs - this.lastFootstepMs < cadence) {
        return;
      }
      this.lastFootstepMs = nowMs;
    }

    const ctx = SoundEngine.getContext();
    const sink = SoundEngine.createSpatialSink("sfx", sourceX, listenerX, 900);
    const noiseBuf = SoundEngine.getNoiseBuffer();
    if (!ctx || !sink || !noiseBuf) {
      return;
    }

    const scale = (running ? 1 : 0.65) * (isRemote ? 0.72 : 1);

    if (surface === "metal") {
      // Resonant metallic floor ring
      this.tone(ctx, sink.input, "triangle", 390 + Math.random() * 45, 290, 0.16, 0.085 * scale);
      this.tone(ctx, sink.input, "sine", 640 + Math.random() * 55, 510, 0.19, 0.055 * scale);
      this.noiseBurst(ctx, sink.input, noiseBuf, "bandpass", 1450, 0.06, 0.05 * scale);
      return;
    }

    if (surface === "water") {
      this.noiseBurst(ctx, sink.input, noiseBuf, "bandpass", 780, 0.14, 0.09 * scale);
      this.tone(ctx, sink.input, "sine", 420, 210, 0.08, 0.04 * scale);
      return;
    }

    if (surface === "moss") {
      this.noiseBurst(ctx, sink.input, noiseBuf, "lowpass", 460, 0.075, 0.055 * scale);
      return;
    }

    if (surface === "wood") {
      this.tone(ctx, sink.input, "triangle", 225, 115, 0.08, 0.07 * scale);
      this.noiseBurst(ctx, sink.input, noiseBuf, "lowpass", 720, 0.05, 0.04 * scale);
      return;
    }

    // Default ancient stone step
    this.tone(ctx, sink.input, "sine", 145 + Math.random() * 25, 68, 0.06, 0.065 * scale);
    this.noiseBurst(ctx, sink.input, noiseBuf, "bandpass", 920, 0.05, 0.05 * scale);
  }

  playJump(surface: SurfaceKind, sourceX: number, listenerX: number): void {
    const ctx = SoundEngine.getContext();
    const sink = SoundEngine.createSpatialSink("sfx", sourceX, listenerX, 900);
    const noiseBuf = SoundEngine.getNoiseBuffer();
    if (!ctx || !sink || !noiseBuf) {
      return;
    }

    const basePitch = surface === "metal" ? 260 : 185;
    this.tone(ctx, sink.input, "sine", basePitch, basePitch * 1.7, 0.12, 0.065);
    this.noiseBurst(ctx, sink.input, noiseBuf, "highpass", 650, 0.09, 0.04);
  }

  playDoubleJump(sourceX: number, listenerX: number): void {
    const ctx = SoundEngine.getContext();
    const sink = SoundEngine.createSpatialSink("sfx", sourceX, listenerX, 900);
    const noiseBuf = SoundEngine.getNoiseBuffer();
    if (!ctx || !sink || !noiseBuf) {
      return;
    }

    this.tone(ctx, sink.input, "sine", 320, 560, 0.14, 0.06);
    this.noiseBurst(ctx, sink.input, noiseBuf, "bandpass", 1150, 0.1, 0.05);
  }

  playClawSlash(isAmber: boolean, sourceX: number, listenerX: number): void {
    const ctx = SoundEngine.getContext();
    const sink = SoundEngine.createSpatialSink("sfx", sourceX, listenerX, 900);
    const noiseBuf = SoundEngine.getNoiseBuffer();
    if (!ctx || !sink || !noiseBuf) {
      return;
    }

    const startHz = isAmber ? 440 : 540;
    const endHz = isAmber ? 190 : 260;
    this.tone(ctx, sink.input, "triangle", startHz, endHz, 0.11, 0.08);
    this.noiseBurst(ctx, sink.input, noiseBuf, "bandpass", isAmber ? 1350 : 1750, 0.11, 0.075);
  }

  playClawHit(isAmber: boolean, sourceX: number, listenerX: number): void {
    const ctx = SoundEngine.getContext();
    const sink = SoundEngine.createSpatialSink("sfx", sourceX, listenerX, 900);
    const noiseBuf = SoundEngine.getNoiseBuffer();
    if (!ctx || !sink || !noiseBuf) {
      return;
    }

    this.tone(ctx, sink.input, "sawtooth", isAmber ? 280 : 340, 110, 0.12, 0.09);
    this.tone(ctx, sink.input, "sine", isAmber ? 620 : 780, 420, 0.15, 0.07);
    this.noiseBurst(ctx, sink.input, noiseBuf, "bandpass", 960, 0.09, 0.065);
  }

  playLanding(
    surface: SurfaceKind,
    landingSpeed: number,
    sourceX: number,
    listenerX: number
  ): void {
    const ctx = SoundEngine.getContext();
    const sink = SoundEngine.createSpatialSink("sfx", sourceX, listenerX, 1000);
    const noiseBuf = SoundEngine.getNoiseBuffer();
    if (!ctx || !sink || !noiseBuf) {
      return;
    }

    const weight = Math.min(1.25, Math.max(0.45, landingSpeed / 480));
    if (surface === "water") {
      this.noiseBurst(ctx, sink.input, noiseBuf, "bandpass", 620, 0.24, 0.12 * weight);
      this.tone(ctx, sink.input, "sine", 340, 140, 0.18, 0.06 * weight);
    } else if (surface === "metal") {
      this.tone(ctx, sink.input, "triangle", 320, 190, 0.24, 0.11 * weight);
      this.tone(ctx, sink.input, "sine", 540, 410, 0.26, 0.07 * weight);
    } else {
      const freq = surface === "moss" ? 95 : 135;
      this.tone(ctx, sink.input, "sine", freq, 48, 0.13, 0.11 * weight);
      this.noiseBurst(ctx, sink.input, noiseBuf, "lowpass", 580, 0.1, 0.08 * weight);
    }
  }

  playWaterEntry(sourceX: number, listenerX: number): void {
    const ctx = SoundEngine.getContext();
    const sink = SoundEngine.createSpatialSink("sfx", sourceX, listenerX, 950);
    const noiseBuf = SoundEngine.getNoiseBuffer();
    if (!ctx || !sink || !noiseBuf) {
      return;
    }
    this.noiseBurst(ctx, sink.input, noiseBuf, "bandpass", 540, 0.26, 0.12);
    this.tone(ctx, sink.input, "sine", 520, 240, 0.16, 0.06);
  }

  playSwimStroke(sourceX: number, listenerX: number): void {
    const nowMs = performance.now();
    if (nowMs - this.lastSwimMs < 460) {
      return;
    }
    this.lastSwimMs = nowMs;

    const ctx = SoundEngine.getContext();
    const sink = SoundEngine.createSpatialSink("sfx", sourceX, listenerX, 850);
    const noiseBuf = SoundEngine.getNoiseBuffer();
    if (!ctx || !sink || !noiseBuf) {
      return;
    }
    this.noiseBurst(ctx, sink.input, noiseBuf, "lowpass", 520, 0.16, 0.055);
  }

  playWaterDrop(sourceX: number, listenerX: number): void {
    const nowMs = performance.now();
    if (nowMs - this.lastDropMs < 550) {
      return;
    }
    this.lastDropMs = nowMs;

    const ctx = SoundEngine.getContext();
    const sink = SoundEngine.createSpatialSink("ambience", sourceX, listenerX, 760);
    if (!ctx || !sink) {
      return;
    }
    const base = 760 + Math.random() * 240;
    this.tone(ctx, sink.input, "sine", base, base * 1.55, 0.085, 0.036);
  }

  playPlantPulse(sourceX: number, listenerX: number): void {
    const nowMs = performance.now();
    if (nowMs - this.lastPlantChimeMs < 2400) {
      return;
    }
    this.lastPlantChimeMs = nowMs;

    const ctx = SoundEngine.getContext();
    const sink = SoundEngine.createSpatialSink("ambience", sourceX, listenerX, 760);
    if (!ctx || !sink) {
      return;
    }
    const pitch = 680 + Math.random() * 240;
    this.tone(ctx, sink.input, "sine", pitch, pitch * 1.12, 0.34, 0.032);
  }

  playDistantCreatureCall(sourceX: number, listenerX: number): void {
    const nowMs = performance.now();
    if (nowMs - this.lastCreatureCallMs < 7500) {
      return;
    }
    this.lastCreatureCallMs = nowMs;

    const ctx = SoundEngine.getContext();
    const sink = SoundEngine.createSpatialSink("ambience", sourceX, listenerX, 1800);
    if (!ctx || !sink) {
      return;
    }
    this.tone(ctx, sink.input, "sine", 148, 92, 0.95, 0.048);
    this.tone(ctx, sink.input, "triangle", 222, 138, 0.85, 0.022);
  }

  playSentinelAlert(sourceX: number, listenerX: number): void {
    const ctx = SoundEngine.getContext();
    const sink = SoundEngine.createSpatialSink("sfx", sourceX, listenerX, 950);
    if (!ctx || !sink) {
      return;
    }
    this.tone(ctx, sink.input, "sawtooth", 240, 320, 0.16, 0.035);
  }

  playListenerCue(state: ListenerState, sourceX: number, listenerX: number): void {
    const ctx = SoundEngine.getContext();
    const sink = SoundEngine.createSpatialSink("sfx", sourceX, listenerX, 1250);
    const noiseBuf = SoundEngine.getNoiseBuffer();
    if (!ctx || !sink || !noiseBuf) {
      return;
    }

    switch (state) {
      case "sleeping":
        this.noiseBurst(ctx, sink.input, noiseBuf, "lowpass", 180, 0.45, 0.05);
        break;
      case "listening":
        // Eerie sonar tendril click
        this.tone(ctx, sink.input, "sine", 1180, 1460, 0.09, 0.065);
        this.tone(ctx, sink.input, "sine", 1560, 1320, 0.12, 0.045, 0.07);
        break;
      case "investigating":
      case "searching":
        this.tone(ctx, sink.input, "triangle", 210, 145, 0.18, 0.08);
        this.noiseBurst(ctx, sink.input, noiseBuf, "bandpass", 680, 0.14, 0.06);
        break;
      case "chasing":
        this.tone(ctx, sink.input, "sawtooth", 175, 295, 0.28, 0.065);
        this.tone(ctx, sink.input, "sine", 350, 590, 0.24, 0.055);
        break;
      case "attacking":
        this.tone(ctx, sink.input, "sawtooth", 440, 120, 0.26, 0.1);
        this.noiseBurst(ctx, sink.input, noiseBuf, "bandpass", 920, 0.22, 0.12);
        break;
      case "retreating":
        this.noiseBurst(ctx, sink.input, noiseBuf, "bandpass", 420, 0.36, 0.08);
        this.tone(ctx, sink.input, "sine", 320, 110, 0.34, 0.06);
        break;
      default:
        break;
    }
  }

  playCrystalPulse(sourceX: number, listenerX: number): void {
    const ctx = SoundEngine.getContext();
    const sink = SoundEngine.createSpatialSink("sfx", sourceX, listenerX, 1400);
    if (!ctx || !sink) {
      return;
    }
    this.tone(ctx, sink.input, "sine", 528, 532, 0.55, 0.085);
    this.tone(ctx, sink.input, "sine", 792, 796, 0.52, 0.065, 0.03);
    this.tone(ctx, sink.input, "triangle", 1056, 1050, 0.45, 0.04, 0.06);
  }

  playPebbleThrow(sourceX: number, listenerX: number): void {
    const ctx = SoundEngine.getContext();
    const sink = SoundEngine.createSpatialSink("sfx", sourceX, listenerX, 900);
    const noiseBuf = SoundEngine.getNoiseBuffer();
    if (!ctx || !sink || !noiseBuf) {
      return;
    }
    this.noiseBurst(ctx, sink.input, noiseBuf, "highpass", 1100, 0.08, 0.05);
    this.tone(ctx, sink.input, "sine", 380, 520, 0.07, 0.035);
  }

  playPebbleImpact(soundKind: SoundKind, impactX: number, listenerX: number): void {
    const ctx = SoundEngine.getContext();
    const sink = SoundEngine.createSpatialSink("sfx", impactX, listenerX, 1200);
    const noiseBuf = SoundEngine.getNoiseBuffer();
    if (!ctx || !sink || !noiseBuf) {
      return;
    }

    if (soundKind === "metal") {
      this.tone(ctx, sink.input, "triangle", 520, 460, 0.34, 0.12);
      this.tone(ctx, sink.input, "sine", 860, 740, 0.36, 0.09);
    } else if (soundKind === "splash") {
      this.noiseBurst(ctx, sink.input, noiseBuf, "bandpass", 720, 0.22, 0.1);
      this.tone(ctx, sink.input, "sine", 620, 320, 0.14, 0.06);
    } else {
      this.tone(ctx, sink.input, "triangle", 360, 190, 0.08, 0.085);
      this.noiseBurst(ctx, sink.input, noiseBuf, "bandpass", 1500, 0.06, 0.06);
    }
  }

  playPlateToggle(active: boolean, plateX: number, listenerX: number): void {
    const ctx = SoundEngine.getContext();
    const sink = SoundEngine.createSpatialSink("sfx", plateX, listenerX, 1200);
    if (!ctx || !sink) {
      return;
    }
    if (active) {
      this.tone(ctx, sink.input, "triangle", 220, 330, 0.12, 0.08);
      this.tone(ctx, sink.input, "sine", 440, 440, 0.18, 0.05, 0.04);
    } else {
      this.tone(ctx, sink.input, "triangle", 240, 140, 0.1, 0.055);
    }
  }

  playDoorOpen(doorX: number, listenerX: number): void {
    const ctx = SoundEngine.getContext();
    const sink = SoundEngine.createSpatialSink("sfx", doorX, listenerX, 1600);
    const noiseBuf = SoundEngine.getNoiseBuffer();
    if (!ctx || !sink || !noiseBuf) {
      return;
    }
    this.noiseBurst(ctx, sink.input, noiseBuf, "lowpass", 260, 0.65, 0.15);
    this.tone(ctx, sink.input, "triangle", 92, 68, 0.62, 0.12);
    this.tone(ctx, sink.input, "sine", 294, 440, 0.5, 0.06, 0.12);
  }

  playCheckpointLit(cpX: number, listenerX: number): void {
    const ctx = SoundEngine.getContext();
    const sink = SoundEngine.createSpatialSink("sfx", cpX, listenerX, 1200);
    if (!ctx || !sink) {
      return;
    }
    this.tone(ctx, sink.input, "sine", 440, 440, 0.32, 0.075);
    this.tone(ctx, sink.input, "sine", 660, 660, 0.42, 0.065, 0.09);
  }

  playSecretDiscovered(secretX: number, listenerX: number): void {
    const ctx = SoundEngine.getContext();
    const sink = SoundEngine.createSpatialSink("sfx", secretX, listenerX, 1200);
    if (!ctx || !sink) {
      return;
    }
    this.tone(ctx, sink.input, "sine", 392, 392, 0.25, 0.065);
    this.tone(ctx, sink.input, "sine", 587.3, 587.3, 0.32, 0.06, 0.08);
    this.tone(ctx, sink.input, "sine", 784, 784, 0.45, 0.055, 0.16);
  }

  playEchoShardCollected(shardX: number, listenerX: number): void {
    const ctx = SoundEngine.getContext();
    const sink = SoundEngine.createSpatialSink("sfx", shardX, listenerX, 1500);
    if (!ctx || !sink) {
      return;
    }
    this.tone(ctx, sink.input, "sine", 523.25, 523.25, 0.26, 0.085);
    this.tone(ctx, sink.input, "triangle", 659.25, 659.25, 0.32, 0.065, 0.05);
    this.tone(ctx, sink.input, "sine", 783.99, 783.99, 0.4, 0.07, 0.1);
    this.tone(ctx, sink.input, "sine", 1046.5, 1052, 0.52, 0.06, 0.15);
  }

  playCaretakerChime(npcX: number, listenerX: number): void {
    const ctx = SoundEngine.getContext();
    const sink = SoundEngine.createSpatialSink("sfx", npcX, listenerX, 950);
    if (!ctx || !sink) {
      return;
    }
    this.tone(ctx, sink.input, "sine", 330, 315, 0.26, 0.06);
    this.tone(ctx, sink.input, "triangle", 495, 510, 0.34, 0.05, 0.06);
  }

  playEchoNestRest(nestX: number, listenerX: number): void {
    const ctx = SoundEngine.getContext();
    const sink = SoundEngine.createSpatialSink("sfx", nestX, listenerX, 1200);
    if (!ctx || !sink) {
      return;
    }
    this.tone(ctx, sink.input, "sine", 440, 444, 0.42, 0.07);
    this.tone(ctx, sink.input, "triangle", 554.37, 558, 0.48, 0.055, 0.07);
    this.tone(ctx, sink.input, "sine", 659.25, 662, 0.56, 0.06, 0.14);
    this.tone(ctx, sink.input, "sine", 880, 882, 0.62, 0.045, 0.22);
  }

  playEchoResonanceEvent(
    kind: "amber_armed" | "cyan_armed" | "solved" | "missed" | "wrong_character",
    sourceX: number,
    listenerX: number
  ): void {
    const ctx = SoundEngine.getContext();
    const sink = SoundEngine.createSpatialSink("sfx", sourceX, listenerX, 1350);
    if (!ctx || !sink) {
      return;
    }
    if (kind === "amber_armed") {
      this.tone(ctx, sink.input, "triangle", 392, 415, 0.28, 0.075);
      this.tone(ctx, sink.input, "sine", 587.33, 592, 0.32, 0.055, 0.05);
    } else if (kind === "cyan_armed") {
      this.tone(ctx, sink.input, "sine", 523.25, 540, 0.28, 0.075);
      this.tone(ctx, sink.input, "sine", 783.99, 792, 0.32, 0.055, 0.05);
    } else if (kind === "solved") {
      this.tone(ctx, sink.input, "triangle", 392, 396, 0.55, 0.08);
      this.tone(ctx, sink.input, "sine", 523.25, 526, 0.6, 0.075, 0.06);
      this.tone(ctx, sink.input, "sine", 659.25, 662, 0.72, 0.065, 0.12);
      this.tone(ctx, sink.input, "sine", 783.99, 788, 0.85, 0.065, 0.18);
      this.tone(ctx, sink.input, "sine", 1046.5, 1052, 0.95, 0.05, 0.25);
    } else if (kind === "missed") {
      this.tone(ctx, sink.input, "sine", 349.23, 246.94, 0.34, 0.055);
      this.tone(ctx, sink.input, "triangle", 261.63, 196, 0.36, 0.045, 0.07);
    } else {
      this.tone(ctx, sink.input, "triangle", 220, 175, 0.16, 0.06);
    }
  }

  playHurt(sourceX: number, listenerX: number): void {
    const ctx = SoundEngine.getContext();
    const sink = SoundEngine.createSpatialSink("sfx", sourceX, listenerX, 950);
    const noiseBuf = SoundEngine.getNoiseBuffer();
    if (!ctx || !sink || !noiseBuf) {
      return;
    }
    this.tone(ctx, sink.input, "sawtooth", 190, 75, 0.22, 0.1);
    this.noiseBurst(ctx, sink.input, noiseBuf, "lowpass", 480, 0.18, 0.1);
  }

  playTitleReveal(roomOrder: number): void {
    const ctx = SoundEngine.getContext();
    const musicBus = SoundEngine.getBus("music");
    if (!ctx || !musicBus) {
      return;
    }
    const base = roomOrder === 2 ? 220 : 196;
    this.tone(ctx, musicBus, "sine", base, base * 1.005, 0.85, 0.055);
    this.tone(ctx, musicBus, "sine", base * 1.5, base * 1.5, 0.95, 0.04, 0.14);
  }

  playShopDoor(): void {
    const ctx = SoundEngine.getContext();
    const sfxBus = SoundEngine.getBus("sfx");
    if (!ctx || !sfxBus) {
      return;
    }
    this.tone(ctx, sfxBus, "triangle", 293.66, 329.63, 0.16, 0.065);
    this.tone(ctx, sfxBus, "sine", 440, 444, 0.24, 0.055, 0.05);
  }

  playShopPurchase(): void {
    const ctx = SoundEngine.getContext();
    const sfxBus = SoundEngine.getBus("sfx");
    if (!ctx || !sfxBus) {
      return;
    }
    this.tone(ctx, sfxBus, "sine", 523.25, 526, 0.18, 0.065);
    this.tone(ctx, sfxBus, "triangle", 659.25, 662, 0.22, 0.06, 0.06);
    this.tone(ctx, sfxBus, "sine", 783.99, 788, 0.34, 0.065, 0.12);
    this.tone(ctx, sfxBus, "sine", 1046.5, 1052, 0.42, 0.05, 0.18);
  }

  playExpeditionComplete(): void {
    const ctx = SoundEngine.getContext();
    const musicBus = SoundEngine.getBus("music");
    if (!ctx || !musicBus) {
      return;
    }
    this.tone(ctx, musicBus, "sine", 261.6, 261.6, 1.1, 0.06);
    this.tone(ctx, musicBus, "sine", 329.6, 329.6, 1.1, 0.05, 0.12);
    this.tone(ctx, musicBus, "sine", 392.0, 392.0, 1.2, 0.05, 0.24);
    this.tone(ctx, musicBus, "sine", 523.2, 523.2, 1.4, 0.045, 0.36);
  }

  private tone(
    ctx: AudioContext,
    dest: AudioNode,
    type: OscillatorType,
    startHz: number,
    endHz: number,
    durationSec: number,
    peakGain: number,
    delaySec = 0
  ): void {
    const t0 = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(25, startHz), t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(25, endHz), t0 + durationSec);

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(peakGain, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(t0);
    osc.stop(t0 + durationSec + 0.02);
  }

  private noiseBurst(
    ctx: AudioContext,
    dest: AudioNode,
    buffer: AudioBuffer,
    filterType: BiquadFilterType,
    filterHz: number,
    durationSec: number,
    peakGain: number
  ): void {
    const t0 = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterHz, t0);
    filter.Q.setValueAtTime(1.4, t0);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(peakGain, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(t0, Math.random() * 0.4, durationSec + 0.02);
  }
}

export const GameSoundEffects = new GameSoundEffectsImpl();
