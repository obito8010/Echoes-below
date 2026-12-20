import type { PresenceSnapshot } from "../network/ServerConnection";
import { createMenuMusicButton, type MenuMusicButtonHandle } from "./MenuMusicButton";
import { SettingsStore, type TouchControlsMode } from "./SettingsStore";

export type MainMenuCallbacks = {
  onPlay: () => void;
  onLocalTest: () => void;
  onRetryConnection: () => void;
};

/**
 * Builds and manages the responsive HTML/CSS stone-inspired UI
 * layered over the Phaser MainMenuScene canvas.
 */
export class MainMenuView {
  private readonly root: HTMLDivElement;
  private readonly connectionDot: HTMLSpanElement;
  private readonly connectionLabel: HTMLSpanElement;
  private readonly retryButton: HTMLButtonElement;
  private readonly playersOnlineValue: HTMLSpanElement;

  private readonly settingsBackdrop: HTMLDivElement;
  private readonly creditsBackdrop: HTMLDivElement;

  private readonly volumeInput: HTMLInputElement;
  private readonly volumeValue: HTMLSpanElement;
  private readonly musicInput: HTMLInputElement;
  private readonly musicValue: HTMLSpanElement;
  private readonly sfxInput: HTMLInputElement;
  private readonly sfxValue: HTMLSpanElement;
  private readonly ambienceInput: HTMLInputElement;
  private readonly ambienceValue: HTMLSpanElement;
  private readonly muteButton: HTMLButtonElement;
  private readonly particlesButton: HTMLButtonElement;
  private readonly dualControlsButton: HTMLButtonElement;
  private readonly devInvulnButton: HTMLButtonElement;
  private readonly touchModeButtons: Map<TouchControlsMode, HTMLButtonElement>;

  private readonly unsubscribeSettings: () => void;
  private readonly onKeyDownHandler: (event: KeyboardEvent) => void;
  private readonly musicButton: MenuMusicButtonHandle;

