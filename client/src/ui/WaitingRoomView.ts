import type {
  CharacterSlotId,
  TeamSlotState,
  TeamWaitingState,
} from "../lobby/TeamSession";
import { createMenuMusicButton, type MenuMusicButtonHandle } from "./MenuMusicButton";
import { mobileOrientationGuard } from "./MobileOrientationGuard";

/** Temporarily hide character-design picker until custom portraits are ready. */
const SHOW_CHARACTER_SELECTION = false;

export type WaitingRoomCallbacks = {
  onSelectCharacter: (characterId: CharacterSlotId) => void;
  onToggleReady: () => void;
  onStartExpedition: () => void;
  onLeaveTeam: () => void;
  onReconnect: () => void;
};

const CHARACTER_PLACEHOLDERS: Record<
  CharacterSlotId,
  { label: string; caption: string; svg: string }
> = {
  character_a: {
    label: "THE ASH-KIP",
    caption: "The Coal-Scout • Original Artwork",
    svg: `<img src="/assets/characters/ash_kip/portrait.png" alt="The Ash-Kip" width="44" height="44" style="display:block;object-fit:contain;" />`,
  },
  character_b: {
    label: "THE FROST-KIP",
    caption: "The Cinder-Scout • Original Artwork",
    svg: `<img src="/assets/characters/frost_kip/portrait.png" alt="The Frost-Kip" width="44" height="44" style="display:block;object-fit:contain;" />`,
  },
};

/**
 * Manages the responsive Two-Player Team Waiting Room UI.
 */
export class WaitingRoomView {
  private readonly root: HTMLDivElement;
  private readonly codePill: HTMLDivElement;
  private readonly codeValue: HTMLSpanElement;
  private readonly copyCodeBtn: HTMLButtonElement;
  private readonly modeBadge: HTMLSpanElement;

  private readonly waitingBanner: HTMLDivElement;
  private readonly noticeBanner: HTMLDivElement;
  private readonly slotsGrid: HTMLDivElement;
  private readonly charCardA: HTMLButtonElement;
  private readonly charCardB: HTMLButtonElement;

  private readonly leaveBtn: HTMLButtonElement;
  private readonly readyBtn: HTMLButtonElement;
  private readonly startBtn: HTMLButtonElement;
  private readonly reconnectBtn: HTMLButtonElement;
  private readonly hostHintText: HTMLParagraphElement;

  private copyResetTimer: number | null = null;
  private noticeTimer: number | null = null;
  private currentCode = "";
  private isLeaving = false;
  private prevSlotSignatures: string[] = [];
  private readonly musicButton: MenuMusicButtonHandle;

