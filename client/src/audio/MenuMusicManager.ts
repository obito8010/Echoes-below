import { SoundEngine } from "./SoundEngine";

const MENU_LOOP_URL = "/assets/music/menu_theme_loop.wav";
const TARGET_GAIN = 0.55;

type MusicStateListener = (isPaused: boolean, isPlaying: boolean) => void;

/**
 * Shared singleton Web Audio loop player for Main Menu, Lobby, Matchmaking,
 * and Waiting Room screens. Keeps one continuous session across menu navigation,
 * supports true pause/resume preserving playback position, and fades out cleanly
 * when entering gameplay.
 */
class MenuMusicManagerImpl {
  private buffer: AudioBuffer | null = null;
  private loadingPromise: Promise<AudioBuffer | null> | null = null;
  private source: AudioBufferSourceNode | null = null;
  private gainNode: GainNode | null = null;
  private fadeTimer: number | null = null;
  private pauseTimer: number | null = null;
  private unsubscribeUnlock: (() => void) | null = null;

  private wantsPlaying = false;
  private pausedByUser = false;
  private startedAtCtxTime = 0;
  private pausedOffsetSec = 0;
  private readonly listeners = new Set<MusicStateListener>();

  /**
   * Ensures the menu loop is playing (or queued to start on first user gesture),
   * unless the user explicitly paused it. Calling this repeatedly across
   * MainMenuScene, LobbyScene, and WaitingRoomScene never restarts the track.
   */
  ensurePlaying(): void {
    this.wantsPlaying = true;
    this.cancelTimers();

    if (this.pausedByUser) {
      this.notifyListeners();
      return;
    }

    const ctx = SoundEngine.getContext();
    if (!ctx) {
      this.waitForUnlock();
      this.notifyListeners();
      return;
    }

    if (this.source && this.gainNode) {
      const now = ctx.currentTime;
      this.gainNode.gain.cancelScheduledValues(now);
      this.gainNode.gain.setValueAtTime(this.gainNode.gain.value, now);
      this.gainNode.gain.linearRampToValueAtTime(TARGET_GAIN, now + 0.35);
      this.notifyListeners();
      return;
    }

    void this.loadAndStart(ctx, this.pausedOffsetSec, 1.2);
  }

  /**
   * Pauses menu music while preserving the exact playback position.
   */
  pause(): void {
    if (this.pausedByUser) {
      return;
    }
    this.pausedByUser = true;
    this.cancelTimers();

    const ctx = SoundEngine.getContext();
    if (ctx && this.source && this.gainNode && this.buffer) {
      const elapsed = Math.max(0, ctx.currentTime - this.startedAtCtxTime);
      this.pausedOffsetSec =
        (this.pausedOffsetSec + elapsed) % this.buffer.duration;

      const now = ctx.currentTime;
      const g = this.gainNode.gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(Math.max(0.0001, g.value), now);
      g.linearRampToValueAtTime(0.0001, now + 0.14);

      this.pauseTimer = window.setTimeout(() => {
        this.pauseTimer = null;
        if (this.pausedByUser) {
          this.disposeSourceNodes();
        }
      }, 170);
    } else {
      this.disposeSourceNodes();
    }

    this.notifyListeners();
  }

  /**
   * Resumes menu music from the saved playback position.
   */
  resume(): void {
    this.pausedByUser = false;
    this.wantsPlaying = true;
    this.cancelTimers();

    SoundEngine.unlockFromUserGesture();
    const ctx = SoundEngine.getContext();
    if (!ctx) {
      this.waitForUnlock();
      this.notifyListeners();
      return;
    }

    if (this.source && this.gainNode) {
      const now = ctx.currentTime;
      this.gainNode.gain.cancelScheduledValues(now);
      this.gainNode.gain.setValueAtTime(
        Math.max(0.0001, this.gainNode.gain.value),
        now
      );
      this.gainNode.gain.linearRampToValueAtTime(TARGET_GAIN, now + 0.25);
      this.notifyListeners();
      return;
    }

    void this.loadAndStart(ctx, this.pausedOffsetSec, 0.28);
    this.notifyListeners();
  }

  /**
   * Toggles pause/resume state for the menu music control button.
   */
  togglePause(): boolean {
    if (this.pausedByUser) {
      this.resume();
    } else {
      this.pause();
    }
    return this.pausedByUser;
  }

  isPaused(): boolean {
    return this.pausedByUser;
  }

  isPlaying(): boolean {
    return this.source !== null && this.wantsPlaying && !this.pausedByUser;
  }

