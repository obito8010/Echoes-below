import type { LobbyService } from "../lobby/LobbyService";
import { formatTeamCode, normalizeTeamCode } from "../lobby/TeamCode";
import type { TeamSession } from "../lobby/TeamSession";
import type { MatchmakingService } from "../matchmaking/MatchmakingService";
import type { PresenceSnapshot } from "../network/ServerConnection";
import { createMenuMusicButton, type MenuMusicButtonHandle } from "./MenuMusicButton";
import { mobileOrientationGuard } from "./MobileOrientationGuard";

type LobbySubView = "select" | "join_code" | "random_queue";

export type LobbyViewCallbacks = {
  onBackToMenu: () => void;
  onRetryConnection: () => void;
  onEnteredTeam: (session: TeamSession) => void;
};

/**
 * Manages the responsive Lobby UI across its three primary options:
 * 1. CREATE TEAM, 2. JOIN TEAM CODE, and 3. RANDOM MATCH.
 */
export class LobbyView {
  private readonly root: HTMLDivElement;
  private readonly connectionDot: HTMLSpanElement;
  private readonly connectionLabel: HTMLSpanElement;
  private readonly retryButton: HTMLButtonElement;
  private readonly playersOnlineValue: HTMLSpanElement;

  private readonly selectSection: HTMLElement;
  private readonly joinSection: HTMLElement;
  private readonly queueSection: HTMLElement;

  private readonly selectErrorBanner: HTMLDivElement;
  private readonly createOptionBtn: HTMLButtonElement;
  private readonly joinOptionBtn: HTMLButtonElement;
  private readonly randomOptionBtn: HTMLButtonElement;

  private readonly codeForm: HTMLFormElement;
  private readonly codeInput: HTMLInputElement;
  private readonly joinErrorBanner: HTMLDivElement;
  private readonly joinSubmitBtn: HTMLButtonElement;
  private readonly cancelJoinBtn: HTMLButtonElement;

  private readonly queueTimerText: HTMLParagraphElement;
  private readonly queueStatusNote: HTMLParagraphElement;
  private readonly cancelQueueBtn: HTMLButtonElement;

  private searchTimerHandle: number | null = null;
  private searchStartMs = 0;
  private isBusy = false;
  private readonly musicButton: MenuMusicButtonHandle;