  constructor(
    private readonly mySessionId: string,
    private readonly callbacks: WaitingRoomCallbacks
  ) {
    this.root = document.createElement("div");
    this.root.className = "echoes-overlay";
    this.root.innerHTML = `
      <header class="echoes-topbar">
        <button type="button" class="echoes-btn echoes-btn-secondary" style="width:auto;min-height:42px;padding:8px 16px;" data-role="leave-btn">
          &larr; Leave Team
        </button>

        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;" data-role="topbar-right">
          <div class="echoes-status-pill" data-role="code-pill" hidden>
            <span>Team Code:</span>
            <span class="echoes-status-value" style="font-family:monospace;letter-spacing:0.12em;" data-role="code-val">----</span>
            <button type="button" class="echoes-retry-link" data-role="copy-btn">Copy</button>
          </div>
          <div class="echoes-status-pill">
            <span class="echoes-status-dot is-connected"></span>
            <span class="echoes-status-value" data-role="mode-badge">2-Player Team</span>
          </div>
        </div>
      </header>

      <main class="echoes-center-stage echoes-waiting-panel" aria-label="Team Waiting Room">
        <span class="echoes-corner tl" aria-hidden="true"></span>
        <span class="echoes-corner tr" aria-hidden="true"></span>
        <span class="echoes-corner bl" aria-hidden="true"></span>
        <span class="echoes-corner br" aria-hidden="true"></span>

        <h1 class="echoes-title" style="font-size:clamp(1.4rem,3.6vw,2.1rem);">TEAM WAITING ROOM</h1>
        <div class="echoes-divider" aria-hidden="true">
          <span class="echoes-divider-line"></span>
          <span class="echoes-divider-gem"></span>
          <span class="echoes-divider-line"></span>
        </div>

        <div class="echoes-waiting-banner" data-role="waiting-banner" aria-live="polite">
          Connecting to team room...
        </div>

        <div class="echoes-room-notice" data-role="notice-banner" role="alert" hidden></div>

        <section class="echoes-waiting-grid" data-role="slots-grid" aria-label="Player Slots"></section>

        <section class="echoes-character-picker" aria-label="Character Selection"${SHOW_CHARACTER_SELECTION ? "" : " hidden"}>
          <span class="echoes-section-label">Choose Playable Character (Temporary Portraits)</span>
          <div class="echoes-character-options">
            <button type="button" class="echoes-character-card" data-char="character_a">
              <div class="echoes-portrait-frame">${CHARACTER_PLACEHOLDERS.character_a.svg}</div>
              <div class="echoes-portrait-meta">
                <span class="echoes-portrait-title">${CHARACTER_PLACEHOLDERS.character_a.label}</span>
                <span class="echoes-portrait-sub">${CHARACTER_PLACEHOLDERS.character_a.caption}</span>
              </div>
            </button>

            <button type="button" class="echoes-character-card" data-char="character_b">
              <div class="echoes-portrait-frame">${CHARACTER_PLACEHOLDERS.character_b.svg}</div>
              <div class="echoes-portrait-meta">
                <span class="echoes-portrait-title">${CHARACTER_PLACEHOLDERS.character_b.label}</span>
                <span class="echoes-portrait-sub">${CHARACTER_PLACEHOLDERS.character_b.caption}</span>
              </div>
            </button>
          </div>
        </section>

        <div class="echoes-waiting-actions">
          <button type="button" class="echoes-btn echoes-btn-secondary" data-role="ready-btn">
            READY
          </button>
          <button type="button" class="echoes-btn echoes-btn-primary" data-role="start-btn" disabled hidden>
            START EXPEDITION
          </button>
          <button type="button" class="echoes-btn echoes-btn-primary" data-role="reconnect-btn" hidden>
            RECONNECT
          </button>
        </div>

        <p class="echoes-host-hint" data-role="host-hint"></p>
      </main>

      <footer class="echoes-footer">
        Maximum 2 Players Per Team &bull; Both Must Press READY
      </footer>
    `;

    document.body.appendChild(this.root);

    this.musicButton = createMenuMusicButton();
    this.require<HTMLDivElement>('[data-role="topbar-right"]').appendChild(
      this.musicButton.element
    );

    this.codePill = this.require('[data-role="code-pill"]');
    this.codeValue = this.require('[data-role="code-val"]');
    this.copyCodeBtn = this.require('[data-role="copy-btn"]');
    this.modeBadge = this.require('[data-role="mode-badge"]');
    this.waitingBanner = this.require('[data-role="waiting-banner"]');
    this.noticeBanner = this.require('[data-role="notice-banner"]');
    this.slotsGrid = this.require('[data-role="slots-grid"]');
    this.charCardA = this.require('[data-char="character_a"]');
    this.charCardB = this.require('[data-char="character_b"]');
    this.leaveBtn = this.require('[data-role="leave-btn"]');
    this.readyBtn = this.require('[data-role="ready-btn"]');
    this.startBtn = this.require('[data-role="start-btn"]');
    this.reconnectBtn = this.require('[data-role="reconnect-btn"]');
    this.hostHintText = this.require('[data-role="host-hint"]');

    this.leaveBtn.addEventListener("click", () => {
      if (this.isLeaving) {
        return;
      }
      callbacks.onLeaveTeam();
    });
    this.copyCodeBtn.addEventListener("click", () => {
      void this.copyCode();
    });
    this.charCardA.addEventListener("click", () => {
      if (this.isLeaving) {
        return;
      }
      this.callbacks.onSelectCharacter("character_a");
    });
    this.charCardB.addEventListener("click", () => {
      if (this.isLeaving) {
        return;
      }
      this.callbacks.onSelectCharacter("character_b");
    });
    this.readyBtn.addEventListener("click", () => {
      if (this.isLeaving) {
        return;
      }
      void mobileOrientationGuard.requestLandscapeFromGesture();
      callbacks.onToggleReady();
    });
    this.startBtn.addEventListener("click", () => {
      if (this.isLeaving) {
        return;
      }
      void mobileOrientationGuard.requestLandscapeFromGesture();
      this.startBtn.disabled = true;
      callbacks.onStartExpedition();
    });
    this.reconnectBtn.addEventListener("click", () => {
      if (this.isLeaving) {
        return;
      }
      callbacks.onReconnect();
    });
  }

