import type { RoomAudioConfig } from "../levels/LevelTypes";
import { SoundEngine } from "./SoundEngine";

type RegionProfile = {
  filterType: BiquadFilterType;
  cutoffHz: number;
  q: number;
  lfoHz: number;
  lfoDepthHz: number;
  bedGain: number;
  accentKind:
    | "awakening"
    | "sanctuary"
    | "passage"
    | "bloom"
    | "underwater"
    | "canopy";
};

type AmbienceLayer = {
  masterGain: GainNode;
  bedFilter: BiquadFilterNode;
  sources: AudioScheduledSourceNode[];
  nodes: AudioNode[];
  accentTimer: number | null;
  disposeTimer: number | null;
};

/**
 * Manages regional environmental ambience during gameplay exploration.
 * Continuous background music is intentionally disabled during gameplay so
 * exploration relies on atmospheric spatial ambience and gameplay SFX.
 */
export class RoomAudioManager {
  private pendingConfig: RoomAudioConfig | null = null;
  private activeTrackId = "";
  private activeLayer: AmbienceLayer | null = null;
  private readonly fadingLayers = new Set<AmbienceLayer>();
  private readonly unsubscribeUnlock: () => void;

  constructor() {
    this.unsubscribeUnlock = SoundEngine.onUnlock(() => {
      if (this.pendingConfig && !this.activeLayer) {
        this.startRoomAmbience(this.pendingConfig);
      }
    });
  }

  playRoomAudio(config: RoomAudioConfig): void {
    this.pendingConfig = config;
    if (this.activeTrackId === config.trackId && this.activeLayer) {
      return;
    }

    if (this.activeLayer) {
      this.fadeOutAndDisposeLayer(this.activeLayer, 1.1);
      this.activeLayer = null;
    }

    this.activeTrackId = config.trackId;
    this.startRoomAmbience(config);
  }

  private getProfile(config: RoomAudioConfig): RegionProfile {
    const id = config.trackId;
    if (id === "awakening") {
      return {
        filterType: "bandpass",
        cutoffHz: 420,
        q: 0.65,
        lfoHz: 0.11,
        lfoDepthHz: 110,
        bedGain: 0.032,
        accentKind: "awakening",
      };
    }
    if (id === "shelter" || id === "shelter_shop") {
      return {
        filterType: "lowpass",
        cutoffHz: 360,
        q: 0.7,
        lfoHz: 0.1,
        lfoDepthHz: 85,
        bedGain: 0.028,
        accentKind: "sanctuary",
      };
    }
    if (id === "passage") {
      return {
        filterType: "lowpass",
        cutoffHz: 210,
        q: 0.9,
        lfoHz: 0.07,
        lfoDepthHz: 55,
        bedGain: 0.034,
        accentKind: "passage",
      };
    }
    if (id === "hollow_bloom") {
      return {
        filterType: "bandpass",
        cutoffHz: 460,
        q: 0.85,
        lfoHz: 0.13,
        lfoDepthHz: 120,
        bedGain: 0.026,
        accentKind: "bloom",
      };
    }
    if (id === "drowned_archives" || id === "flooded") {
      return {
        filterType: "lowpass",
        cutoffHz: 230,
        q: 1.4,
        lfoHz: 0.16,
        lfoDepthHz: 70,
        bedGain: 0.038,
        accentKind: "underwater",
      };
    }
    if (id === "shattered_canopy") {
      return {
        filterType: "bandpass",
        cutoffHz: 510,
        q: 0.6,
        lfoHz: 0.14,
        lfoDepthHz: 170,
        bedGain: 0.034,
        accentKind: "canopy",
      };
    }

    // Fallback mapping for additional regions
    switch (config.ambientKind) {
      case "water":
        return {
          filterType: "lowpass",
          cutoffHz: 240,
          q: 1.3,
          lfoHz: 0.15,
          lfoDepthHz: 75,
          bedGain: 0.035,
          accentKind: "underwater",
        };
      case "roots":
        return {
          filterType: "lowpass",
          cutoffHz: 320,
          q: 0.75,
          lfoHz: 0.11,
          lfoDepthHz: 90,
          bedGain: 0.028,
          accentKind: "bloom",
        };
      case "shelter":
        return {
          filterType: "lowpass",
          cutoffHz: 350,
          q: 0.7,
          lfoHz: 0.1,
          lfoDepthHz: 80,
          bedGain: 0.026,
          accentKind: "sanctuary",
        };
      case "abyss":
        return {
          filterType: "lowpass",
          cutoffHz: 175,
          q: 0.9,
          lfoHz: 0.06,
          lfoDepthHz: 45,
          bedGain: 0.034,
          accentKind: "passage",
        };
      case "choir":
      case "sanctuary":
      default:
        return {
          filterType: "lowpass",
          cutoffHz: 270,
          q: 0.7,
          lfoHz: 0.09,
          lfoDepthHz: 70,
          bedGain: 0.028,
          accentKind: "awakening",
        };
    }
  }

