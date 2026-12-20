export type TouchControlsMode = "auto" | "always" | "off";

export type GameSettings = {
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  ambienceVolume: number;
  muted: boolean;
  ambientEffects: boolean;
  touchControls: TouchControlsMode;
  localTestDualControls: boolean;
  devUnlimitedHealth: boolean;
};

const STORAGE_KEY = "echoes_below_settings_v1";

const DEFAULT_SETTINGS: GameSettings = {
  masterVolume: 75,
  musicVolume: 22,
  sfxVolume: 85,
  ambienceVolume: 75,
  muted: false,
  ambientEffects: true,
  touchControls: "auto",
  localTestDualControls: true,
  devUnlimitedHealth: false,
};

type SettingsListener = (settings: GameSettings) => void;

/**
 * Stores player preferences locally in the browser without requiring any account.
 */
class SettingsStoreImpl {
  private settings: GameSettings = this.load();
  private listeners = new Set<SettingsListener>();

  get(): GameSettings {
    return { ...this.settings };
  }

  update(patch: Partial<GameSettings>): GameSettings {
    this.settings = {
      ...this.settings,
      ...patch,
    };
    this.save();
    this.notify();
    return this.get();
  }

  reset(): GameSettings {
    this.settings = { ...DEFAULT_SETTINGS };
    this.save();
    this.notify();
    return this.get();
  }

  subscribe(listener: SettingsListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private load(): GameSettings {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return { ...DEFAULT_SETTINGS };
      }
      const parsed = JSON.parse(raw) as Partial<GameSettings>;
      const clampPct = (val: unknown, fallback: number): number =>
        typeof val === "number" && Number.isFinite(val)
          ? Math.min(100, Math.max(0, Math.round(val)))
          : fallback;

      return {
        masterVolume: clampPct(parsed.masterVolume, DEFAULT_SETTINGS.masterVolume),
        musicVolume: clampPct(parsed.musicVolume, DEFAULT_SETTINGS.musicVolume),
        sfxVolume: clampPct(parsed.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
        ambienceVolume: clampPct(
          parsed.ambienceVolume,
          DEFAULT_SETTINGS.ambienceVolume
        ),
        muted:
          typeof parsed.muted === "boolean"
            ? parsed.muted
            : DEFAULT_SETTINGS.muted,
        ambientEffects:
          typeof parsed.ambientEffects === "boolean"
            ? parsed.ambientEffects
            : DEFAULT_SETTINGS.ambientEffects,
        touchControls:
          parsed.touchControls === "auto" ||
          parsed.touchControls === "always" ||
          parsed.touchControls === "off"
            ? parsed.touchControls
            : DEFAULT_SETTINGS.touchControls,
        localTestDualControls:
          typeof parsed.localTestDualControls === "boolean"
            ? parsed.localTestDualControls
            : DEFAULT_SETTINGS.localTestDualControls,
        devUnlimitedHealth:
          typeof parsed.devUnlimitedHealth === "boolean"
            ? parsed.devUnlimitedHealth
            : DEFAULT_SETTINGS.devUnlimitedHealth,
      };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  private save(): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // Ignore storage quota or private browsing errors
    }
  }

  private notify(): void {
    const snapshot = this.get();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }
}

export const SettingsStore = new SettingsStoreImpl();
