import type { WorldSnapshot } from "../network/GameplaySync";
import { SANCTUARY_SHOP_CATALOG, type ShopCharmItem } from "../shop/ShopCatalog";

type ShopOverlayOptions = {
  parent: HTMLElement;
  onPurchase: (itemId: string) => void;
  onClose: () => void;
};

/**
 * Interactive overlay for Bramble the Collector's Sanctuary Curio Shop (`room_02_shop`).
 * Displays team Echo Shards available, charm catalog cards, owned states,
 * and modular charm descriptions without leaving the active room.
 */
export class ShopOverlay {
  private readonly backdrop: HTMLDivElement;
  private readonly modal: HTMLDivElement;
  private readonly titleEl: HTMLHeadingElement;
  private readonly greetingEl: HTMLParagraphElement;
  private readonly balanceEl: HTMLDivElement;
  private readonly gridEl: HTMLDivElement;
  private readonly statusEl: HTMLParagraphElement;
  private openState = false;
  private shopKind: "sanctuary" | "archives" = "sanctuary";
  private currentGreeting =
    "Bramble: \"Warmth to your paws, little Kips. Bring Echo Shards—I keep curios found beneath old roots.\"";
  private lastSnapshot: WorldSnapshot | null = null;

  constructor(private readonly options: ShopOverlayOptions) {
    this.backdrop = document.createElement("div");
    this.backdrop.className = "echoes-modal-backdrop";
    this.backdrop.hidden = true;
    this.backdrop.dataset.testid = "sanctuary-shop-overlay";
    this.backdrop.style.zIndex = "50";

    this.modal = document.createElement("div");
    this.modal.className = "echoes-modal";
    this.modal.style.maxWidth = "660px";
    this.modal.style.width = "min(94vw, 660px)";
    this.modal.style.padding = "18px 22px";
    this.modal.style.maxHeight = "90vh";
    this.modal.style.overflowY = "auto";
    this.modal.style.borderColor = "rgba(245, 158, 11, 0.34)";
    this.modal.style.background =
      "linear-gradient(165deg, rgba(16, 26, 29, 0.97), rgba(10, 17, 21, 0.98))";

    const header = document.createElement("div");
    header.style.display = "flex";
    header.style.flexWrap = "wrap";
    header.style.alignItems = "center";
    header.style.justifyContent = "space-between";
    header.style.gap = "12px";
    header.style.marginBottom = "10px";

    const titleWrap = document.createElement("div");
    this.titleEl = document.createElement("h2");
    this.titleEl.className = "echoes-modal-title";
    this.titleEl.style.margin = "0";
    this.titleEl.style.color = "#fde68a";
    this.titleEl.textContent = "BRAMBLE'S SANCTUARY CURIOS";

    this.greetingEl = document.createElement("p");
    this.greetingEl.className = "echoes-modal-subtitle";
    this.greetingEl.style.margin = "4px 0 0";
    this.greetingEl.style.color = "#d6ece8";
    this.greetingEl.textContent = this.currentGreeting;

    titleWrap.append(this.titleEl, this.greetingEl);

    this.balanceEl = document.createElement("div");
    this.balanceEl.dataset.testid = "shop-shard-balance";
    this.balanceEl.style.padding = "7px 14px";
    this.balanceEl.style.borderRadius = "999px";
    this.balanceEl.style.border = "1px solid rgba(251, 191, 36, 0.45)";
    this.balanceEl.style.background = "rgba(120, 53, 15, 0.34)";
    this.balanceEl.style.color = "#fde68a";
    this.balanceEl.style.fontWeight = "600";
    this.balanceEl.style.fontSize = "13px";
    this.balanceEl.style.letterSpacing = "0.04em";
    this.balanceEl.style.whiteSpace = "nowrap";

    header.append(titleWrap, this.balanceEl);

    this.gridEl = document.createElement("div");
    this.gridEl.style.display = "grid";
    this.gridEl.style.gridTemplateColumns = "repeat(auto-fit, minmax(250px, 1fr))";
    this.gridEl.style.gap = "10px";
    this.gridEl.style.margin = "10px 0";

    const footer = document.createElement("div");
    footer.style.display = "flex";
    footer.style.flexWrap = "wrap";
    footer.style.alignItems = "center";
    footer.style.justifyContent = "space-between";
    footer.style.gap = "10px";
    footer.style.marginTop = "8px";

    this.statusEl = document.createElement("p");
    this.statusEl.style.margin = "0";
    this.statusEl.style.fontSize = "12px";
    this.statusEl.style.color = "#9ec4bf";
    this.statusEl.textContent =
      "Charms are shared across both Kips. Press Esc or Close to resume exploring.";

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "echoes-btn echoes-btn-secondary";
    closeBtn.dataset.testid = "shop-close-btn";
    closeBtn.textContent = "CLOSE COUNTER";
    closeBtn.addEventListener("click", () => this.options.onClose());

    footer.append(this.statusEl, closeBtn);
    this.modal.append(header, this.gridEl, footer);
    this.backdrop.append(this.modal);

    this.backdrop.addEventListener("click", (e) => {
      if (e.target === this.backdrop) {
        this.options.onClose();
      }
    });

    this.options.parent.append(this.backdrop);
  }

