import type { WorldSnapshot } from "../network/GameplaySync";
import { SANCTUARY_SHOP_CATALOG, type ShopCharmItem } from "../shop/ShopCatalog";

export type WeaponStyleId = "claw" | "echo_sword" | "echo_dagger";
export type ShopOverlayViewMode = "dialogue" | "advice" | "shop";

type ShopOverlayOptions = {
  parent: HTMLElement;
  onPurchase: (itemId: string) => void;
  onSelectItem?: (itemId: string) => void;
  onEquipWeaponStyle?: (style: WeaponStyleId) => void;
  getEquippedWeaponStyle?: () => WeaponStyleId;
  onAdviceOpened?: () => void;
  onBrowseOpened?: () => void;
  onClose: () => void;
};

const FINNEAS_ADVICE_TOPICS = [
  {
    title: "Echo Shards & Hidden Rewards",
    portrait: "assets/shop/finneas_portrait_shard.png",
    body: "Pebble Tumblers drop 2 Echo Shards and Lantern Mites drop 1. Wait for coins to bounce and settle on stone before stepping in to claim them—and search high ledges and deep pools for hidden stashes!",
  },
  {
    title: "Combat Styles — Sword & Dagger",
    portrait: "assets/shop/finneas_portrait_speak.png",
    body: "The Echo Sword deals heavy 2-hit cleave damage with broad reach, while the Echo Dagger lets you slash rapidly in tight spaces. They are alternative styles—swap freely anytime!",
  },
  {
    title: "Echo Claw & Echo Amplifier",
    portrait: "assets/shop/finneas_portrait_monocle.png",
    body: "The Echo Amplifier widens your Echo Claw's resonance reach and charges your Echo meter faster on every strike—handy for breaking barriers and stunning foes!",
  },
  {
    title: "Vitality & Heart Container",
    portrait: "assets/shop/finneas_portrait_wave.png",
    body: "A Heart Container permanently adds an extra heart segment for both Ash-Kip and Frost-Kip, carrying across every region and sanctuary checkpoint!",
  },
  {
    title: "Exploration & Secrets",
    portrait: "assets/shop/finneas_portrait_idle.png",
    body: "Leap onto predators from above to bounce skyward and stun them, or lure a rolling Pebble Tumbler into a stone wall. Keep an eye out for veiled root shortcuts and suspicious shelves!",
  },
];

const CORNER_SVG = `<svg width="26" height="26" viewBox="0 0 26 26" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M2 24V7C2 4.2 4.2 2 7 2H24" stroke="rgba(212,175,106,0.72)" stroke-width="1.5"/><path d="M6 19V8C6 6.9 6.9 6 8 6H19" stroke="rgba(212,175,106,0.36)" stroke-width="1"/><circle cx="6" cy="6" r="2" fill="rgba(212,175,106,0.78)"/></svg>`;

/**
 * Hollow Knight-inspired, original ECHOES BELOW shop & dialogue overlay
 * for Finneas the Rootmonger (`room_02_shop`).
 */
export class ShopOverlay {
  private readonly backdrop: HTMLDivElement;
  private readonly modal: HTMLDivElement;
  private readonly titleEl: HTMLHeadingElement;
  private readonly subtitleEl: HTMLParagraphElement;
  private readonly balanceCountEl: HTMLSpanElement;

  private readonly dialogueWrap: HTMLDivElement;
  private readonly adviceWrap: HTMLDivElement;
  private readonly advicePortraitEl: HTMLImageElement;
  private readonly adviceTitleEl: HTMLDivElement;
  private readonly adviceBodyEl: HTMLParagraphElement;

  private readonly shopWrap: HTMLDivElement;
  private readonly shopPortraitEl: HTMLImageElement;
  private readonly shopQuoteEl: HTMLParagraphElement;
  private readonly listEl: HTMLDivElement;
  private readonly detailPanelEl: HTMLDivElement;
  private readonly statusEl: HTMLParagraphElement;

  private openState = false;
  private viewMode: ShopOverlayViewMode = "dialogue";
  private adviceIdx = 0;
  private selectedItemId: string = SANCTUARY_SHOP_CATALOG[0]?.id ?? "echo_sword";
  private pendingConfirmItemId: string | null = null;
  private lastSnapshot: WorldSnapshot | null = null;

