import { SettingsStore } from "../ui/SettingsStore";

const MOBILE_UA_REGEX =
  /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i;

/**
 * Determines whether the mobile touch UI and landscape HUD should be active.
 * Respects user preference in `SettingsStore` (`always` / `off` / `auto`)
 * while strictly keeping desktop mouse/keyboard browsers on the desktop UI.
 */
export function isMobileTouchUiEnabled(): boolean {
  if (typeof window === "undefined") {
    return false;
  }

  const mode = SettingsStore.get().touchControls;
  if (mode === "off") {
    return false;
  }
  if (mode === "always") {
    return true;
  }

  const hasTouch =
    (typeof navigator !== "undefined" && navigator.maxTouchPoints > 0) ||
    "ontouchstart" in window;
  const coarsePrimary =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(pointer: coarse)").matches;
  const anyCoarse =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(any-pointer: coarse)").matches;
  const finePrimary =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(pointer: fine)").matches;

  const shortSide = Math.min(window.innerWidth, window.innerHeight);
  const longSide = Math.max(window.innerWidth, window.innerHeight);
  const mobileUa =
    typeof navigator !== "undefined" && MOBILE_UA_REGEX.test(navigator.userAgent);

  if (coarsePrimary && hasTouch && longSide <= 1280) {
    return true;
  }

  if (mobileUa && (hasTouch || anyCoarse)) {
    return true;
  }

  // Fallback for touch-emulated / mobile viewports that expose ontouchstart
  if (hasTouch && !finePrimary && shortSide <= 580 && longSide <= 1100) {
    return true;
  }

  return false;
}

/**
 * Checks whether the current viewport is taller than it is wide.
 */
export function isPortraitViewport(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  return window.innerHeight > window.innerWidth;
}

/**
 * Diagnostic HUD badges (`Listener`, `Partner`, `Co-op`, `Anim`) are hidden
 * during normal mobile gameplay unless explicitly opted into via debug flag.
 */
export function isMobileDebugHudEnabled(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get("debugHud") === "1" || params.get("hudDebug") === "1") {
      return true;
    }
    return window.localStorage.getItem("echoes_debug_hud") === "1";
  } catch {
    return false;
  }
}

/**
 * Attempts fullscreen + Screen Orientation API landscape lock on user gesture.
 * Never throws when unsupported (e.g., iOS Safari or desktop browsers).
 */
export async function requestLandscapeOrientationFallback(): Promise<void> {
  if (typeof document === "undefined" || typeof window === "undefined") {
    return;
  }
  try {
    const root = document.documentElement;
    if (!document.fullscreenElement && typeof root.requestFullscreen === "function") {
      await root.requestFullscreen().catch(() => {});
    }
  } catch {
    // Ignore unsupported fullscreen errors
  }

  try {
    const orientation = window.screen?.orientation as
      | (ScreenOrientation & { lock?: (mode: string) => Promise<void> })
      | undefined;
    if (orientation && typeof orientation.lock === "function") {
      await orientation.lock("landscape").catch(() => {});
    }
  } catch {
    // Graceful fallback: portrait prompt remains active until physical rotation
  }
}