  renderState(state: TeamWaitingState): void {
    if (this.isLeaving) {
      return;
    }
    this.reconnectBtn.hidden = true;
    this.reconnectBtn.disabled = false;
    this.readyBtn.disabled = false;

    this.currentCode = state.teamCode;
    if (state.mode === "private" && state.teamCode) {
      this.codePill.hidden = false;
      this.codeValue.textContent = state.teamCode;
      this.modeBadge.textContent = "Private Team";
    } else {
      this.codePill.hidden = true;
      this.modeBadge.textContent = "Random Match Team";
    }

    const connectedCount = state.players.filter((p) => p.connected).length;
    const bothReady =
      connectedCount === 2 && state.players.every((p) => p.ready);

    this.waitingBanner.textContent = state.waitingMessage;
    this.waitingBanner.className = "echoes-waiting-banner";
    if (connectedCount < 2) {
      this.waitingBanner.classList.add("is-waiting");
    } else if (bothReady) {
      this.waitingBanner.classList.add("is-ready");
    }

    const nextSignatures = state.players.map(
      (s) => `${s.sessionId}|${s.connected}|${s.reconnecting}|${s.characterId}|${s.ready}`
    );
    const changedIndices = new Set<number>();
    nextSignatures.forEach((sig, idx) => {
      if (
        this.prevSlotSignatures[idx] !== undefined &&
        this.prevSlotSignatures[idx] !== sig
      ) {
        changedIndices.add(idx);
      }
    });
    this.prevSlotSignatures = nextSignatures;

    this.slotsGrid.innerHTML = state.players
      .map((slot, idx) => this.renderSlotCard(slot, changedIndices.has(idx)))
      .join("");

    const me = state.players.find((p) => p.sessionId === this.mySessionId);
    this.charCardA.classList.toggle(
      "is-selected",
      me?.characterId === "character_a"
    );
    this.charCardB.classList.toggle(
      "is-selected",
      me?.characterId === "character_b"
    );

    if (me?.ready) {
      this.readyBtn.textContent = "CANCEL READY";
      this.readyBtn.classList.add("is-active");
    } else {
      this.readyBtn.textContent = "READY";
      this.readyBtn.classList.remove("is-active");
    }

    const amHost = Boolean(me?.isHost);
    this.startBtn.hidden = !amHost;
    this.startBtn.disabled = !(bothReady && state.phase === "waiting");

    if (connectedCount < 2) {
      this.hostHintText.textContent =
        "A second player must join and press READY before the expedition can begin.";
    } else if (!bothReady) {
      this.hostHintText.textContent = amHost
        ? "Waiting for both players to press READY."
        : "Press READY when you are prepared to begin.";
    } else {
      this.hostHintText.textContent = amHost
        ? "Both players are READY. Press START EXPEDITION to begin."
        : "Both players are READY. Waiting for the host to start...";
    }
  }

  showNotice(message: string): void {
    this.noticeBanner.textContent = message;
    this.noticeBanner.hidden = false;

    if (this.noticeTimer !== null) {
      window.clearTimeout(this.noticeTimer);
    }
    this.noticeTimer = window.setTimeout(() => {
      this.noticeBanner.hidden = true;
      this.noticeTimer = null;
    }, 3500);
  }

  showDisconnected(): void {
    this.waitingBanner.className = "echoes-waiting-banner is-waiting";
    this.waitingBanner.textContent =
      "Connection to the team room dropped. Click RECONNECT (within 20s) or Leave Team.";
    this.readyBtn.disabled = true;
    this.startBtn.disabled = true;
    this.reconnectBtn.hidden = false;
  }

  setReconnecting(inProgress: boolean): void {
    if (this.isLeaving) {
      return;
    }
    this.reconnectBtn.disabled = inProgress;
    this.reconnectBtn.textContent = inProgress ? "RECONNECTING..." : "RECONNECT";
  }