  constructor(private readonly options: ShopOverlayOptions) {
    this.injectKeyframes();

    this.backdrop = document.createElement("div");
    this.backdrop.className = "echoes-modal-backdrop";
    this.backdrop.hidden = true;
    this.backdrop.dataset.testid = "sanctuary-shop-overlay";
    this.backdrop.style.zIndex = "50";
    this.backdrop.style.background = "rgba(3, 7, 10, 0.76)";
    this.backdrop.style.backdropFilter = "blur(4px)";

    this.modal = document.createElement("div");
    this.modal.className = "echoes-modal";
    this.modal.style.position = "relative";
    this.modal.style.maxWidth = "820px";
    this.modal.style.width = "min(95vw, 820px)";
    this.modal.style.padding = "16px 22px";
    this.modal.style.maxHeight = "94vh";
    this.modal.style.overflowY = "auto";
    this.modal.style.borderRadius = "12px";
    this.modal.style.border = "1px solid rgba(212, 175, 106, 0.52)";
    this.modal.style.boxShadow =
      "0 26px 70px rgba(0, 0, 0, 0.85), inset 0 0 0 1px rgba(212, 175, 106, 0.14)";
    this.modal.style.background =
      "radial-gradient(circle at 18% 22%, rgba(18, 36, 42, 0.96), rgba(6, 11, 14, 0.99) 70%)";
    this.modal.style.transition = "opacity 180ms ease, transform 180ms ease";

    // Ornamental aged-gold corner flourishes
    for (const [posStyle, rot] of [
      ["top:6px;left:6px;", "0deg"],
      ["top:6px;right:6px;", "90deg"],
      ["bottom:6px;right:6px;", "180deg"],
      ["bottom:6px;left:6px;", "270deg"],
    ]) {
      const corner = document.createElement("div");
      corner.innerHTML = CORNER_SVG;
      corner.setAttribute(
        "style",
        `position:absolute;${posStyle}pointer-events:none;transform:rotate(${rot});opacity:0.85;`
      );
      this.modal.append(corner);
    }

    // Header
    const header = document.createElement("div");
    header.style.display = "flex";
    header.style.flexWrap = "wrap";
    header.style.alignItems = "center";
    header.style.justifyContent = "space-between";
    header.style.gap = "12px";
    header.style.paddingBottom = "12px";
    header.style.borderBottom = "1px solid rgba(212, 175, 106, 0.28)";

    const titleWrap = document.createElement("div");
    titleWrap.style.flex = "1 1 320px";
    this.titleEl = document.createElement("h2");
    this.titleEl.style.margin = "0";
    this.titleEl.style.fontFamily = 'Georgia, "Palatino Linotype", serif';
    this.titleEl.style.fontSize = "19px";
    this.titleEl.style.letterSpacing = "0.11em";
    this.titleEl.style.color = "#f2d89b";
    this.titleEl.textContent = "FINNEAS THE ROOTMONGER";

    this.subtitleEl = document.createElement("p");
    this.subtitleEl.style.margin = "4px 0 0";
    this.subtitleEl.style.fontFamily = 'Georgia, "Palatino Linotype", serif';
    this.subtitleEl.style.fontStyle = "italic";
    this.subtitleEl.style.fontSize = "13px";
    this.subtitleEl.style.color = "#c5dbd6";
    this.subtitleEl.textContent =
      '"Ah! Travellers beneath the roots. What brings you to my little corner?"';
    titleWrap.append(this.titleEl, this.subtitleEl);

    const balanceEl = document.createElement("div");
    balanceEl.dataset.testid = "shop-shard-balance";
    balanceEl.style.display = "inline-flex";
    balanceEl.style.alignItems = "center";
    balanceEl.style.gap = "8px";
    balanceEl.style.padding = "6px 14px";
    balanceEl.style.borderRadius = "999px";
    balanceEl.style.border = "1px solid rgba(212, 175, 106, 0.45)";
    balanceEl.style.background = "rgba(10, 22, 26, 0.9)";
    balanceEl.style.color = "#ccfbf1";
    balanceEl.style.fontWeight = "700";
    balanceEl.style.fontSize = "14px";
    balanceEl.style.letterSpacing = "0.06em";

    const coinImg = document.createElement("img");
    coinImg.src = "assets/items/echo_shard_icon.png";
    coinImg.alt = "Echo Shard";
    coinImg.style.width = "19px";
    coinImg.style.height = "19px";
    coinImg.style.objectFit = "contain";
    coinImg.style.filter = "drop-shadow(0 0 6px rgba(45, 212, 191, 0.65))";

    this.balanceCountEl = document.createElement("span");
    this.balanceCountEl.textContent = "000";
    balanceEl.append(coinImg, this.balanceCountEl);
    header.append(titleWrap, balanceEl);

    // --- VIEW 1: First-Interaction Dialogue ---
    this.dialogueWrap = document.createElement("div");
    this.dialogueWrap.dataset.testid = "shop-dialogue-view";
    this.dialogueWrap.style.padding = "18px 4px 6px";
    this.dialogueWrap.style.display = "flex";
    this.dialogueWrap.style.flexDirection = "column";
    this.dialogueWrap.style.gap = "14px";

    const dlgSplit = document.createElement("div");
    dlgSplit.style.display = "flex";
    dlgSplit.style.flexWrap = "wrap";
    dlgSplit.style.alignItems = "center";
    dlgSplit.style.gap = "18px";

    const dlgPortraitBox = this.makePortraitFrame("assets/shop/finneas_portrait_wave.png", 104);
    const choiceCol = document.createElement("div");
    choiceCol.style.flex = "1 1 320px";
    choiceCol.style.display = "grid";
    choiceCol.style.gridTemplateColumns = "repeat(auto-fit, minmax(200px, 1fr))";
    choiceCol.style.gap = "12px";

    const adviceChoiceBtn = this.makeOrnateButton(
      "ASK FOR ADVICE",
      "Echo Shards, combat styles & secrets",
      "shop-choice-advice",
      false
    );
    adviceChoiceBtn.addEventListener("click", () => {
      this.setViewMode("advice");
      this.options.onAdviceOpened?.();
    });

    const browseChoiceBtn = this.makeOrnateButton(
      "BROWSE GOODS",
      "Inspect Finneas's Echo-forged wares",
      "shop-choice-browse",
      true
    );
    browseChoiceBtn.addEventListener("click", () => {
      this.setViewMode("shop");
      this.options.onBrowseOpened?.();
    });

    choiceCol.append(adviceChoiceBtn, browseChoiceBtn);
    dlgSplit.append(dlgPortraitBox.wrap, choiceCol);

    const dlgLeaveRow = document.createElement("div");
    dlgLeaveRow.style.display = "flex";
    dlgLeaveRow.style.justifyContent = "flex-end";
    const dlgLeaveBtn = this.makeFooterBtn("LEAVE", "shop-dialogue-leave-btn");
    dlgLeaveBtn.addEventListener("click", () => this.options.onClose());
    dlgLeaveRow.append(dlgLeaveBtn);
    this.dialogueWrap.append(dlgSplit, dlgLeaveRow);

    // --- VIEW 2: Advice Dialogue ---
    this.adviceWrap = document.createElement("div");
    this.adviceWrap.dataset.testid = "shop-advice-view";
    this.adviceWrap.style.padding = "16px 4px 4px";
    this.adviceWrap.style.display = "none";
    this.adviceWrap.style.flexDirection = "column";
    this.adviceWrap.style.gap = "14px";

    const adviceSplit = document.createElement("div");
    adviceSplit.style.display = "flex";
    adviceSplit.style.flexWrap = "wrap";
    adviceSplit.style.alignItems = "center";
    adviceSplit.style.gap = "16px";

    const advPortrait = this.makePortraitFrame("assets/shop/finneas_portrait_speak.png", 108);
    this.advicePortraitEl = advPortrait.img;

    const adviceBox = document.createElement("div");
    adviceBox.style.flex = "1 1 320px";
    adviceBox.style.padding = "14px 18px";
    adviceBox.style.borderRadius = "10px";
    adviceBox.style.border = "1px solid rgba(212, 175, 106, 0.34)";
    adviceBox.style.background = "rgba(12, 24, 28, 0.85)";

    this.adviceTitleEl = document.createElement("div");
    this.adviceTitleEl.style.fontFamily = 'Georgia, "Palatino Linotype", serif';
    this.adviceTitleEl.style.fontSize = "14px";
    this.adviceTitleEl.style.letterSpacing = "0.06em";
    this.adviceTitleEl.style.color = "#f2d89b";
    this.adviceTitleEl.style.marginBottom = "6px";

    this.adviceBodyEl = document.createElement("p");
    this.adviceBodyEl.style.margin = "0";
    this.adviceBodyEl.style.fontSize = "13.5px";
    this.adviceBodyEl.style.lineHeight = "1.55";
    this.adviceBodyEl.style.color = "#d6ebe7";

    adviceBox.append(this.adviceTitleEl, this.adviceBodyEl);
    adviceSplit.append(advPortrait.wrap, adviceBox);

    const adviceActions = document.createElement("div");
    adviceActions.style.display = "flex";
    adviceActions.style.flexWrap = "wrap";
    adviceActions.style.justifyContent = "space-between";
    adviceActions.style.gap = "8px";

    const leftAdvBtns = document.createElement("div");
    leftAdvBtns.style.display = "flex";
    leftAdvBtns.style.gap = "8px";
    const nextTipBtn = this.makeFooterBtn("NEXT TIP", "shop-advice-next-btn");
    nextTipBtn.addEventListener("click", () => {
      this.adviceIdx = (this.adviceIdx + 1) % FINNEAS_ADVICE_TOPICS.length;
      this.renderAdvice();
      this.options.onAdviceOpened?.();
    });
    const backChoiceBtn = this.makeFooterBtn("BACK TO CHOICES", "shop-advice-back-btn");
    backChoiceBtn.addEventListener("click", () => this.setViewMode("dialogue"));
    leftAdvBtns.append(nextTipBtn, backChoiceBtn);

    const rightAdvBtns = document.createElement("div");
    rightAdvBtns.style.display = "flex";
    rightAdvBtns.style.gap = "8px";
    const toGoodsBtn = this.makeFooterBtn("BROWSE GOODS", "shop-advice-browse-btn", true);
    toGoodsBtn.addEventListener("click", () => {
      this.setViewMode("shop");
      this.options.onBrowseOpened?.();
    });
    const adviceLeaveBtn = this.makeFooterBtn("LEAVE", "shop-advice-leave-btn");
    adviceLeaveBtn.addEventListener("click", () => this.options.onClose());
    rightAdvBtns.append(toGoodsBtn, adviceLeaveBtn);

    adviceActions.append(leftAdvBtns, rightAdvBtns);
    this.adviceWrap.append(adviceSplit, adviceActions);

    // --- VIEW 3: Hollow Knight-Inspired Two-Column Purchase Screen ---
    this.shopWrap = document.createElement("div");
    this.shopWrap.dataset.testid = "shop-goods-view";
    this.shopWrap.style.display = "none";
    this.shopWrap.style.flexDirection = "column";
    this.shopWrap.style.gap = "12px";
    this.shopWrap.style.marginTop = "14px";

    const shopMainRow = document.createElement("div");
    shopMainRow.style.display = "flex";
    shopMainRow.style.flexWrap = "wrap";
    shopMainRow.style.gap = "18px";
    shopMainRow.style.alignItems = "stretch";

    // Left Section: Illustrated Finneas Portrait & Greeting
    const leftPane = document.createElement("div");
    leftPane.style.flex = "0 0 210px";
    leftPane.style.display = "flex";
    leftPane.style.flexDirection = "column";
    leftPane.style.alignItems = "center";
    leftPane.style.justifyContent = "center";
    leftPane.style.gap = "10px";
    leftPane.style.padding = "14px 12px";
    leftPane.style.borderRadius = "10px";
    leftPane.style.border = "1px solid rgba(212, 175, 106, 0.28)";
    leftPane.style.background =
      "radial-gradient(circle at 50% 38%, rgba(251, 191, 36, 0.10), rgba(7, 14, 18, 0.9) 72%)";

    const shopPort = this.makePortraitFrame("assets/shop/finneas_portrait_idle.png", 136);
    this.shopPortraitEl = shopPort.img;

    const keeperBadge = document.createElement("div");
    keeperBadge.style.fontFamily = 'Georgia, "Palatino Linotype", serif';
    keeperBadge.style.fontSize = "12px";
    keeperBadge.style.letterSpacing = "0.08em";
    keeperBadge.style.color = "#f2d89b";
    keeperBadge.textContent = "FINNEAS";

    this.shopQuoteEl = document.createElement("p");
    this.shopQuoteEl.style.margin = "0";
    this.shopQuoteEl.style.textAlign = "center";
    this.shopQuoteEl.style.fontFamily = 'Georgia, "Palatino Linotype", serif';
    this.shopQuoteEl.style.fontStyle = "italic";
    this.shopQuoteEl.style.fontSize = "12px";
    this.shopQuoteEl.style.lineHeight = "1.45";
    this.shopQuoteEl.style.color = "#b8d0cc";
    this.shopQuoteEl.textContent =
      '"Pick carefully by lantern-light—each relic serves both Kips."';

    leftPane.append(shopPort.wrap, keeperBadge, this.shopQuoteEl);

    // Right Section: Vertically Arranged Item List + Selected Item Detail & Confirm Area
    const rightPane = document.createElement("div");
    rightPane.style.flex = "1 1 380px";
    rightPane.style.display = "flex";
    rightPane.style.flexDirection = "column";
    rightPane.style.gap = "10px";

    this.listEl = document.createElement("div");
    this.listEl.dataset.testid = "shop-item-list";
    this.listEl.style.display = "flex";
    this.listEl.style.flexDirection = "column";
    this.listEl.style.gap = "6px";

    this.detailPanelEl = document.createElement("div");
    this.detailPanelEl.dataset.testid = "shop-selected-detail";
    this.detailPanelEl.style.padding = "12px 14px";
    this.detailPanelEl.style.borderRadius = "10px";
    this.detailPanelEl.style.border = "1px solid rgba(212, 175, 106, 0.4)";
    this.detailPanelEl.style.background =
      "linear-gradient(180deg, rgba(13, 25, 30, 0.9), rgba(7, 14, 18, 0.96))";

    rightPane.append(this.listEl, this.detailPanelEl);
    shopMainRow.append(leftPane, rightPane);

    // Footer
    const footer = document.createElement("div");
    footer.style.display = "flex";
    footer.style.flexWrap = "wrap";
    footer.style.alignItems = "center";
    footer.style.justifyContent = "space-between";
    footer.style.gap = "10px";
    footer.style.paddingTop = "8px";
    footer.style.borderTop = "1px solid rgba(212, 175, 106, 0.22)";

    this.statusEl = document.createElement("p");
    this.statusEl.style.margin = "0";
    this.statusEl.style.fontSize = "12px";
    this.statusEl.style.color = "#9ec4bf";
    this.statusEl.textContent = "Select an item to inspect it. Press Esc to leave.";

    const footerBtns = document.createElement("div");
    footerBtns.style.display = "flex";
    footerBtns.style.gap = "8px";
    const backBtn = this.makeFooterBtn("ASK ADVICE", "shop-back-advice-btn");
    backBtn.addEventListener("click", () => {
      this.setViewMode("advice");
      this.options.onAdviceOpened?.();
    });
    const closeBtn = this.makeFooterBtn("LEAVE COUNTER", "shop-close-btn");
    closeBtn.addEventListener("click", () => this.options.onClose());
    footerBtns.append(backBtn, closeBtn);

    footer.append(this.statusEl, footerBtns);
    this.shopWrap.append(shopMainRow, footer);

    this.modal.append(header, this.dialogueWrap, this.adviceWrap, this.shopWrap);
    this.backdrop.append(this.modal);

    this.backdrop.addEventListener("click", (e) => {
      if (e.target === this.backdrop) {
        this.options.onClose();
      }
    });

    this.options.parent.append(this.backdrop);
  }