  private startRoomAmbience(config: RoomAudioConfig): void {
    const ctx = SoundEngine.getContext();
    const ambienceBus = SoundEngine.getBus("ambience");
    const noiseBuffer = SoundEngine.getNoiseBuffer();
    if (!ctx || !ambienceBus || !noiseBuffer) {
      return;
    }

    try {
      const now = ctx.currentTime;
      const profile = this.getProfile(config);

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.0001, now);
      masterGain.gain.linearRampToValueAtTime(1.0, now + 1.1);
      masterGain.connect(ambienceBus);

      const bedSrc = ctx.createBufferSource();
      bedSrc.buffer = noiseBuffer;
      bedSrc.loop = true;

      const bedFilter = ctx.createBiquadFilter();
      bedFilter.type = profile.filterType;
      bedFilter.frequency.setValueAtTime(profile.cutoffHz, now);
      bedFilter.Q.setValueAtTime(profile.q, now);

      const bedGain = ctx.createGain();
      bedGain.gain.setValueAtTime(profile.bedGain, now);

      const lfo = ctx.createOscillator();
      const lfoDepth = ctx.createGain();
      lfo.type = "sine";
      lfo.frequency.setValueAtTime(profile.lfoHz, now);
      lfoDepth.gain.setValueAtTime(profile.lfoDepthHz, now);
      lfo.connect(lfoDepth);
      lfoDepth.connect(bedFilter.frequency);
      lfo.start(now);

      bedSrc.connect(bedFilter);
      bedFilter.connect(bedGain);
      bedGain.connect(masterGain);
      bedSrc.start(now);

      const layer: AmbienceLayer = {
        masterGain,
        bedFilter,
        sources: [bedSrc, lfo],
        nodes: [bedFilter, bedGain, lfoDepth, masterGain],
        accentTimer: null,
        disposeTimer: null,
      };

      this.activeLayer = layer;
      this.scheduleNextAccent(layer, profile.accentKind);
    } catch {
      // Ignore Web Audio edge errors
    }
  }

  setHollowBloomZone(
    zone: "forest" | "waterfall" | "depths" | "greenhouse" | "arena"
  ): void {
    const layer = this.activeLayer;
    const ctx = SoundEngine.getContext();
    if (!layer || !ctx) {
      return;
    }
    const targetHz =
      zone === "depths"
        ? 230
        : zone === "waterfall"
          ? 680
          : zone === "greenhouse"
            ? 520
            : zone === "arena"
              ? 280
              : 460;
    try {
      layer.bedFilter.frequency.setTargetAtTime(targetHz, ctx.currentTime, 0.35);
    } catch {
      // Ignore Web Audio edge errors
    }
  }

  private scheduleNextAccent(
    layer: AmbienceLayer,
    kind: RegionProfile["accentKind"]
  ): void {
    if (this.activeLayer !== layer) {
      return;
    }
    const delayMs = 4200 + Math.random() * 5200;
    layer.accentTimer = window.setTimeout(() => {
      layer.accentTimer = null;
      if (this.activeLayer !== layer) {
        return;
      }
      this.triggerRegionalAccent(layer, kind);
      this.scheduleNextAccent(layer, kind);
    }, delayMs);
  }

  private triggerRegionalAccent(
    layer: AmbienceLayer,
    kind: RegionProfile["accentKind"]
  ): void {
    const ctx = SoundEngine.getContext();
    const noiseBuffer = SoundEngine.getNoiseBuffer();
    if (!ctx || !noiseBuffer) {
      return;
    }

    try {
      const now = ctx.currentTime;
      const pan = ctx.createStereoPanner();
      pan.pan.setValueAtTime((Math.random() * 2 - 1) * 0.55, now);
      pan.connect(layer.masterGain);

      if (kind === "awakening") {
        // Gentle bird-like harmonic chirp or soft leaf rustle
        if (Math.random() < 0.5) {
          this.playSoftTone(ctx, pan, "sine", 1480 + Math.random() * 320, 1920, 0.14, 0.014);
        } else {
          this.playFilteredNoise(ctx, pan, noiseBuffer, "bandpass", 1600, 0.55, 0.014);
        }
      } else if (kind === "sanctuary") {
        // Trickling water droplet or subtle organic wood creak
        if (Math.random() < 0.65) {
          this.playSoftTone(ctx, pan, "sine", 620 + Math.random() * 180, 960, 0.09, 0.016);
        } else {
          this.playSoftTone(ctx, pan, "triangle", 155, 118, 0.28, 0.014);
        }
      } else if (kind === "passage") {
        // Distant water drip, subtle cave echo, stone creak, or deep underground rumble
        const roll = Math.random();
        if (roll < 0.48) {
          this.playSoftTone(ctx, pan, "sine", 780 + Math.random() * 140, 1260, 0.08, 0.017);
        } else if (roll < 0.72) {
          this.playSoftTone(ctx, pan, "triangle", 360, 275, 0.28, 0.012);
        } else if (roll < 0.88) {
          this.playSoftTone(ctx, pan, "triangle", 142, 108, 0.34, 0.013);
        } else {
          this.playSoftTone(ctx, pan, "sine", 62, 46, 0.9, 0.02);
        }
      } else if (kind === "bloom") {
        // Delicate bioluminescent chime or soft insect flutter
        if (Math.random() < 0.55) {
          const notes = [880, 1046.5, 1174.6, 1318.5];
          const f = notes[Math.floor(Math.random() * notes.length)];
          this.playSoftTone(ctx, pan, "sine", f, f * 1.01, 0.45, 0.012);
        } else {
          this.playFilteredNoise(ctx, pan, noiseBuffer, "bandpass", 2400, 0.28, 0.011);
        }
      } else if (kind === "underwater") {
        // Muffled underwater bubble or gentle surge
        if (Math.random() < 0.65) {
          const base = 280 + Math.random() * 160;
          this.playSoftTone(ctx, pan, "sine", base, base * 1.65, 0.11, 0.018);
        } else {
          this.playFilteredNoise(ctx, pan, noiseBuffer, "lowpass", 320, 0.9, 0.018);
        }
      } else if (kind === "canopy") {
        // Wind gust through leaves or distant low thunder
        if (Math.random() < 0.75) {
          this.playFilteredNoise(ctx, pan, noiseBuffer, "bandpass", 950, 0.85, 0.018);
        } else {
          this.playFilteredNoise(ctx, pan, noiseBuffer, "lowpass", 130, 1.4, 0.026);
        }
      }
    } catch {
      // Ignore Web Audio edge errors
    }
  }

  private playSoftTone(
    ctx: AudioContext,
    dest: AudioNode,
    type: OscillatorType,
    startHz: number,
    endHz: number,
    durationSec: number,
    peakGain: number
  ): void {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startHz, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endHz), now + durationSec);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + durationSec * 0.2);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  private playFilteredNoise(
    ctx: AudioContext,
    dest: AudioNode,
    noiseBuffer: AudioBuffer,
    filterType: BiquadFilterType,
    freqHz: number,
    durationSec: number,
    peakGain: number
  ): void {
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freqHz, now);
    filter.Q.setValueAtTime(1.1, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + durationSec * 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(now);
    src.stop(now + durationSec + 0.02);
  }

  private fadeOutAndDisposeLayer(
    layer: AmbienceLayer,
    durationSec: number
  ): void {
    if (layer.accentTimer !== null) {
      window.clearTimeout(layer.accentTimer);
      layer.accentTimer = null;
    }

    const ctx = SoundEngine.getContext();
    if (!ctx) {
      this.disposeLayerImmediate(layer);
      return;
    }

    this.fadingLayers.add(layer);
    const now = ctx.currentTime;
    const g = layer.masterGain.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(Math.max(0.0001, g.value), now);
    g.linearRampToValueAtTime(0.0001, now + durationSec);

    layer.disposeTimer = window.setTimeout(() => {
      layer.disposeTimer = null;
      this.fadingLayers.delete(layer);
      this.disposeLayerImmediate(layer);
    }, Math.ceil(durationSec * 1000) + 60);
  }

  private disposeLayerImmediate(layer: AmbienceLayer): void {
    if (layer.accentTimer !== null) {
      window.clearTimeout(layer.accentTimer);
      layer.accentTimer = null;
    }
    if (layer.disposeTimer !== null) {
      window.clearTimeout(layer.disposeTimer);
      layer.disposeTimer = null;
    }
    for (const src of layer.sources) {
      try {
        src.stop();
      } catch {
        // ignore
      }
      try {
        src.disconnect();
      } catch {
        // ignore
      }
    }
    for (const node of layer.nodes) {
      try {
        node.disconnect();
      } catch {
        // ignore
      }
    }
  }

  destroy(): void {
    this.unsubscribeUnlock();
    if (this.activeLayer) {
      this.disposeLayerImmediate(this.activeLayer);
      this.activeLayer = null;
    }
    for (const layer of this.fadingLayers) {
      this.disposeLayerImmediate(layer);
    }
    this.fadingLayers.clear();
    this.pendingConfig = null;
    this.activeTrackId = "";
  }
}