  constructor(
    private readonly lobbyService: LobbyService,
    private readonly matchmakingService: MatchmakingService,
    private readonly callbacks: LobbyViewCallbacks
  ) {
    this.root = document.createElement("div");
    this.root.className = "echoes-overlay";
    this.root.innerHTML = `
      <header class="echoes-topbar">
        <button type="button" class="echoes-btn echoes-btn-secondary" style="width:auto;min-height:42px;padding:8px 16px;" data-role="back-btn">
          &larr; Back
        </button>

        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;" data-role="topbar-right">
          <div class="echoes-status-pill" aria-live="polite">
            <span class="echoes-status-dot is-connecting" data-role="conn-dot"></span>
            <span>Connection:</span>
            <span class="echoes-status-value" data-role="conn-label">Connecting...</span>
            <button type="button" class="echoes-retry-link" data-role="retry-btn" hidden>Retry</button>
          </div>
          <div class="echoes-status-pill" aria-live="polite">
            <span>Players Online:</span>
            <span class="echoes-status-value" data-role="online-count">--</span>
          </div>
        </div>
      </header>

      <main class="echoes-center-stage echoes-lobby-panel" aria-label="Multiplayer Lobby">
        <span class="echoes-corner tl" aria-hidden="true"></span>
        <span class="echoes-corner tr" aria-hidden="true"></span>
        <span class="echoes-corner bl" aria-hidden="true"></span>
        <span class="echoes-corner br" aria-hidden="true"></span>

        <h1 class="echoes-title" style="font-size:clamp(1.55rem,4vw,2.3rem);">MULTIPLAYER LOBBY</h1>
        <div class="echoes-divider" aria-hidden="true">
          <span class="echoes-divider-line"></span>
          <span class="echoes-divider-gem"></span>
          <span class="echoes-divider-line"></span>
        </div>

        <!-- View 1: Exactly three primary options -->
        <section data-view="select">
          <p class="echoes-subtitle">Two explorers. One shared descent.</p>
          <div class="echoes-error-banner" data-role="select-error" style="margin-bottom:12px;" role="alert" hidden></div>

          <div class="echoes-lobby-options">
            <button type="button" class="echoes-lobby-option" data-role="opt-create">
              <span class="echoes-lobby-option-row">
                <span class="echoes-lobby-option-icon" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l3 5 5 3-5 3-3 5-3-5-5-3 5-3 3-5z"/></svg>
                </span>
                <span class="echoes-lobby-option-body">
                  <span class="echoes-lobby-option-title">1. CREATE TEAM</span>
                  <span class="echoes-lobby-option-desc">
                    Create a private 2-player team room with a unique shareable code.
                  </span>
                </span>
                <span class="echoes-lobby-option-chevron" aria-hidden="true">&rsaquo;</span>
              </span>
            </button>

            <button type="button" class="echoes-lobby-option" data-role="opt-join">
              <span class="echoes-lobby-option-row">
                <span class="echoes-lobby-option-icon" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.5" cy="15.5" r="4.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/></svg>
                </span>
                <span class="echoes-lobby-option-body">
                  <span class="echoes-lobby-option-title">2. JOIN TEAM CODE</span>
                  <span class="echoes-lobby-option-desc">
                    Enter an existing team code to join an open slot.
                  </span>
                </span>
                <span class="echoes-lobby-option-chevron" aria-hidden="true">&rsaquo;</span>
              </span>
            </button>

            <button type="button" class="echoes-lobby-option" data-role="opt-random">
              <span class="echoes-lobby-option-row">
                <span class="echoes-lobby-option-icon" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>
                </span>
                <span class="echoes-lobby-option-body">
                  <span class="echoes-lobby-option-title">3. RANDOM MATCH</span>
                  <span class="echoes-lobby-option-desc">
                    Enter the matchmaking queue and pair with another player online.
                  </span>
                </span>
                <span class="echoes-lobby-option-chevron" aria-hidden="true">&rsaquo;</span>
              </span>
            </button>
          </div>
        </section>

        <!-- View 2: JOIN TEAM CODE screen -->
        <section data-view="join_code" hidden>
          <p class="echoes-subtitle">Enter the 8-character team code from your partner.</p>

          <form class="echoes-code-form" data-role="code-form" novalidate>
            <input
              type="text"
              class="echoes-code-input"
              data-role="code-input"
              placeholder="XXXX-XXXX"
              maxlength="9"
              autocomplete="off"
              autocapitalize="characters"
              spellcheck="false"
              aria-label="Team code"
            />

            <div class="echoes-error-banner" data-role="join-error" role="alert" hidden></div>

            <div class="echoes-inline-actions">
              <button type="button" class="echoes-btn echoes-btn-secondary" data-role="cancel-join-btn">
                Back
              </button>
              <button type="submit" class="echoes-btn echoes-btn-primary" style="min-height:48px;font-size:14px;" data-role="join-submit-btn">
                Join Team
              </button>
            </div>
          </form>
        </section>

        <!-- View 3: RANDOM MATCH searching screen -->
        <section data-view="random_queue" hidden>
          <p class="echoes-subtitle">Searching for another available explorer...</p>

          <div class="echoes-search-visual" aria-hidden="true">
            <span class="echoes-search-ring"></span>
            <span class="echoes-search-ring is-delayed"></span>
            <span class="echoes-search-core"></span>
          </div>

          <p class="echoes-search-timer" data-role="queue-timer">Elapsed: 00:00</p>
          <p class="echoes-placeholder-note" data-role="queue-status-note"></p>

          <div class="echoes-inline-actions">
            <button type="button" class="echoes-btn echoes-btn-secondary" data-role="cancel-queue-btn">
              Cancel Search
            </button>
          </div>
        </section>
      </main>

      <footer class="echoes-footer">
        2 Players Per Team &bull; No Account Required
      </footer>
    `;

    document.body.appendChild(this.root);

    this.musicButton = createMenuMusicButton();
    this.require<HTMLDivElement>('[data-role="topbar-right"]').appendChild(
      this.musicButton.element
    );

    this.connectionDot = this.require('[data-role="conn-dot"]');
    this.connectionLabel = this.require('[data-role="conn-label"]');
    this.retryButton = this.require('[data-role="retry-btn"]');
    this.playersOnlineValue = this.require('[data-role="online-count"]');

    this.selectSection = this.require('[data-view="select"]');
    this.joinSection = this.require('[data-view="join_code"]');
    this.queueSection = this.require('[data-view="random_queue"]');

    this.selectErrorBanner = this.require('[data-role="select-error"]');
    this.createOptionBtn = this.require('[data-role="opt-create"]');
    this.joinOptionBtn = this.require('[data-role="opt-join"]');
    this.randomOptionBtn = this.require('[data-role="opt-random"]');

    this.codeForm = this.require('[data-role="code-form"]');
    this.codeInput = this.require('[data-role="code-input"]');
    this.joinErrorBanner = this.require('[data-role="join-error"]');
    this.joinSubmitBtn = this.require('[data-role="join-submit-btn"]');
    this.cancelJoinBtn = this.require('[data-role="cancel-join-btn"]');

    this.queueTimerText = this.require('[data-role="queue-timer"]');
    this.queueStatusNote = this.require('[data-role="queue-status-note"]');
    this.cancelQueueBtn = this.require('[data-role="cancel-queue-btn"]');

    this.bindEvents();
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
    this.stopSearchTimer();
    this.root.remove();
  }