  private injectKeyframes(): void {
    if (document.getElementById("finneas-shop-anim-css")) return;
    const style = document.createElement("style");
    style.id = "finneas-shop-anim-css";
    style.textContent = `
      @keyframes finneasPortraitBreath {
        0%, 100% { transform: translateY(0px) scaleY(1); }
        50% { transform: translateY(-2px) scaleY(1.015); }
      }
    `;
    document.head.append(style);
  }

  private makePortraitFrame(src: string, sizePx: number): {
    wrap: HTMLDivElement;
    img: HTMLImageElement;
  } {
    const wrap = document.createElement("div");
    wrap.style.width = `${sizePx}px`;
    wrap.style.height = `${sizePx}px`;
    wrap.style.borderRadius = "999px";
    wrap.style.border = "1px solid rgba(212, 175, 106, 0.48)";
    wrap.style.background =
      "radial-gradient(circle at 50% 42%, rgba(251, 191, 36, 0.16), rgba(8, 17, 21, 0.94) 74%)";
    wrap.style.display = "flex";
    wrap.style.alignItems = "center";
    wrap.style.justifyContent = "center";
    wrap.style.overflow = "hidden";
    wrap.style.flexShrink = "0";
    wrap.style.boxShadow = "inset 0 0 18px rgba(0, 0, 0, 0.65)";

    const img = document.createElement("img");
    img.src = src;
    img.alt = "Finneas the Rootmonger";
    img.style.width = `${Math.round(sizePx * 0.92)}px`;
    img.style.height = `${Math.round(sizePx * 0.92)}px`;
    img.style.objectFit = "contain";
    img.style.animation = "finneasPortraitBreath 3.2s ease-in-out infinite";
    wrap.append(img);
    return { wrap, img };
  }