  isOpen(): boolean {
    return this.openState;
  }

  open(
    snapshot: WorldSnapshot | null,
    greeting?: string,
    shopKind: "sanctuary" | "archives" = "sanctuary"
  ): void {
    this.shopKind = shopKind;
    if (greeting) {
      this.currentGreeting = greeting;
    } else if (shopKind === "archives") {
      this.currentGreeting =
        "Nereid: \"Tides carry what stone forgets, small swimmers. Trade your Echo Shards before the Siphon turns.\"";
    } else {
      this.currentGreeting =
        "Bramble: \"Warmth to your paws, little Kips. Bring Echo Shards—I keep curios found beneath old roots.\"";
    }
    this.titleEl.textContent =
      shopKind === "archives"
        ? "THE ARCHIVE EXCHANGE — NEREID'S CURIOS"
        : "BRAMBLE'S SANCTUARY CURIOS";
    this.titleEl.style.color = shopKind === "archives" ? "#a5f3fc" : "#fde68a";
    this.modal.style.borderColor =
      shopKind === "archives" ? "rgba(56, 189, 248, 0.38)" : "rgba(245, 158, 11, 0.34)";
    this.openState = true;
    this.backdrop.hidden = false;
    this.render(snapshot, this.currentGreeting);
  }

  close(): void {
    this.openState = false;
    this.backdrop.hidden = true;
  }

  setStatusMessage(msg: string): void {
    this.statusEl.textContent = msg;
  }

  render(snapshot: WorldSnapshot | null, greeting?: string): void {
    if (snapshot) {
      this.lastSnapshot = snapshot;
    }
    if (greeting) {
      this.currentGreeting = greeting;
    }
    this.greetingEl.textContent = this.currentGreeting;

    const snap = this.lastSnapshot;
    const totalCollected = snap?.worldState?.collectedShards?.length ?? 0;
    const spentShards = snap?.shopState?.spentShards ?? 0;
    const availableShards =
      snap?.shopState?.availableShards ?? Math.max(0, totalCollected - spentShards);
    const purchasedIds = new Set(snap?.shopState?.purchasedIds ?? []);

    this.balanceEl.textContent = `Echo Shards: ${availableShards}`;

    this.gridEl.replaceChildren();
    const sorted = [...SANCTUARY_SHOP_CATALOG].sort((a, b) => {
      if (this.shopKind === "archives") {
        if (a.originShop !== b.originShop) {
          return a.originShop === "archives" ? -1 : 1;
        }
      } else if (a.originShop !== b.originShop) {
        return a.originShop === "sanctuary" ? -1 : 1;
      }
      return 0;
    });
    for (const item of sorted) {
      this.gridEl.append(
        this.createItemCard(item, availableShards, purchasedIds.has(item.id))
      );
    }
  }

