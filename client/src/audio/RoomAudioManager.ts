import type { RoomAudioConfig } from "../levels/LevelTypes";
import { SoundEngine } from "./SoundEngine";

/**
 * Manages per-room atmospheric music pads and continuous environmental ambience,
 * waiting cleanly for browser audio unlock and scaling with Music & Ambience volume buses.
 */
export class RoomAudioManager {
  private pendingConfig: RoomAudioConfig | null = null;
  private activeTrackId = "";

  private droneOsc: OscillatorNode | null = null;
  private harmonyOsc: OscillatorNode | null = null;
  private lfoOsc: OscillatorNode | null = null;
  private musicPadGain: GainNode | null = null;

  private ambienceNoiseSrc: AudioBufferSourceNode | null = null;
  private ambienceGain: GainNode | null = null;

  private readonly unsubscribeUnlock: () => void;

  constructor() {
    this.unsubscribeUnlock = SoundEngine.onUnlock(() => {
      if (this.pendingConfig && !this.droneOsc) {
        this.startRoomAudio(this.pendingConfig);
      }
    });
  }

  playRoomAudio(config: RoomAudioConfig): void {
    this.pendingConfig = config;
    if (this.activeTrackId === config.trackId && this.droneOsc) {
      return;
    }

    this.stopCurrentTrack();
    this.activeTrackId = config.trackId;
    this.startRoomAudio(config);
  }

  private startRoomAudio(config: RoomAudioConfig): void {
    const ctx = SoundEngine.getContext();
    const musicBus = SoundEngine.getBus("music");
    const ambienceBus = SoundEngine.getBus("ambience");
    const noiseBuffer = SoundEngine.getNoiseBuffer();
    if (!ctx || !musicBus || !ambienceBus) {
      return;
    }

    try {
      const now = ctx.currentTime;

      // 1. Atmospheric Music Layer (Music Bus)
      const padGain = ctx.createGain();
      padGain.gain.setValueAtTime(0.0001, now);
      padGain.gain.linearRampToValueAtTime(0.042, now + 0.9);
      padGain.connect(musicBus);

      const padFilter = ctx.createBiquadFilter();
      padFilter.type = "lowpass";
      padFilter.frequency.setValueAtTime(config.ambientKind === "shelter" ? 640 : 480, now);
      padFilter.connect(padGain);

      const drone = ctx.createOscillator();
      drone.type = "sine";
      drone.frequency.setValueAtTime(config.droneHz, now);
      drone.connect(padFilter);
      drone.start(now);

      const harmony = ctx.createOscillator();
      harmony.type = config.ambientKind === "choir" ? "triangle" : "sine";
      harmony.frequency.setValueAtTime(config.harmonyHz, now);
      harmony.connect(padFilter);
      harmony.start(now);

      // Gentle slow harmonic breathing LFO
      const lfo = ctx.createOscillator();
      const lfoDepth = ctx.createGain();
      lfo.type = "sine";
      lfo.frequency.setValueAtTime(0.14, now);
      lfoDepth.gain.setValueAtTime(110, now);
      lfo.connect(lfoDepth);
      lfoDepth.connect(padFilter.frequency);
      lfo.start(now);

      this.musicPadGain = padGain;
      this.droneOsc = drone;
      this.harmonyOsc = harmony;
      this.lfoOsc = lfo;

      // 2. Continuous Environmental Ambience Layer (Ambience Bus)
      if (noiseBuffer) {
        const ambSrc = ctx.createBufferSource();
        ambSrc.buffer = noiseBuffer;
        ambSrc.loop = true;

        const ambFilter = ctx.createBiquadFilter();
        ambFilter.type = config.ambientKind === "water" ? "bandpass" : "lowpass";
        const cutoffByKind: Record<RoomAudioConfig["ambientKind"], number> = {
          sanctuary: 240,
          shelter: 390,
          choir: 290,
          roots: 310,
          water: 560,
          abyss: 170,
        };
        ambFilter.frequency.setValueAtTime(cutoffByKind[config.ambientKind], now);
        ambFilter.Q.setValueAtTime(config.ambientKind === "water" ? 1.6 : 0.7, now);

        const ambGain = ctx.createGain();
        ambGain.gain.setValueAtTime(0.0001, now);
        ambGain.gain.linearRampToValueAtTime(0.036, now + 1.0);

        ambSrc.connect(ambFilter);
        ambFilter.connect(ambGain);
        ambGain.connect(ambienceBus);
        ambSrc.start(now);

        this.ambienceNoiseSrc = ambSrc;
        this.ambienceGain = ambGain;
      }
    } catch {
      // Ignore Web Audio edge errors
    }
  }

  private stopCurrentTrack(): void {
    try {
      this.droneOsc?.stop();
      this.droneOsc?.disconnect();
      this.harmonyOsc?.stop();
      this.harmonyOsc?.disconnect();
      this.lfoOsc?.stop();
      this.lfoOsc?.disconnect();
      this.musicPadGain?.disconnect();

      this.ambienceNoiseSrc?.stop();
      this.ambienceNoiseSrc?.disconnect();
      this.ambienceGain?.disconnect();
    } catch {
      // Ignore already stopped oscillators
    }
    this.droneOsc = null;
    this.harmonyOsc = null;
    this.lfoOsc = null;
    this.musicPadGain = null;
    this.ambienceNoiseSrc = null;
    this.ambienceGain = null;
  }

  destroy(): void {
    this.unsubscribeUnlock();
    this.stopCurrentTrack();
    this.pendingConfig = null;
  }
}