  private makeOrnateButton(
    label: string,
    sub: string,
    testId: string,
    primary: boolean
  ): HTMLButtonElement {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.dataset.testid = testId;
    btn.style.textAlign = "left";
    btn.style.padding = "13px 16px";
    btn.style.borderRadius = "10px";
    btn.style.cursor = "pointer";
    btn.style.border = primary
      ? "1px solid rgba(212, 175, 106, 0.68)"
      : "1px solid rgba(94, 234, 212, 0.36)";
    btn.style.background = primary
      ? "linear-gradient(170deg, rgba(44, 36, 18, 0.72), rgba(14, 24, 28, 0.94))"
      : "linear-gradient(170deg, rgba(16, 36, 40, 0.78), rgba(9, 18, 22, 0.94))";
    btn.style.color = "#f8fafc";

    const title = document.createElement("div");
    title.style.fontFamily = 'Georgia, "Palatino Linotype", serif';
    title.style.fontSize = "14px";
    title.style.fontWeight = "700";
    title.style.letterSpacing = "0.08em";
    title.style.color = primary ? "#f2d89b" : "#99f6e4";
    title.textContent = label;

    const hint = document.createElement("div");
    hint.style.fontSize = "12px";
    hint.style.color = "#cbd5e1";
    hint.style.marginTop = "4px";
    hint.textContent = sub;

    btn.append(title, hint);
    return btn;
  }