  private createItemCard(
    item: ShopCharmItem,
    availableShards: number,
    owned: boolean
  ): HTMLDivElement {
    const card = document.createElement("div");
    card.dataset.testid = `shop-item-${item.id}`;
    card.style.display = "flex";
    card.style.flexDirection = "column";
    card.style.justifyContent = "space-between";
    card.style.gap = "8px";
    card.style.padding = "11px 13px";
    card.style.borderRadius = "12px";
    card.style.border = owned
      ? "1px solid rgba(94, 234, 212, 0.45)"
      : "1px solid rgba(148, 163, 184, 0.24)";
    card.style.background = owned
      ? "rgba(19, 78, 74, 0.26)"
      : "rgba(15, 25, 30, 0.78)";

    const topRow = document.createElement("div");
    topRow.style.display = "flex";
    topRow.style.justifyContent = "space-between";
    topRow.style.alignItems = "flex-start";
    topRow.style.gap = "8px";

    const nameBlock = document.createElement("div");
    const nameEl = document.createElement("div");
    nameEl.style.display = "flex";
    nameEl.style.alignItems = "center";
    nameEl.style.gap = "8px";
    nameEl.style.fontWeight = "700";
    nameEl.style.fontSize = "14px";
    nameEl.style.color = "#f8fafc";

    const badge = document.createElement("span");
    badge.style.display = "inline-block";
    badge.style.width = "10px";
    badge.style.height = "10px";
    badge.style.borderRadius = "999px";
    badge.style.background = item.iconColor;
    badge.style.boxShadow = `0 0 8px ${item.accentColor}`;

    const nameText = document.createElement("span");
    nameText.textContent = item.name;
    nameEl.append(badge, nameText);

    const taglineEl = document.createElement("div");
    taglineEl.style.fontSize = "11px";
    taglineEl.style.textTransform = "uppercase";
    taglineEl.style.letterSpacing = "0.06em";
    taglineEl.style.color = item.accentColor;
    taglineEl.style.marginTop = "2px";
    taglineEl.textContent = item.plannedNote;
    nameBlock.append(nameEl, taglineEl);

    const priceTag = document.createElement("span");
    priceTag.style.fontSize = "12px";
    priceTag.style.fontWeight = "600";
    priceTag.style.padding = "3px 9px";
    priceTag.style.borderRadius = "999px";
    priceTag.style.whiteSpace = "nowrap";
    if (owned) {
      priceTag.style.background = "rgba(20, 184, 166, 0.22)";
      priceTag.style.color = "#5eead4";
      priceTag.textContent = "OWNED";
    } else {
      priceTag.style.background = "rgba(245, 158, 11, 0.16)";
      priceTag.style.color = "#fde68a";
      priceTag.textContent = `${item.priceShards} ${item.priceShards === 1 ? "Shard" : "Shards"}`;
    }

    topRow.append(nameBlock, priceTag);

    const descEl = document.createElement("p");
    descEl.style.margin = "0";
    descEl.style.fontSize = "12.5px";
    descEl.style.lineHeight = "1.45";
    descEl.style.color = "#cbd5e1";
    descEl.textContent = item.description;

    const actionBtn = document.createElement("button");
    actionBtn.type = "button";
    actionBtn.className = owned ? "echoes-btn echoes-btn-secondary" : "echoes-btn";
    actionBtn.dataset.testid = `shop-buy-${item.id}`;
    actionBtn.style.width = "100%";
    actionBtn.style.padding = "8px 12px";
    actionBtn.style.fontSize = "12px";

    if (owned) {
      actionBtn.textContent = "CHAMBER EQUIPPED";
      actionBtn.disabled = true;
      actionBtn.style.opacity = "0.65";
    } else if (availableShards < item.priceShards) {
      const shortage = item.priceShards - availableShards;
      actionBtn.textContent = `NEED ${shortage} MORE ${shortage === 1 ? "SHARD" : "SHARDS"}`;
      actionBtn.disabled = true;
      actionBtn.style.opacity = "0.52";
    } else {
      actionBtn.textContent = `ACQUIRE CHARM (${item.priceShards} ${item.priceShards === 1 ? "SHARD" : "SHARDS"})`;
      actionBtn.addEventListener("click", () => {
        this.options.onPurchase(item.id);
      });
    }

    card.append(topRow, descEl, actionBtn);
    return card;
  }

  destroy(): void {
    this.backdrop.remove();
  }
}