  subscribe(listener: MusicStateListener): () => void {
    this.listeners.add(listener);
    listener(this.pausedByUser, this.isPlaying());
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Smoothly fades out menu music when entering gameplay.
   */
  fadeOut(durationSec = 1.0): void {
    this.wantsPlaying = false;
    this.pausedByUser = false;
    this.pausedOffsetSec = 0;
    this.clearUnlockListener();
    this.cancelTimers();

    const ctx = SoundEngine.getContext();
    if (!ctx || !this.source || !this.gainNode) {
      this.disposeSourceNodes();
      this.notifyListeners();
      return;
    }

    const now = ctx.currentTime;
    const g = this.gainNode.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(Math.max(0.0001, g.value), now);
    g.linearRampToValueAtTime(0.0001, now + Math.max(0.05, durationSec));

    this.fadeTimer = window.setTimeout(() => {
      this.fadeTimer = null;
      if (!this.wantsPlaying) {
        this.disposeSourceNodes();
      }
    }, Math.ceil(durationSec * 1000) + 60);

    this.notifyListeners();
  }

  stopImmediate(): void {
    this.wantsPlaying = false;
    this.pausedByUser = false;
    this.pausedOffsetSec = 0;
    this.cancelTimers();
    this.disposeSourceNodes();
    this.notifyListeners();
  }

  private disposeSourceNodes(): void {
    if (this.source) {
      try {
        this.source.stop();
      } catch {
        // already stopped
      }
      try {
        this.source.disconnect();
      } catch {
        // ignore
      }
      this.source = null;
    }
    if (this.gainNode) {
      try {
        this.gainNode.disconnect();
      } catch {
        // ignore
      }
      this.gainNode = null;
    }
  }

  private waitForUnlock(): void {
    if (this.unsubscribeUnlock) {
      return;
    }
    this.unsubscribeUnlock = SoundEngine.onUnlock(() => {
      this.clearUnlockListener();
      if (this.wantsPlaying && !this.pausedByUser) {
        const ctx = SoundEngine.getContext();
        if (ctx) {
          void this.loadAndStart(ctx, this.pausedOffsetSec, 1.2);
        }
      }
    });
  }

  private clearUnlockListener(): void {
    this.unsubscribeUnlock?.();
    this.unsubscribeUnlock = null;
  }

  private cancelTimers(): void {
    if (this.fadeTimer !== null) {
      window.clearTimeout(this.fadeTimer);
      this.fadeTimer = null;
    }
    if (this.pauseTimer !== null) {
      window.clearTimeout(this.pauseTimer);
      this.pauseTimer = null;
    }
  }

  private notifyListeners(): void {
    const playing = this.isPlaying();
    for (const listener of this.listeners) {
      listener(this.pausedByUser, playing);
    }
  }

  private async loadAndStart(
    ctx: AudioContext,
    offsetSec: number,
    fadeInSec: number
  ): Promise<void> {
    if (!this.buffer) {
      if (!this.loadingPromise) {
        this.loadingPromise = this.fetchAndDecode(ctx);
      }
      await this.loadingPromise;
    }

    if (!this.wantsPlaying || this.pausedByUser || !this.buffer || this.source) {
      return;
    }

    const activeCtx = SoundEngine.getContext();
    const musicBus = SoundEngine.getBus("music");
    if (!activeCtx || !musicBus) {
      return;
    }

    const safeOffset =
      this.buffer.duration > 0 ? offsetSec % this.buffer.duration : 0;

    const gain = activeCtx.createGain();
    const now = activeCtx.currentTime;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(TARGET_GAIN, now + Math.max(0.08, fadeInSec));
    gain.connect(musicBus);

    const src = activeCtx.createBufferSource();
    src.buffer = this.buffer;
    src.loop = true;
    src.connect(gain);
    src.start(now, safeOffset);

    this.gainNode = gain;
    this.source = src;
    this.startedAtCtxTime = now;
    this.pausedOffsetSec = safeOffset;
    this.notifyListeners();
  }

  private async fetchAndDecode(ctx: AudioContext): Promise<AudioBuffer | null> {
    try {
      const response = await fetch(MENU_LOOP_URL);
      if (!response.ok) {
        return null;
      }
      const arrayBuf = await response.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrayBuf);
      this.buffer = decoded;
      return decoded;
    } catch {
      return null;
    } finally {
      this.loadingPromise = null;
    }
  }
}

export const MenuMusicManager = new MenuMusicManagerImpl();