  private makeFooterBtn(label: string, testId: string, warm = false): HTMLButtonElement {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = warm ? "echoes-btn" : "echoes-btn echoes-btn-secondary";
    btn.dataset.testid = testId;
    btn.textContent = label;
    btn.style.fontFamily = 'Georgia, "Palatino Linotype", serif';
    btn.style.letterSpacing = "0.06em";
    btn.style.fontSize = "12px";
    return btn;
  }

  isOpen(): boolean {
    return this.openState;
  }

  getViewMode(): ShopOverlayViewMode {
    return this.viewMode;
  }

  setViewMode(mode: ShopOverlayViewMode): void {
    this.viewMode = mode;
    this.pendingConfirmItemId = null;
    this.dialogueWrap.style.display = mode === "dialogue" ? "flex" : "none";
    this.adviceWrap.style.display = mode === "advice" ? "flex" : "none";
    this.shopWrap.style.display = mode === "shop" ? "flex" : "none";

    if (mode === "dialogue") {
      this.titleEl.textContent = "FINNEAS THE ROOTMONGER";
      this.subtitleEl.textContent =
        '"Ah! Travellers beneath the roots. What brings you to my little corner?"';
    } else if (mode === "advice") {
      this.titleEl.textContent = "FINNEAS'S COUNSEL";
      this.subtitleEl.textContent =
        '"Listen closely, little wanderers—the roots remember every secret."';
      this.renderAdvice();
    } else {
      this.titleEl.textContent = "ROOTBOUND CURIOS";
      this.subtitleEl.textContent =
        '"Examine any piece by lantern-light. All wares serve both Ash-Kip & Frost-Kip."';
      this.render(this.lastSnapshot);
    }
  }

