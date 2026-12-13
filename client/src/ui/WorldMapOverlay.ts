import {
  WORLD_MAP_EDGES,
  WORLD_MAP_REGIONS,
  type WorldRegionId,
} from "../levels/WorldMapData";
import type { WorldSnapshot } from "../network/GameplaySync";

const CELL_W = 54;
const CELL_H = 54;
const PAD_X = 36;
const PAD_Y = 34;

/**
 * Minimal, atmospheric World Map overlay rendered strictly from server-authoritative
 * or verified local worldState discovery flags. Unvisited regions are never revealed.
 */
export class WorldMapOverlay {
  private readonly backdrop: HTMLDivElement;
  private readonly svgEl: SVGSVGElement;
  private readonly legendEl: HTMLDivElement;
  private visible = false;

  constructor(onClose: () => void) {
    this.backdrop = document.createElement("div");
    this.backdrop.className = "echoes-modal-backdrop";
    this.backdrop.hidden = true;
    this.backdrop.style.pointerEvents = "auto";
    this.backdrop.style.zIndex = "35";

    const panel = document.createElement("section");
    panel.className = "echoes-modal";
    panel.style.maxWidth = "780px";
    panel.style.width = "min(92vw, 780px)";

    panel.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:10px;">
        <div>
          <h2 class="echoes-modal-title" style="margin:0;">Discovered World Map</h2>
          <p class="echoes-modal-subtitle" style="margin:4px 0 0;">
            Regions chart as Ash-Kip & Frost-Kip explore them together. Unexplored passages remain veiled.
          </p>
        </div>
        <button type="button" class="echoes-btn echoes-btn-secondary" data-map="close">Close (M)</button>
      </div>
      <div style="background:rgba(4,10,14,0.92);border:1px solid rgba(72,134,146,0.32);border-radius:4px;padding:12px;overflow:auto;">
        <svg viewBox="0 0 980 340" style="width:100%;height:auto;display:block;" data-map="svg"></svg>
      </div>
      <div style="display:flex;gap:16px;flex-wrap:wrap;margin-top:12px;font-size:12px;color:#9cc2c9;" data-map="legend"></div>
    `;

    this.backdrop.appendChild(panel);
    document.body.appendChild(this.backdrop);

    this.svgEl = panel.querySelector('[data-map="svg"]') as SVGSVGElement;
    this.legendEl = panel.querySelector('[data-map="legend"]') as HTMLDivElement;

    panel.querySelector('[data-map="close"]')?.addEventListener("click", onClose);
    this.backdrop.addEventListener("click", (ev) => {
      if (ev.target === this.backdrop) {
        onClose();
      }
    });
  }

  isOpen(): boolean {
    return this.visible;
  }

  setOpen(open: boolean, snapshot?: WorldSnapshot | null): void {
    this.visible = open;
    this.backdrop.hidden = !open;
    if (open && snapshot) {
      this.render(snapshot);
    }
  }

  render(snapshot: WorldSnapshot): void {
    if (!this.visible) {
      return;
    }

    const ws = snapshot.worldState;
    const discovered = new Set(ws.discoveredRegions);
    const unlockedFlags = new Set([
      ...ws.activatedLevers,
      ...ws.openedShortcuts,
      ...ws.unlockedPassages,
    ]);
    const shelters = new Set(ws.activatedShelters);
    const exploredTransitions = new Set(ws.exploredTransitions);

    const centerOf = (id: WorldRegionId) => {
      const r = WORLD_MAP_REGIONS[id];
      return {
        x: PAD_X + (r.gridX + r.cols * 0.5) * CELL_W,
        y: PAD_Y + (r.gridY + r.rows * 0.5) * CELL_H,
      };
    };

    const parts: string[] = [];

    // 1. Connections attached to at least one discovered region
    for (const edge of WORLD_MAP_EDGES) {
      const fromDisc = discovered.has(edge.from);
      const toDisc = discovered.has(edge.to);
      if (!fromDisc && !toDisc) {
        continue;
      }

      // Never spoil hidden secret transitions until actually traversed by the team
      if (edge.secretTransitionKey) {
        if (!fromDisc || !toDisc || !exploredTransitions.has(edge.secretTransitionKey)) {
          continue;
        }
      }

      const a = centerOf(edge.from);
      const b = centerOf(edge.to);
      const unlocked = !edge.requiredFlag || unlockedFlags.has(edge.requiredFlag);

      if (fromDisc && toDisc) {
        parts.push(
          `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${
            unlocked ? "#5eead4" : "#f59e0b"
          }" stroke-width="${unlocked ? 3 : 2}" stroke-dasharray="${
            unlocked ? "none" : "5 4"
          }" stroke-opacity="0.82" />`
        );
      } else {
        // Unexplored stub pointing slightly out of the discovered side without showing destination
        const known = fromDisc ? a : b;
        const unknown = fromDisc ? b : a;
        const dx = unknown.x - known.x;
        const dy = unknown.y - known.y;
        const len = Math.max(1, Math.hypot(dx, dy));
        const sx = known.x + (dx / len) * 52;
        const sy = known.y + (dy / len) * 52;
        parts.push(
          `<line x1="${known.x}" y1="${known.y}" x2="${sx}" y2="${sy}" stroke="${
            unlocked ? "#67e8f9" : "#64748b"
          }" stroke-width="2" stroke-dasharray="4 4" stroke-opacity="0.65" />` +
            `<circle cx="${sx}" cy="${sy}" r="4" fill="#0d1e26" stroke="${
              unlocked ? "#67e8f9" : "#64748b"
            }" stroke-width="1.5" />`
        );
      }
    }

    // 2. Discovered region blocks ONLY
    for (const node of Object.values(WORLD_MAP_REGIONS)) {
      if (!discovered.has(node.regionId)) {
        continue;
      }

      const rx = PAD_X + node.gridX * CELL_W + 4;
      const ry = PAD_Y + node.gridY * CELL_H + 4;
      const rw = node.cols * CELL_W - 8;
      const rh = node.rows * CELL_H - 8;
      const isCurrent = snapshot.regionId === node.regionId;
      const isLitShelter = node.isShelter && shelters.has(node.regionId);

      const fill = isCurrent
        ? "#133a44"
        : node.isShelter
          ? "#1e2724"
          : "#0e2129";
      const stroke = isCurrent
        ? "#67e8f9"
        : isLitShelter
          ? "#fbbf24"
          : "#3b6e78";

      parts.push(
        `<rect x="${rx}" y="${ry}" width="${rw}" height="${rh}" rx="5" fill="${fill}" stroke="${stroke}" stroke-width="${
          isCurrent ? 2.5 : 1.5
        }" />`
      );

      parts.push(
        `<text x="${rx + rw / 2}" y="${ry + rh / 2 + 4}" text-anchor="middle" fill="#e6f7f9" font-size="11" font-weight="600">${node.shortTitle}</text>`
      );

      if (isCurrent) {
        parts.push(
          `<circle cx="${rx + 12}" cy="${ry + 12}" r="4.5" fill="#67e8f9" />`
        );
      }
      if (isLitShelter) {
        parts.push(
          `<circle cx="${rx + rw - 12}" cy="${ry + 12}" r="4.5" fill="#fbbf24" />`
        );
      }
    }

    this.svgEl.innerHTML = parts.join("");

    const shortcutsOpenCount = ws.openedShortcuts.length + ws.activatedLevers.length;
    this.legendEl.innerHTML = `
      <span><strong style="color:#67e8f9;">●</strong> Current Region (${snapshot.roomTitle})</span>
      <span><strong style="color:#fbbf24;">●</strong> Lit Shelter (${ws.activatedShelters.length})</span>
      <span><strong style="color:#5eead4;">—</strong> Open Route (${shortcutsOpenCount} Mechanisms)</span>
      <span><strong>--○</strong> Unexplored Passage (${discovered.size}/11 Regions Discovered)</span>
    `;
  }

  destroy(): void {
    this.backdrop.remove();
  }
}