  private bindEvents(): void {
    this.require<HTMLButtonElement>('[data-role="back-btn"]').addEventListener(
      "click",
      () => {
        void this.matchmakingService.cancelRandomMatch();
        this.callbacks.onBackToMenu();
      }
    );

    this.retryButton.addEventListener("click", () => {
      this.callbacks.onRetryConnection();
    });

    this.createOptionBtn.addEventListener("click", () => {
      void mobileOrientationGuard.requestLandscapeFromGesture();
      void this.handleCreateTeam();
    });

    this.joinOptionBtn.addEventListener("click", () => {
      void mobileOrientationGuard.requestLandscapeFromGesture();
      if (this.isBusy) {
        return;
      }
      this.selectErrorBanner.hidden = true;
      this.joinErrorBanner.hidden = true;
      this.codeInput.value = "";
      this.showView("join_code");
      this.codeInput.focus();
    });

    this.randomOptionBtn.addEventListener("click", () => {
      void mobileOrientationGuard.requestLandscapeFromGesture();
      if (this.isBusy) {
        return;
      }
      this.selectErrorBanner.hidden = true;
      void this.handleStartRandomMatch();
    });

    this.codeInput.addEventListener("input", () => {
      const normalized = normalizeTeamCode(this.codeInput.value).slice(0, 8);
      this.codeInput.value = formatTeamCode(normalized);
      this.joinErrorBanner.hidden = true;
    });

    this.codeInput.addEventListener("focus", () => {
      window.setTimeout(() => {
        this.codeInput.scrollIntoView({ block: "center", behavior: "smooth" });
      }, 180);
    });

    this.codeForm.addEventListener("submit", (event) => {
      event.preventDefault();
      void mobileOrientationGuard.requestLandscapeFromGesture();
      void this.handleJoinSubmit();
    });

    this.cancelJoinBtn.addEventListener("click", () => {
      if (this.isBusy) {
        return;
      }
      this.joinErrorBanner.hidden = true;
      this.showView("select");
    });

    this.cancelQueueBtn.addEventListener("click", () => {
      void this.handleCancelRandomMatch();
    });
  }