  open(
    snapshot: WorldSnapshot | null,
    _greeting?: string,
    shopKind: "sanctuary" | "archives" = "sanctuary"
  ): void {
    this.openState = true;
    this.pendingConfirmItemId = null;
    this.backdrop.hidden = false;
    this.modal.style.opacity = "0";
    this.modal.style.transform = "translateY(8px)";
    requestAnimationFrame(() => {
      this.modal.style.opacity = "1";
      this.modal.style.transform = "translateY(0)";
    });
    this.render(snapshot);
    this.setViewMode(shopKind === "archives" ? "shop" : "dialogue");
  }

  close(): void {
    this.openState = false;
    this.pendingConfirmItemId = null;
    this.backdrop.hidden = true;
  }

  setStatusMessage(msg: string): void {
    this.statusEl.textContent = msg;
  }

  private renderAdvice(): void {
    const topic = FINNEAS_ADVICE_TOPICS[this.adviceIdx % FINNEAS_ADVICE_TOPICS.length];
    this.advicePortraitEl.src = topic.portrait;
    this.adviceTitleEl.textContent = `✦ ${topic.title} (${this.adviceIdx + 1}/${FINNEAS_ADVICE_TOPICS.length})`;
    this.adviceBodyEl.textContent = topic.body;
  }

  render(snapshot: WorldSnapshot | null, _greeting?: string): void {
    if (snapshot) {
      this.lastSnapshot = snapshot;
    }
    const snap = this.lastSnapshot;
    const totalCollected = snap?.worldState?.collectedShards?.length ?? 0;
    const spentShards = snap?.shopState?.spentShards ?? 0;
    const availableShards =
      snap?.shopState?.availableShards ?? Math.max(0, totalCollected - spentShards);
    const purchasedIds = new Set(snap?.shopState?.purchasedIds ?? []);
    const equippedStyle = this.options.getEquippedWeaponStyle?.() ?? "claw";

    this.balanceCountEl.textContent = String(availableShards).padStart(3, "0");

    // Vertical Item List
    this.listEl.replaceChildren();
    for (const item of SANCTUARY_SHOP_CATALOG) {
      this.listEl.append(
        this.createListRow(
          item,
          purchasedIds.has(item.id),
          equippedStyle === item.id
        )
      );
    }

    // Selected Item Detail & Purchase Confirmation Panel
    const selected =
      SANCTUARY_SHOP_CATALOG.find((i) => i.id === this.selectedItemId) ??
      SANCTUARY_SHOP_CATALOG[0];
    if (selected) {
      this.renderDetailPanel(
        selected,
        availableShards,
        purchasedIds.has(selected.id),
        equippedStyle === selected.id
      );
    }
  }

  private selectItem(item: ShopCharmItem): void {
    this.selectedItemId = item.id;
    this.pendingConfirmItemId = null;
    this.options.onSelectItem?.(item.id);

    // Match Finneas portrait & quote in left pane to selected item
    const reactionMap: Record<string, { img: string; quote: string }> = {
      echo_sword: {
        img: "assets/shop/finneas_portrait_wave.png",
        quote: '"Ah, a fine heavy blade! One good cleave drops sturdy cave-beasts fast."',
      },
      echo_dagger: {
        img: "assets/shop/finneas_portrait_monocle.png",
        quote: '"Keen edge, light grip! Look through my loupe—built for swift footwork."',
      },
      echo_amplifier: {
        img: "assets/shop/finneas_portrait_shard.png",
        quote: '"Feel that hum? It widens your Echo Claw and draws resonance quicker."',
      },
      heart_container: {
        img: "assets/shop/finneas_portrait_speak.png",
        quote: '"A warm vessel of living root-sap. Both Kips share its extra heart!"',
      },
    };
    const r = reactionMap[item.id];
    if (r) {
      this.shopPortraitEl.src = r.img;
      this.shopQuoteEl.textContent = r.quote;
    }
    this.render(this.lastSnapshot);
  }