  constructor(callbacks: MainMenuCallbacks) {
    this.root = document.createElement("div");
    this.root.className = "echoes-overlay";
    this.root.innerHTML = `
      <header class="echoes-topbar">
        <div class="echoes-status-pill" aria-live="polite">
          <span class="echoes-status-dot is-connecting" data-role="conn-dot"></span>
          <span>Connection:</span>
          <span class="echoes-status-value" data-role="conn-label">Connecting...</span>
          <button type="button" class="echoes-retry-link" data-role="retry-btn" hidden>Retry</button>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;" data-role="topbar-right">
          <div class="echoes-status-pill" aria-live="polite">
            <span>Players Online:</span>
            <span class="echoes-status-value" data-role="online-count">--</span>
          </div>
        </div>
      </header>

      <main class="echoes-center-stage" aria-label="Main Menu">
        <span class="echoes-corner tl" aria-hidden="true"></span>
        <span class="echoes-corner tr" aria-hidden="true"></span>
        <span class="echoes-corner bl" aria-hidden="true"></span>
        <span class="echoes-corner br" aria-hidden="true"></span>

        <h1 class="echoes-title">ECHOES BELOW</h1>
        <div class="echoes-divider" aria-hidden="true">
          <span class="echoes-divider-line"></span>
          <span class="echoes-divider-gem"></span>
          <span class="echoes-divider-line"></span>
        </div>
        <p class="echoes-subtitle">A cooperative journey into the unknown.</p>

        <nav class="echoes-menu-actions" aria-label="Primary Navigation">
          <button type="button" class="echoes-btn echoes-btn-primary" data-role="play-btn">
            PLAY
          </button>
          <button type="button" class="echoes-btn echoes-btn-secondary" style="max-width:280px;" data-role="local-test-btn">
            Local 2P Test (Same Keyboard)
          </button>
          <div class="echoes-secondary-row">
            <button type="button" class="echoes-btn echoes-btn-secondary" data-role="settings-btn">
              Settings
            </button>
            <button type="button" class="echoes-btn echoes-btn-secondary" data-role="credits-btn">
              Credits
            </button>
          </div>
        </nav>
      </main>

      <footer class="echoes-footer">
        2-Player Cooperative Adventure &bull; Desktop &amp; Mobile Ready
      </footer>

      <div class="echoes-modal-backdrop" data-role="settings-modal" hidden>
        <section class="echoes-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title">
          <span class="echoes-corner tl" aria-hidden="true"></span>
          <span class="echoes-corner tr" aria-hidden="true"></span>
          <span class="echoes-corner bl" aria-hidden="true"></span>
          <span class="echoes-corner br" aria-hidden="true"></span>

          <h2 id="settings-title" class="echoes-modal-title">Settings</h2>
          <p class="echoes-modal-subtitle">Saved automatically on this device.</p>

          <div class="echoes-setting-row">
            <div class="echoes-setting-header">
              <label for="echoes-volume-slider">Master Volume</label>
              <span class="echoes-status-value" data-role="volume-value">75%</span>
            </div>
            <input
              id="echoes-volume-slider"
              class="echoes-range"
              type="range"
              min="0"
              max="100"
              value="75"
              data-role="volume-slider"
            />
          </div>

          <div class="echoes-setting-row">
            <div class="echoes-setting-header">
              <label for="echoes-music-slider">Music Volume</label>
              <span class="echoes-status-value" data-role="music-value">70%</span>
            </div>
            <input
              id="echoes-music-slider"
              class="echoes-range"
              type="range"
              min="0"
              max="100"
              value="70"
              data-role="music-slider"
            />
          </div>

          <div class="echoes-setting-row">
            <div class="echoes-setting-header">
              <label for="echoes-sfx-slider">Sound Effects Volume</label>
              <span class="echoes-status-value" data-role="sfx-value">85%</span>
            </div>
            <input
              id="echoes-sfx-slider"
              class="echoes-range"
              type="range"
              min="0"
              max="100"
              value="85"
              data-role="sfx-slider"
            />
          </div>

          <div class="echoes-setting-row">
            <div class="echoes-setting-header">
              <label for="echoes-ambience-slider">Ambience Volume</label>
              <span class="echoes-status-value" data-role="ambience-value">75%</span>
            </div>
            <input
              id="echoes-ambience-slider"
              class="echoes-range"
              type="range"
              min="0"
              max="100"
              value="75"
              data-role="ambience-slider"
            />
          </div>

          <div class="echoes-setting-row">
            <div class="echoes-setting-header">
              <span>Mute Audio</span>
              <button type="button" class="echoes-toggle-btn" data-role="mute-toggle">Off</button>
            </div>
          </div>

          <div class="echoes-setting-row">
            <div class="echoes-setting-header">
              <span>Ambient Fog &amp; Spores</span>
              <button type="button" class="echoes-toggle-btn" data-role="particles-toggle">On</button>
            </div>
          </div>

          <div class="echoes-setting-row">
            <div class="echoes-setting-header">
              <span>Local 2P Dual Keyboard</span>
              <button type="button" class="echoes-toggle-btn" data-role="dual-controls-toggle">On</button>
            </div>
          </div>

          <div class="echoes-setting-row">
            <div class="echoes-setting-header">
              <span>Dev Testing: Invulnerability (Default Off)</span>
              <button type="button" class="echoes-toggle-btn" data-role="dev-invuln-toggle">Off</button>
            </div>
          </div>

          <div class="echoes-setting-row">
            <div class="echoes-setting-header">
              <span>Touch Controls</span>
            </div>
            <div class="echoes-segment-group">
              <button type="button" class="echoes-toggle-btn" data-touch-mode="auto">Auto</button>
              <button type="button" class="echoes-toggle-btn" data-touch-mode="always">Always</button>
              <button type="button" class="echoes-toggle-btn" data-touch-mode="off">Off</button>
            </div>
          </div>

          <div class="echoes-modal-actions">
            <button type="button" class="echoes-btn echoes-btn-secondary" data-role="settings-reset">
              Reset
            </button>
            <button type="button" class="echoes-btn echoes-btn-secondary" data-role="settings-close">
              Close
            </button>
          </div>
        </section>
      </div>

      <div class="echoes-modal-backdrop" data-role="credits-modal" hidden>
        <section class="echoes-modal" role="dialog" aria-modal="true" aria-labelledby="credits-title">
          <span class="echoes-corner tl" aria-hidden="true"></span>
          <span class="echoes-corner tr" aria-hidden="true"></span>
          <span class="echoes-corner bl" aria-hidden="true"></span>
          <span class="echoes-corner br" aria-hidden="true"></span>

          <h2 id="credits-title" class="echoes-modal-title">Credits</h2>
          <p class="echoes-modal-subtitle">ECHOES BELOW — Original Cooperative Adventure</p>

          <div class="echoes-credits-list">
            <div>
              <span class="echoes-credits-label">Vision &amp; Original Characters</span>
              Created for ECHOES BELOW
            </div>
            <div>
              <span class="echoes-credits-label">Engine &amp; Stack</span>
              Phaser 3.90 &bull; TypeScript &bull; Vite &bull; Node.js &bull; Colyseus
            </div>
            <div>
              <span class="echoes-credits-label">Build Stage</span>
              Main Menu &amp; Atmosphere Prototype
            </div>
          </div>

          <div class="echoes-modal-actions">
            <button type="button" class="echoes-btn echoes-btn-secondary" data-role="credits-close">
              Close
            </button>
          </div>
        </section>
      </div>
    `;

    document.body.appendChild(this.root);

    this.musicButton = createMenuMusicButton();
    this.requireElement<HTMLDivElement>('[data-role="topbar-right"]').appendChild(
      this.musicButton.element
    );

    this.connectionDot = this.requireElement('[data-role="conn-dot"]');
    this.connectionLabel = this.requireElement('[data-role="conn-label"]');
    this.retryButton = this.requireElement('[data-role="retry-btn"]');
    this.playersOnlineValue = this.requireElement('[data-role="online-count"]');

    this.settingsBackdrop = this.requireElement('[data-role="settings-modal"]');
    this.creditsBackdrop = this.requireElement('[data-role="credits-modal"]');

    this.volumeInput = this.requireElement('[data-role="volume-slider"]');
    this.volumeValue = this.requireElement('[data-role="volume-value"]');
    this.musicInput = this.requireElement('[data-role="music-slider"]');
    this.musicValue = this.requireElement('[data-role="music-value"]');
    this.sfxInput = this.requireElement('[data-role="sfx-slider"]');
    this.sfxValue = this.requireElement('[data-role="sfx-value"]');
    this.ambienceInput = this.requireElement('[data-role="ambience-slider"]');
    this.ambienceValue = this.requireElement('[data-role="ambience-value"]');
    this.muteButton = this.requireElement('[data-role="mute-toggle"]');
    this.particlesButton = this.requireElement('[data-role="particles-toggle"]');
    this.dualControlsButton = this.requireElement('[data-role="dual-controls-toggle"]');
    this.devInvulnButton = this.requireElement('[data-role="dev-invuln-toggle"]');

    this.touchModeButtons = new Map<TouchControlsMode, HTMLButtonElement>([
      ["auto", this.requireElement('[data-touch-mode="auto"]')],
      ["always", this.requireElement('[data-touch-mode="always"]')],
      ["off", this.requireElement('[data-touch-mode="off"]')],
    ]);

    const playBtn = this.requireElement<HTMLButtonElement>('[data-role="play-btn"]');
    const localTestBtn = this.requireElement<HTMLButtonElement>('[data-role="local-test-btn"]');
    const settingsBtn = this.requireElement<HTMLButtonElement>('[data-role="settings-btn"]');
    const creditsBtn = this.requireElement<HTMLButtonElement>('[data-role="credits-btn"]');
    const settingsCloseBtn = this.requireElement<HTMLButtonElement>('[data-role="settings-close"]');
    const settingsResetBtn = this.requireElement<HTMLButtonElement>('[data-role="settings-reset"]');
    const creditsCloseBtn = this.requireElement<HTMLButtonElement>('[data-role="credits-close"]');

    playBtn.addEventListener("click", callbacks.onPlay);
    localTestBtn.addEventListener("click", callbacks.onLocalTest);
    this.retryButton.addEventListener("click", callbacks.onRetryConnection);

    settingsBtn.addEventListener("click", () => this.openModal("settings"));
    creditsBtn.addEventListener("click", () => this.openModal("credits"));
    settingsCloseBtn.addEventListener("click", () => this.closeModals());
    creditsCloseBtn.addEventListener("click", () => this.closeModals());
    settingsResetBtn.addEventListener("click", () => SettingsStore.reset());

    this.settingsBackdrop.addEventListener("click", (event) => {
      if (event.target === this.settingsBackdrop) {
        this.closeModals();
      }
    });
    this.creditsBackdrop.addEventListener("click", (event) => {
      if (event.target === this.creditsBackdrop) {
        this.closeModals();
      }
    });

    this.volumeInput.addEventListener("input", () => {
      SettingsStore.update({ masterVolume: Number(this.volumeInput.value) });
    });
    this.musicInput.addEventListener("input", () => {
      SettingsStore.update({ musicVolume: Number(this.musicInput.value) });
    });
    this.sfxInput.addEventListener("input", () => {
      SettingsStore.update({ sfxVolume: Number(this.sfxInput.value) });
    });
    this.ambienceInput.addEventListener("input", () => {
      SettingsStore.update({ ambienceVolume: Number(this.ambienceInput.value) });
    });

    this.muteButton.addEventListener("click", () => {
      const current = SettingsStore.get();
      SettingsStore.update({ muted: !current.muted });
    });

    this.particlesButton.addEventListener("click", () => {
      const current = SettingsStore.get();
      SettingsStore.update({ ambientEffects: !current.ambientEffects });
    });

    this.dualControlsButton.addEventListener("click", () => {
      const current = SettingsStore.get();
      SettingsStore.update({
        localTestDualControls: !current.localTestDualControls,
      });
    });

    this.devInvulnButton.addEventListener("click", () => {
      const current = SettingsStore.get();
      SettingsStore.update({
        devUnlimitedHealth: !current.devUnlimitedHealth,
      });
    });

    for (const [mode, button] of this.touchModeButtons.entries()) {
      button.addEventListener("click", () => {
        SettingsStore.update({ touchControls: mode });
      });
    }

    this.onKeyDownHandler = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        this.closeModals();
      }
    };
    window.addEventListener("keydown", this.onKeyDownHandler);

    this.syncSettingsUI();
    this.unsubscribeSettings = SettingsStore.subscribe(() => {
      this.syncSettingsUI();
    });
  }

  updatePresence(snapshot: PresenceSnapshot): void {
    this.connectionDot.className = `echoes-status-dot is-${snapshot.state}`;
    this.connectionLabel.textContent = snapshot.label;
    this.retryButton.hidden = snapshot.state !== "offline";
    this.playersOnlineValue.textContent =
      snapshot.onlinePlayers !== null ? String(snapshot.onlinePlayers) : "--";
  }

  destroy(): void {
    this.musicButton.destroy();
    this.unsubscribeSettings();
    window.removeEventListener("keydown", this.onKeyDownHandler);
    this.root.remove();
  }

  private openModal(which: "settings" | "credits"): void {
    this.settingsBackdrop.hidden = which !== "settings";
    this.creditsBackdrop.hidden = which !== "credits";
  }

  private closeModals(): void {
    this.settingsBackdrop.hidden = true;
    this.creditsBackdrop.hidden = true;
  }

  private syncSettingsUI(): void {
    const settings = SettingsStore.get();
    this.volumeInput.value = String(settings.masterVolume);
    this.volumeValue.textContent = `${settings.masterVolume}%`;
    this.musicInput.value = String(settings.musicVolume);
    this.musicValue.textContent = `${settings.musicVolume}%`;
    this.sfxInput.value = String(settings.sfxVolume);
    this.sfxValue.textContent = `${settings.sfxVolume}%`;
    this.ambienceInput.value = String(settings.ambienceVolume);
    this.ambienceValue.textContent = `${settings.ambienceVolume}%`;

    this.muteButton.textContent = settings.muted ? "On" : "Off";
    this.muteButton.classList.toggle("is-active", settings.muted);

    this.particlesButton.textContent = settings.ambientEffects ? "On" : "Off";
    this.particlesButton.classList.toggle("is-active", settings.ambientEffects);

    this.dualControlsButton.textContent = settings.localTestDualControls ? "On" : "Off";
    this.dualControlsButton.classList.toggle("is-active", settings.localTestDualControls);

    this.devInvulnButton.textContent = settings.devUnlimitedHealth ? "On" : "Off";
    this.devInvulnButton.classList.toggle("is-active", settings.devUnlimitedHealth);

    for (const [mode, button] of this.touchModeButtons.entries()) {
      button.classList.toggle("is-active", settings.touchControls === mode);
    }
  }

  private requireElement<T extends HTMLElement>(selector: string): T {
    const element = this.root.querySelector<T>(selector);
    if (!element) {
      throw new Error(`Missing MainMenuView element: ${selector}`);
    }
    return element;
  }
}
