import type { SyncedBossSnapshot } from "../network/GameplaySync";

/**
 * Shared boss health bar for THE CORRUPTED KIP — THE VOID STALKER,
 * styled to match ECHOES BELOW's dark charcoal and aged-gold/crimson HUD.
 */
export class BossHealthBar {
  private readonly root: HTMLDivElement;
  private readonly nameEl: HTMLSpanElement;
  private readonly subEl: HTMLSpanElement;
  private readonly fill: HTMLDivElement;
  private readonly phaseBadge: HTMLSpanElement;
  private visible = false;
  private lastPct = -1;
  private lastPhase = 0;
  private lastBossId = "";

  constructor(parent: HTMLElement) {
    this.root = document.createElement("div");
    this.root.setAttribute("data-hud", "boss-health-bar");
    this.root.style.cssText = [
      "position:fixed",
      "left:50%",
      "top:62px",
      "transform:translateX(-50%)",
      "width:min(540px, 80vw)",
      "padding:8px 14px 10px",
      "background:rgba(10, 14, 18, 0.90)",
      "border:1px solid rgba(202, 165, 96, 0.68)",
      "box-shadow:0 6px 24px rgba(0, 0, 0, 0.65), inset 0 0 14px rgba(185, 28, 28, 0.18)",
      "border-radius:4px",
      "pointer-events:none",
      "z-index:25",
      "display:none",
      "font-family:inherit",
      "color:#f5ebd6",
    ].join(";");

    const header = document.createElement("div");
    header.style.cssText = "display:flex;align-items:baseline;justify-content:space-between;margin-bottom:5px;gap:8px;";

    const titleWrap = document.createElement("div");
    titleWrap.style.cssText = "display:flex;align-items:baseline;gap:8px;";

    this.nameEl = document.createElement("span");
    this.nameEl.textContent = "THE CORRUPTED KIP";
    this.nameEl.style.cssText = "font-size:13px;font-weight:700;letter-spacing:1.4px;color:#f8ebd2;";

    this.subEl = document.createElement("span");
    this.subEl.textContent = "THE VOID STALKER";
    this.subEl.style.cssText = "font-size:10px;letter-spacing:1.2px;color:#fca5a5;opacity:0.88;";

    titleWrap.append(this.nameEl, this.subEl);

    this.phaseBadge = document.createElement("span");
    this.phaseBadge.textContent = "PHASE I";
    this.phaseBadge.style.cssText = "font-size:10px;letter-spacing:1px;color:#e5c37e;";

    header.append(titleWrap, this.phaseBadge);

    const track = document.createElement("div");
    track.style.cssText = [
      "position:relative",
      "width:100%",
      "height:9px",
      "background:rgba(24, 14, 18, 0.95)",
      "border:1px solid rgba(153, 27, 27, 0.7)",
      "border-radius:2px",
      "overflow:hidden",
    ].join(";");

    this.fill = document.createElement("div");
    this.fill.style.cssText = [
      "width:100%",
      "height:100%",
      "background:linear-gradient(90deg, #991b1b 0%, #dc2626 65%, #f87171 100%)",
      "transition:width 110ms linear",
    ].join(";");
    track.appendChild(this.fill);

    // Phase markers at 65% and 30%
    for (const pct of [30, 65]) {
      const notch = document.createElement("div");
      notch.style.cssText = `position:absolute;top:0;bottom:0;left:${pct}%;width:1px;background:rgba(245, 224, 175, 0.55);`;
      track.appendChild(notch);
    }

    this.root.append(header, track);
    parent.appendChild(this.root);
  }

  public sync(boss: SyncedBossSnapshot | null | undefined): void {
    const shouldShow = Boolean(
      boss && boss.state !== "dormant" && boss.state !== "defeated"
    );
    if (shouldShow !== this.visible) {
      this.visible = shouldShow;
      this.root.style.display = shouldShow ? "block" : "none";
    }
    if (!shouldShow || !boss) {
      return;
    }

    const isKingKip = boss.id === "boss_r6_king_kip";
    if (boss.id !== this.lastBossId) {
      this.lastBossId = boss.id;
      this.lastPhase = 0;
      this.nameEl.textContent = boss.name;
      this.subEl.textContent = boss.title;
      if (isKingKip) {
        this.subEl.style.color = "#67e8f9";
        this.root.style.borderColor = "rgba(245, 198, 92, 0.78)";
        this.root.style.boxShadow = "0 6px 26px rgba(0, 0, 0, 0.72), inset 0 0 18px rgba(56, 189, 248, 0.22)";
        this.fill.style.background = "linear-gradient(90deg, #b45309 0%, #f59e0b 52%, #38bdf8 100%)";
      } else {
        this.subEl.style.color = "#fca5a5";
        this.root.style.borderColor = "rgba(202, 165, 96, 0.65)";
        this.root.style.boxShadow = "0 6px 24px rgba(0, 0, 0, 0.65), inset 0 0 14px rgba(185, 28, 28, 0.18)";
        this.fill.style.background = "linear-gradient(90deg, #991b1b 0%, #dc2626 65%, #f87171 100%)";
      }
    }

    const pct = Math.max(0, Math.min(100, Math.round((boss.hp / Math.max(1, boss.maxHp)) * 1000) / 10));
    if (pct !== this.lastPct) {
      this.lastPct = pct;
      this.fill.style.width = `${pct}%`;
    }
    if (boss.phase !== this.lastPhase) {
      this.lastPhase = boss.phase;
      if (isKingKip) {
        this.phaseBadge.textContent =
          boss.phase === 3
            ? "PHASE III • ECHO-CORRUPTED MONARCH"
            : boss.phase === 2
              ? "PHASE II • ECHO UNBOUND"
              : "PHASE I • THE FALLEN MONARCH";
      } else {
        this.phaseBadge.textContent =
          boss.phase === 3 ? "PHASE III • VOID FRENZY" : boss.phase === 2 ? "PHASE II • AWAKENED" : "PHASE I";
      }
    }
  }

  public destroy(): void {
    this.root.remove();
  }
}