  private setPrimaryOptionsDisabled(disabled: boolean): void {
    this.createOptionBtn.disabled = disabled;
    this.joinOptionBtn.disabled = disabled;
    this.randomOptionBtn.disabled = disabled;
  }

  private async handleCreateTeam(): Promise<void> {
    if (this.isBusy) {
      return;
    }
    this.isBusy = true;
    this.selectErrorBanner.hidden = true;
    this.setPrimaryOptionsDisabled(true);

    const result = await this.lobbyService.createPrivateTeam();
    this.isBusy = false;
    this.setPrimaryOptionsDisabled(false);

    if (!result.ok) {
      this.selectErrorBanner.textContent = result.message;
      this.selectErrorBanner.hidden = false;
      return;
    }

    this.callbacks.onEnteredTeam(result.session);
  }

  private async handleJoinSubmit(): Promise<void> {
    if (this.isBusy) {
      return;
    }
    this.isBusy = true;
    this.joinErrorBanner.hidden = true;
    this.joinSubmitBtn.disabled = true;
    this.cancelJoinBtn.disabled = true;

    const result = await this.lobbyService.joinByTeamCode(this.codeInput.value);
    this.isBusy = false;
    this.joinSubmitBtn.disabled = false;
    this.cancelJoinBtn.disabled = false;

    if (!result.ok) {
      this.joinErrorBanner.textContent = result.message;
      this.joinErrorBanner.hidden = false;
      return;
    }

    this.callbacks.onEnteredTeam(result.session);
  }

  private async handleStartRandomMatch(): Promise<void> {
    if (this.isBusy) {
      return;
    }
    this.isBusy = true;
    this.setPrimaryOptionsDisabled(true);
    this.cancelQueueBtn.disabled = false;
    this.showView("random_queue");
    this.startSearchTimer();

    await this.matchmakingService.startRandomMatch({
      onStatusChange: (status, detail) => {
        this.queueStatusNote.textContent = detail;
        if (status === "error") {
          this.stopSearchTimer();
        }
      },
      onMatched: (session) => {
        this.isBusy = false;
        this.setPrimaryOptionsDisabled(false);
        this.stopSearchTimer();
        this.callbacks.onEnteredTeam(session);
      },
    });
    this.isBusy = false;
    this.setPrimaryOptionsDisabled(false);
  }

  private async handleCancelRandomMatch(): Promise<void> {
    if (this.cancelQueueBtn.disabled) {
      return;
    }
    this.cancelQueueBtn.disabled = true;
    this.stopSearchTimer();
    await this.matchmakingService.cancelRandomMatch(() => {
      this.showView("select");
    });
    this.isBusy = false;
    this.setPrimaryOptionsDisabled(false);
    this.cancelQueueBtn.disabled = false;
  }

  private startSearchTimer(): void {
    this.stopSearchTimer();
    this.searchStartMs = Date.now();
    this.queueTimerText.textContent = "Elapsed: 00:00";

    this.searchTimerHandle = window.setInterval(() => {
      const elapsedSec = Math.floor((Date.now() - this.searchStartMs) / 1000);
      const mins = String(Math.floor(elapsedSec / 60)).padStart(2, "0");
      const secs = String(elapsedSec % 60).padStart(2, "0");
      this.queueTimerText.textContent = `Elapsed: ${mins}:${secs}`;
    }, 1000);
  }

  private stopSearchTimer(): void {
    if (this.searchTimerHandle !== null) {
      window.clearInterval(this.searchTimerHandle);
      this.searchTimerHandle = null;
    }
  }

  private showView(view: LobbySubView): void {
    this.selectSection.hidden = view !== "select";
    this.joinSection.hidden = view !== "join_code";
    this.queueSection.hidden = view !== "random_queue";

    if (view !== "random_queue") {
      this.stopSearchTimer();
    }
  }

  private require<T extends HTMLElement>(selector: string): T {
    const el = this.root.querySelector<T>(selector);
    if (!el) {
      throw new Error(`Missing LobbyView element: ${selector}`);
    }
    return el;
  }
}