  private createListRow(
    item: ShopCharmItem,
    owned: boolean,
    equipped: boolean
  ): HTMLButtonElement {
    const isSelected = this.selectedItemId === item.id;
    const row = document.createElement("button");
    row.type = "button";
    row.dataset.testid = `shop-item-${item.id}`;
    row.style.width = "100%";
    row.style.display = "flex";
    row.style.alignItems = "center";
    row.style.justifyContent = "space-between";
    row.style.gap = "10px";
    row.style.padding = "6px 12px";
    row.style.borderRadius = "9px";
    row.style.textAlign = "left";
    row.style.cursor = "pointer";
    row.style.transition = "border-color 130ms ease, background 130ms ease";
    row.style.border = isSelected
      ? "1px solid rgba(212, 175, 106, 0.78)"
      : "1px solid rgba(148, 163, 184, 0.2)";
    row.style.background = isSelected
      ? "linear-gradient(90deg, rgba(32, 46, 52, 0.92), rgba(14, 24, 29, 0.94))"
      : "rgba(10, 19, 23, 0.75)";

    row.addEventListener("click", () => this.selectItem(item));

    const left = document.createElement("div");
    left.style.display = "flex";
    left.style.alignItems = "center";
    left.style.gap = "10px";

    const icon = document.createElement("img");
    icon.src = item.iconUrl;
    icon.alt = item.name;
    icon.style.width = "30px";
    icon.style.height = "30px";
    icon.style.objectFit = "contain";
    icon.style.filter = `drop-shadow(0 0 5px ${item.iconColor}66)`;

    const textCol = document.createElement("div");
    const nameEl = document.createElement("div");
    nameEl.style.fontFamily = 'Georgia, "Palatino Linotype", serif';
    nameEl.style.fontSize = "13px";
    nameEl.style.fontWeight = "700";
    nameEl.style.letterSpacing = "0.05em";
    nameEl.style.color = isSelected ? "#f2d89b" : "#e2e8f0";
    nameEl.textContent = item.name;

    const subEl = document.createElement("div");
    subEl.style.fontSize = "11px";
    subEl.style.color = "#9ec4bf";
    subEl.textContent = item.tagline;
    textCol.append(nameEl, subEl);
    left.append(icon, textCol);

    const rightTag = document.createElement("span");
    rightTag.style.display = "inline-flex";
    rightTag.style.alignItems = "center";
    rightTag.style.gap = "5px";
    rightTag.style.fontSize = "12px";
    rightTag.style.fontWeight = "700";
    rightTag.style.padding = "3px 9px";
    rightTag.style.borderRadius = "999px";
    rightTag.style.whiteSpace = "nowrap";

    if (equipped) {
      rightTag.style.background = "rgba(56, 189, 248, 0.22)";
      rightTag.style.color = "#bae6fd";
      rightTag.textContent = "EQUIPPED";
    } else if (owned) {
      rightTag.style.background = "rgba(20, 184, 166, 0.2)";
      rightTag.style.color = "#5eead4";
      rightTag.textContent = "OWNED";
    } else {
      rightTag.style.background = "rgba(212, 175, 106, 0.14)";
      rightTag.style.color = "#f2d89b";
      const coin = document.createElement("img");
      coin.src = "assets/items/echo_shard_icon.png";
      coin.alt = "";
      coin.style.width = "14px";
      coin.style.height = "14px";
      const num = document.createElement("span");
      num.textContent = String(item.priceShards);
      rightTag.append(coin, num);
    }

    row.append(left, rightTag);
    return row;
  }

