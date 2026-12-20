import { MenuMusicManager } from "../audio/MenuMusicManager";

const PLAYING_ICON_SVG = `
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
    <line x1="16" y1="8" x2="16" y2="16"></line>
    <line x1="20" y1="8" x2="20" y2="16"></line>
  </svg>
`;

const PAUSED_ICON_SVG = `
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
    <polygon points="16 8 22 12 16 16 16 8" fill="currentColor"></polygon>
  </svg>
`;

export type MenuMusicButtonHandle = {
  element: HTMLButtonElement;
  destroy: () => void;
};

/**
 * Creates a compact, unobtrusive speaker/pause-resume button styled like
 * the existing status pills and synchronized with MenuMusicManager across all menu scenes.
 */
export function createMenuMusicButton(): MenuMusicButtonHandle {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "echoes-status-pill echoes-music-btn";
  btn.setAttribute("data-role", "menu-music-toggle");

  const sync = (isPaused: boolean) => {
    const label = isPaused ? "Resume music" : "Pause music";
    btn.setAttribute("aria-label", label);
    btn.setAttribute("title", label);
    btn.setAttribute("aria-pressed", String(isPaused));
    btn.classList.toggle("is-paused", isPaused);
    btn.innerHTML = isPaused ? PAUSED_ICON_SVG : PLAYING_ICON_SVG;
  };

  const onClick = (event: MouseEvent) => {
    event.stopPropagation();
    MenuMusicManager.togglePause();
  };

  btn.addEventListener("click", onClick);
  const unsubscribe = MenuMusicManager.subscribe((isPaused) => {
    sync(isPaused);
  });

  return {
    element: btn,
    destroy: () => {
      btn.removeEventListener("click", onClick);
      unsubscribe();
    },
  };
}
