import {
  isMobileTouchUiEnabled,
  isPortraitViewport,
  requestLandscapeOrientationFallback,
  tryPreferLandscapeOrientation,
} from "../controls/DeviceDetection";
import { SettingsStore } from "./SettingsStore";

type PortraitBlockedListener = (blocked: boolean) => void;

/**
 * Global portrait-orientation guard shared across every game scene (Home,
 * Lobby, Waiting Room, Gameplay, Map, and Pause). Attempts supported landscape
 * locking on mobile/tablet user gestures and presents the existing Rotate to
 * Landscape overlay whenever a touch device remains in portrait orientation.
 */
class MobileOrientationGuard {
  private overlayEl: HTMLDivElement | null = null;
  private initialized = false;
  private blocked = false;
  private readonly listeners = new Set<PortraitBlockedListener>();
  private unsubscribeSettings: (() => void) | null = null;

  private readonly handleViewportChange = (): void => {
    this.sync();
  };

  init(): void {
    if (typeof document === "undefined" || typeof window === "undefined") {
      return;
    }

    if (!this.initialized) {
      this.initialized = true;
      window.addEventListener("resize", this.handleViewportChange);
      window.addEventListener("orientationchange", this.handleViewportChange);
      window.visualViewport?.addEventListener("resize", this.handleViewportChange);
      window.screen?.orientation?.addEventListener?.(
        "change",
        this.handleViewportChange
      );
      document.addEventListener("fullscreenchange", this.handleViewportChange);
      this.unsubscribeSettings = SettingsStore.subscribe(() => {
        this.sync();
      });
    }

    this.ensureOverlayMounted();
    this.sync();
  }

  isBlockingPortrait(): boolean {
    return isMobileTouchUiEnabled() && isPortraitViewport();
  }

  sync(): boolean {
    this.ensureOverlayMounted();
    const nextBlocked = this.isBlockingPortrait();
    if (this.overlayEl) {
      this.overlayEl.hidden = !nextBlocked;
    }

    if (typeof document !== "undefined") {
      document.documentElement.dataset.mobileTouch = isMobileTouchUiEnabled()
        ? "1"
        : "0";
      document.documentElement.dataset.orientation = isPortraitViewport()
        ? "portrait"
        : "landscape";
    }

    if (nextBlocked !== this.blocked) {
      this.blocked = nextBlocked;
      for (const listener of this.listeners) {
        listener(nextBlocked);
      }
    }
    return nextBlocked;
  }

  subscribe(listener: PortraitBlockedListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  async requestLandscapeFromGesture(): Promise<void> {
    await tryPreferLandscapeOrientation();
    this.sync();
  }

  private ensureOverlayMounted(): void {
    if (typeof document === "undefined" || this.overlayEl?.isConnected) {
      return;
    }

    const overlay = document.createElement("div");
    overlay.className = "echoes-rotate-overlay";
    overlay.setAttribute("data-hud", "rotate-overlay");
    overlay.hidden = true;
    overlay.innerHTML = `
      <div class="echoes-rotate-card">
        <svg class="echoes-rotate-icon" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
          <rect x="20" y="8" width="24" height="44" rx="4"/>
          <line x1="28" y1="46" x2="36" y2="46"/>
          <path d="M11 26c-2-8 3-15 10-18" stroke-width="2"/>
          <polyline points="8 22 11 26 15 23" stroke-width="2"/>
        </svg>
        <h2 class="echoes-modal-title" style="margin:0;">Rotate to Landscape</h2>
        <p class="echoes-modal-subtitle" style="margin:0;">
          Turn your phone sideways to explore ECHOES BELOW comfortably.
        </p>
        <button type="button" class="echoes-btn echoes-btn-primary" data-hud="rotate-lock-btn">
          Try Landscape View
        </button>
      </div>
    `;

    overlay
      .querySelector('[data-hud="rotate-lock-btn"]')
      ?.addEventListener("click", () => {
        void requestLandscapeOrientationFallback().then(() => {
          this.sync();
        });
      });

    document.body.appendChild(overlay);
    this.overlayEl = overlay;
  }

  destroy(): void {
    if (typeof window !== "undefined") {
      window.removeEventListener("resize", this.handleViewportChange);
      window.removeEventListener("orientationchange", this.handleViewportChange);
      window.visualViewport?.removeEventListener("resize", this.handleViewportChange);
      window.screen?.orientation?.removeEventListener?.(
        "change",
        this.handleViewportChange
      );
    }
    if (typeof document !== "undefined") {
      document.removeEventListener("fullscreenchange", this.handleViewportChange);
    }
    this.unsubscribeSettings?.();
    this.unsubscribeSettings = null;
    this.overlayEl?.remove();
    this.overlayEl = null;
    this.initialized = false;
  }
}

export const mobileOrientationGuard = new MobileOrientationGuard();