  private renderDetailPanel(
    item: ShopCharmItem,
    availableShards: number,
    owned: boolean,
    equipped: boolean
  ): void {
    this.detailPanelEl.replaceChildren();

    const top = document.createElement("div");
    top.style.display = "flex";
    top.style.alignItems = "center";
    top.style.gap = "14px";

    const artWrap = document.createElement("div");
    artWrap.style.width = "62px";
    artWrap.style.height = "62px";
    artWrap.style.borderRadius = "10px";
    artWrap.style.border = "1px solid rgba(212, 175, 106, 0.36)";
    artWrap.style.background =
      "radial-gradient(circle, rgba(22,42,48,0.9), rgba(6,12,16,0.96))";
    artWrap.style.display = "flex";
    artWrap.style.alignItems = "center";
    artWrap.style.justifyContent = "center";
    artWrap.style.flexShrink = "0";

    const artImg = document.createElement("img");
    artImg.src = item.iconUrl;
    artImg.alt = item.name;
    artImg.style.width = "50px";
    artImg.style.height = "50px";
    artImg.style.objectFit = "contain";
    artImg.style.filter = `drop-shadow(0 0 10px ${item.iconColor}88)`;
    artWrap.append(artImg);

    const info = document.createElement("div");
    info.style.flex = "1";
    const nameEl = document.createElement("div");
    nameEl.style.fontFamily = 'Georgia, "Palatino Linotype", serif';
    nameEl.style.fontSize = "15px";
    nameEl.style.fontWeight = "700";
    nameEl.style.letterSpacing = "0.06em";
    nameEl.style.color = "#f2d89b";
    nameEl.textContent = item.name;

    const descEl = document.createElement("p");
    descEl.style.margin = "4px 0 0";
    descEl.style.fontSize = "12.5px";
    descEl.style.lineHeight = "1.45";
    descEl.style.color = "#d6ebe7";
    descEl.textContent = item.description;

    info.append(nameEl, descEl);
    top.append(artWrap, info);

    // Action / Purchase Confirmation row
    const actionRow = document.createElement("div");
    actionRow.style.display = "flex";
    actionRow.style.flexWrap = "wrap";
    actionRow.style.alignItems = "center";
    actionRow.style.justifyContent = "space-between";
    actionRow.style.gap = "8px";
    actionRow.style.marginTop = "10px";
    actionRow.style.paddingTop = "8px";
    actionRow.style.borderTop = "1px solid rgba(212, 175, 106, 0.18)";

    if (owned && item.category === "weapon_style") {
      if (equipped) {
        const badge = document.createElement("span");
        badge.style.fontSize = "12px";
        badge.style.color = "#bae6fd";
        badge.textContent = "Currently equipped combat style.";
        const btn = this.makeFooterBtn("EQUIPPED", `shop-buy-${item.id}`);
        btn.disabled = true;
        btn.style.opacity = "0.7";
        actionRow.append(badge, btn);
      } else {
        const hint = document.createElement("span");
        hint.style.fontSize = "12px";
        hint.style.color = "#5eead4";
        hint.textContent = "Owned — swap combat style anytime.";
        const btn = this.makeFooterBtn("EQUIP STYLE", `shop-buy-${item.id}`, true);
        btn.addEventListener("click", () => {
          this.options.onEquipWeaponStyle?.(item.id as WeaponStyleId);
          this.render(this.lastSnapshot);
        });
        actionRow.append(hint, btn);
      }
    } else if (owned) {
      const hint = document.createElement("span");
      hint.style.fontSize = "12px";
      hint.style.color = "#5eead4";
      hint.textContent = "Permanently active for both Ash-Kip & Frost-Kip.";
      const btn = this.makeFooterBtn("OWNED", `shop-buy-${item.id}`);
      btn.disabled = true;
      btn.style.opacity = "0.68";
      actionRow.append(hint, btn);
    } else if (availableShards < item.priceShards) {
      const shortage = item.priceShards - availableShards;
      const hint = document.createElement("span");
      hint.style.fontSize = "12px";
      hint.style.color = "#fca5a5";
      hint.textContent = `Need ${shortage} more Echo ${shortage === 1 ? "Shard" : "Shards"}.`;
      const btn = this.makeFooterBtn("INSUFFICIENT SHARDS", `shop-buy-${item.id}`);
      btn.style.opacity = "0.75";
      btn.addEventListener("click", () => {
        this.options.onPurchase(item.id);
      });
      actionRow.append(hint, btn);
    } else if (this.pendingConfirmItemId === item.id) {
      const prompt = document.createElement("span");
      prompt.style.fontSize = "12.5px";
      prompt.style.color = "#f2d89b";
      prompt.textContent = `Confirm purchase of ${item.name} for ${item.priceShards} Echo Shards?`;
      const btns = document.createElement("div");
      btns.style.display = "flex";
      btns.style.gap = "8px";
      const confirmBtn = this.makeFooterBtn("CONFIRM", `shop-confirm-${item.id}`, true);
      confirmBtn.addEventListener("click", () => {
        this.pendingConfirmItemId = null;
        this.shopPortraitEl.src = "assets/shop/finneas_portrait_wave.png";
        this.shopQuoteEl.textContent = '"A fine trade! May it serve you well beneath the roots."';
        this.options.onPurchase(item.id);
      });
      const cancelBtn = this.makeFooterBtn("CANCEL", `shop-cancel-${item.id}`);
      cancelBtn.addEventListener("click", () => {
        this.pendingConfirmItemId = null;
        this.render(this.lastSnapshot);
      });
      btns.append(confirmBtn, cancelBtn);
      actionRow.append(prompt, btns);
    } else {
      const priceHint = document.createElement("span");
      priceHint.style.fontSize = "12px";
      priceHint.style.color = "#f2d89b";
      priceHint.textContent = `Price: ${item.priceShards} Echo Shards`;
      const buyBtn = this.makeFooterBtn("BUY", `shop-buy-${item.id}`, true);
      buyBtn.addEventListener("click", () => {
        this.pendingConfirmItemId = item.id;
        this.render(this.lastSnapshot);
      });
      actionRow.append(priceHint, buyBtn);
    }

    this.detailPanelEl.append(top, actionRow);
  }

  destroy(): void {
    this.backdrop.remove();
  }
}