  setLeaving(leaving: boolean): void {
    this.isLeaving = leaving;
    this.leaveBtn.disabled = leaving;
    this.leaveBtn.textContent = leaving ? "Leaving..." : "\u2190 Leave Team";
    this.charCardA.disabled = leaving;
    this.charCardB.disabled = leaving;
    this.readyBtn.disabled = leaving;
    this.startBtn.disabled = leaving;
    this.reconnectBtn.disabled = leaving;
  }

  destroy(): void {
    this.musicButton.destroy();
    if (this.copyResetTimer !== null) {
      window.clearTimeout(this.copyResetTimer);
    }
    if (this.noticeTimer !== null) {
      window.clearTimeout(this.noticeTimer);
    }
    this.root.remove();
  }

  private renderSlotCard(slot: TeamSlotState, justUpdated = false): string {
    const isMe = slot.connected && slot.sessionId === this.mySessionId;
    const portrait = CHARACTER_PLACEHOLDERS[slot.characterId];
    const cardClasses = [
      "echoes-player-card",
      isMe ? "is-self" : "",
      slot.connected && slot.ready ? "is-ready" : "",
      justUpdated ? "is-just-updated" : "",
    ]
      .filter(Boolean)
      .join(" ");

    const guestTag = slot.guestLabel ? ` • ${slot.guestLabel}` : "";
    const title = isMe
      ? `Player ${slot.slot} (You)${guestTag}`
      : `Player ${slot.slot}${guestTag}`;

    const hostBadge = slot.isHost
      ? `<span class="echoes-badge is-host">Host</span>`
      : "";

    const connectionBadge = slot.connected
      ? `<span class="echoes-badge is-connected">Connected</span>`
      : slot.reconnecting
      ? `<span class="echoes-badge is-disconnected">Reconnecting</span>`
      : `<span class="echoes-badge is-disconnected">Waiting</span>`;

    const readyBadge = slot.connected
      ? slot.ready
        ? `<span class="echoes-badge is-ready">READY</span>`
        : `<span class="echoes-badge">Not Ready</span>`
      : slot.reconnecting
      ? `<span class="echoes-badge">Dropped</span>`
      : `<span class="echoes-badge">Empty</span>`;

    const portraitSection =
      slot.connected || slot.reconnecting
        ? `
        <div class="echoes-player-portrait-row">
          <div class="echoes-portrait-frame">${portrait.svg}</div>
          <div class="echoes-portrait-meta">
            <span class="echoes-portrait-title">${portrait.label}</span>
            <span class="echoes-portrait-sub">${
              slot.reconnecting
                ? "Holding slot for reconnection..."
                : slot.ready
                ? "Prepared for descent"
                : "Selecting character..."
            }</span>
          </div>
        </div>
      `
      : `
        <div class="echoes-player-portrait-row">
          <div class="echoes-portrait-frame" style="opacity:0.45;">
            <span style="color:#6d8f97;font-size:18px;">?</span>
          </div>
          <div class="echoes-portrait-meta">
            <span class="echoes-portrait-title" style="color:#85a5ad;">Open Team Slot</span>
            <span class="echoes-portrait-sub">Waiting for another player...</span>
          </div>
        </div>
      `;

    return `
      <article class="${cardClasses}">
        <div class="echoes-player-card-head">
          <span class="echoes-player-name">${title}</span>
          <div class="echoes-badge-row">
            ${hostBadge}
            ${connectionBadge}
            ${readyBadge}
          </div>
        </div>
        ${portraitSection}
      </article>
    `;
  }

  private async copyCode(): Promise<void> {
    if (!this.currentCode) {
      return;
    }
    try {
      await navigator.clipboard.writeText(this.currentCode);
      this.copyCodeBtn.textContent = "Copied!";
    } catch {
      this.copyCodeBtn.textContent = "Copy";
    }

    if (this.copyResetTimer !== null) {
      window.clearTimeout(this.copyResetTimer);
    }
    this.copyResetTimer = window.setTimeout(() => {
      this.copyCodeBtn.textContent = "Copy";
      this.copyResetTimer = null;
    }, 2000);
  }

  private require<T extends HTMLElement>(selector: string): T {
    const el = this.root.querySelector<T>(selector);
    if (!el) {
      throw new Error(`Missing WaitingRoomView element: ${selector}`);
    }
    return el;
  }
}
