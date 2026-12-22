import "./worldMap.css";
import {
  ASH_KIP_PORTRAIT_URL,
  FROST_KIP_PORTRAIT_URL,
} from "../animation/CharacterAssetManifests";
import {
  CARTO_REGIONS,
  CARTO_ROUTES,
  CARTO_SHOP_ALCOVE,
  UNDERGROUND_MASSIF_PATHS,
  WORLD_MAP_CANVAS,
  WORLD_MAP_REGIONS,
  type CartoBiomeKind,
  type WorldRegionId,
} from "../levels/WorldMapData";
import type { SyncedPlayerSnapshot, WorldSnapshot } from "../network/GameplaySync";

const BIOME_PALETTE: Record<
  CartoBiomeKind,
  { fill: string; fillAlt: string; stroke: string; line: string; glow: string }
> = {
  ruins: {
    fill: "#10232b",
    fillAlt: "#0a171d",
    stroke: "#467d8a",
    line: "#86cfd8",
    glow: "#5eead4",
  },
  sanctuary: {
    fill: "#172724",
    fillAlt: "#101b19",
    stroke: "#68987c",
    line: "#a8dfc0",
    glow: "#fbbf24",
  },
  passage: {
    fill: "#10202b",
    fillAlt: "#0a141d",
    stroke: "#487c96",
    line: "#7ec8de",
    glow: "#38bdf8",
  },
  canopy: {
    fill: "#1a132c",
    fillAlt: "#110b1f",
    stroke: "#8b5cf6",
    line: "#d8b4fe",
    glow: "#e879f9",
  },
  archives: {
    fill: "#0d233a",
    fillAlt: "#071525",
    stroke: "#38bdf8",
    line: "#93c5fd",
    glow: "#67e8f9",
  },
  shattered_canopy: {
    fill: "#22102c",
    fillAlt: "#14081d",
    stroke: "#c026d3",
    line: "#f472b6",
    glow: "#fb7185",
  },
  chasm: {
    fill: "#151f2b",
    fillAlt: "#0d141d",
    stroke: "#58799c",
    line: "#9abde0",
    glow: "#60a5fa",
  },
  nest: {
    fill: "#13282c",
    fillAlt: "#0b1a1d",
    stroke: "#4d9ca6",
    line: "#8de4ea",
    glow: "#67e8f9",
  },
  industrial: {
    fill: "#1a2026",
    fillAlt: "#101419",
    stroke: "#6b7c8a",
    line: "#a3b5c4",
    glow: "#f59e0b",
  },
  flooded: {
    fill: "#0d202e",
    fillAlt: "#08141f",
    stroke: "#3f7d9e",
    line: "#7dc3e8",
    glow: "#38bdf8",
  },
  shrine: {
    fill: "#1b212e",
    fillAlt: "#11151f",
    stroke: "#727ba6",
    line: "#b3bbe3",
    glow: "#a78bfa",
  },
  threshold: {
    fill: "#1e222b",
    fillAlt: "#13161e",
    stroke: "#857a6b",
    line: "#ccbba0",
    glow: "#fbbf24",
  },
  other_world: {
    fill: "#162933",
    fillAlt: "#0e1b24",
    stroke: "#6ba6b8",
    line: "#bcecf5",
    glow: "#67e8f9",
  },
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function regionIdForRoom(roomId: string, fallbackRegionId: string): WorldRegionId {
  if (roomId === "room_02_shop") {
    return "shelter";
  }
  for (const node of Object.values(WORLD_MAP_REGIONS)) {
    if (node.roomId === roomId) {
      return node.regionId;
    }
  }
  if (fallbackRegionId in WORLD_MAP_REGIONS) {
    return fallbackRegionId as WorldRegionId;
  }
  return "awakening";
}

function computePlayerMapCoords(
  player: SyncedPlayerSnapshot,
  snapshot: WorldSnapshot
): { x: number; y: number } {
  const activeRoomId = player.roomId ?? snapshot.roomId;
  if (activeRoomId === "room_02_shop") {
    const bounds = CARTO_SHOP_ALCOVE.mapBounds;
    const tx = clamp(player.x / CARTO_SHOP_ALCOVE.worldWidth, 0.12, 0.88);
    const ty = clamp(player.y / CARTO_SHOP_ALCOVE.worldHeight, 0.2, 0.85);
    return {
      x: bounds.x + tx * bounds.width,
      y: bounds.y + ty * bounds.height,
    };
  }
  const regionId = regionIdForRoom(activeRoomId, snapshot.regionId);
  const shape = CARTO_REGIONS[regionId];
  const tx = clamp(player.x / shape.worldWidth, 0.06, 0.94);
  const ty = clamp(player.y / shape.worldHeight, 0.16, 0.86);
  return {
    x: shape.mapBounds.x + tx * shape.mapBounds.width,
    y: shape.mapBounds.y + ty * shape.mapBounds.height,
  };
}

/**
 * Hand-crafted underground exploration World Map overlay inspired by classic
 * metroidvania cartography. Renders all 11 regions in their true underground
 * layout, keeping unexplored regions veiled in shadow & fog while charting
 * discovered geometry, real passages, and live Ash-Kip / Frost-Kip heads.
 */
export class WorldMapOverlay {
  private readonly backdrop: HTMLDivElement;
  private readonly viewportEl: HTMLDivElement;
  private readonly worldLayerEl: SVGGElement;
  private readonly routesLayerEl: SVGGElement;
  private readonly regionsLayerEl: SVGGElement;
  private readonly legendEl: HTMLDivElement;
  private readonly zoomBadgeEl: HTMLSpanElement;
  private readonly subtitleEl: HTMLParagraphElement;

  private readonly ashMarkerEl: SVGGElement;
  private readonly frostMarkerEl: SVGGElement;
  private readonly markerThreadEl: SVGLineElement;

  private visible = false;
  private lastStaticSignature = "";
  private knownDiscoveredRegions = new Set<string>(["awakening"]);
  private latestSnapshot: WorldSnapshot | null = null;

  // Pan & zoom camera inside 1640x820 cartography canvas
  private zoom = 1.0;
  private panX = WORLD_MAP_CANVAS.width * 0.5;
  private panY = WORLD_MAP_CANVAS.height * 0.5;

  private dragging = false;
  private dragStartClientX = 0;
  private dragStartClientY = 0;
  private dragStartPanX = 0;
  private dragStartPanY = 0;
  private activePinchDist: number | null = null;
  private pinchStartZoom = 1.0;

  constructor(onClose: () => void) {
    this.backdrop = document.createElement("div");
    this.backdrop.className = "echoes-map-backdrop";
    this.backdrop.hidden = true;
    this.backdrop.setAttribute("data-map-overlay", "true");

    const panel = document.createElement("section");
    panel.className = "echoes-map-panel";
    panel.innerHTML = `
      <span class="echoes-corner tl"></span>
      <span class="echoes-corner tr"></span>
      <span class="echoes-corner bl"></span>
      <span class="echoes-corner br"></span>
      <div class="echoes-map-header">
        <div>
          <h2 class="echoes-map-title">Echoes Below • Subterranean Atlas</h2>
          <p class="echoes-map-subtitle" data-map="subtitle">
            Charted chambers brighten as Ash-Kip & Frost-Kip descend. Unvisited caverns remain veiled in darkness.
          </p>
        </div>
        <div class="echoes-map-controls">
          <button type="button" class="echoes-map-tool-btn" data-map="zoom-out" title="Zoom Out">−</button>
          <span class="echoes-map-zoom-badge" data-map="zoom-label">100%</span>
          <button type="button" class="echoes-map-tool-btn" data-map="zoom-in" title="Zoom In">+</button>
          <button type="button" class="echoes-map-tool-btn" data-map="center" title="Center on Ash-Kip & Frost-Kip">Center Team</button>
          <button type="button" class="echoes-map-tool-btn" data-map="fit" title="View Entire Underground">Fit World</button>
          <button type="button" class="echoes-map-close-btn" data-map="close">Close (M)</button>
        </div>
      </div>
      <div class="echoes-map-viewport" data-map="viewport">
        <svg class="echoes-map-svg" viewBox="0 0 ${WORLD_MAP_CANVAS.width} ${WORLD_MAP_CANVAS.height}" preserveAspectRatio="xMidYMid meet" data-map="svg">
          <defs>
            <linearGradient id="map-bedrock-grad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#0b1a23" stop-opacity="0.98" />
              <stop offset="52%" stop-color="#071117" stop-opacity="0.99" />
              <stop offset="100%" stop-color="#04090d" stop-opacity="1" />
            </linearGradient>
            <pattern id="map-rock-grain" width="28" height="28" patternUnits="userSpaceOnUse">
              <path d="M2,8 L9,5 M16,22 L24,18 M6,24 L12,21" stroke="#366575" stroke-width="0.9" stroke-opacity="0.14" stroke-linecap="round" />
            </pattern>
            <linearGradient id="map-veiled-grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#060f15" stop-opacity="0.97" />
              <stop offset="50%" stop-color="#04090d" stop-opacity="0.99" />
              <stop offset="100%" stop-color="#071219" stop-opacity="0.96" />
            </linearGradient>
            <radialGradient id="map-fog-wisp" cx="46%" cy="44%" r="60%">
              <stop offset="0%" stop-color="#193440" stop-opacity="0.22" />
              <stop offset="70%" stop-color="#09151c" stop-opacity="0.12" />
              <stop offset="100%" stop-color="#03070b" stop-opacity="0" />
            </radialGradient>
            <radialGradient id="map-amber-aura" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="#fbbf24" stop-opacity="0.65" />
              <stop offset="55%" stop-color="#f59e0b" stop-opacity="0.22" />
              <stop offset="100%" stop-color="#f59e0b" stop-opacity="0" />
            </radialGradient>
            <radialGradient id="map-cyan-aura" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="#67e8f9" stop-opacity="0.65" />
              <stop offset="55%" stop-color="#38bdf8" stop-opacity="0.22" />
              <stop offset="100%" stop-color="#38bdf8" stop-opacity="0" />
            </radialGradient>
            <filter id="map-soft-glow" x="-35%" y="-35%" width="170%" height="170%">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <clipPath id="map-head-clip">
              <circle cx="0" cy="0" r="14.5" />
            </clipPath>
          </defs>
          <g data-map="camera-transform">
            <g data-map="backdrop-art"></g>
            <g data-map="routes"></g>
            <g data-map="regions"></g>
            <g data-map="markers">
              <line data-map="marker-thread" x1="0" y1="0" x2="0" y2="0" stroke="#67e8f9" stroke-width="1.5" stroke-dasharray="2 3" stroke-opacity="0.7" style="display:none;" />
              <g data-player-marker="ash_kip" class="map-player-marker">
                <circle cx="0" cy="0" r="26" fill="url(#map-amber-aura)" />
                <circle cx="0" cy="0" r="16.5" fill="#13100b" stroke="#fbbf24" stroke-width="2" />
                <image href="${escapeHtml(ASH_KIP_PORTRAIT_URL)}" x="-23" y="-14.5" width="46" height="46" clip-path="url(#map-head-clip)" preserveAspectRatio="xMidYMin slice" />
                <circle cx="0" cy="0" r="15.2" fill="none" stroke="#fde68a" stroke-width="1" stroke-opacity="0.75" />
                <rect x="-15" y="18" width="30" height="11" rx="3" fill="#081217" fill-opacity="0.88" stroke="#fbbf24" stroke-opacity="0.5" stroke-width="0.8" />
                <text x="0" y="26" text-anchor="middle" fill="#fde68a" font-size="7.5" font-weight="700" letter-spacing="0.06em">ASH</text>
              </g>
              <g data-player-marker="frost_kip" class="map-player-marker">
                <circle cx="0" cy="0" r="26" fill="url(#map-cyan-aura)" />
                <circle cx="0" cy="0" r="16.5" fill="#091319" stroke="#67e8f9" stroke-width="2" />
                <image href="${escapeHtml(FROST_KIP_PORTRAIT_URL)}" x="-23" y="-14.5" width="46" height="46" clip-path="url(#map-head-clip)" preserveAspectRatio="xMidYMin slice" />
                <circle cx="0" cy="0" r="15.2" fill="none" stroke="#bae6fd" stroke-width="1" stroke-opacity="0.75" />
                <rect x="-18" y="18" width="36" height="11" rx="3" fill="#081217" fill-opacity="0.88" stroke="#67e8f9" stroke-opacity="0.5" stroke-width="0.8" />
                <text x="0" y="26" text-anchor="middle" fill="#bae6fd" font-size="7.5" font-weight="700" letter-spacing="0.06em">FROST</text>
              </g>
            </g>
          </g>
        </svg>
        <div class="echoes-map-hint-pill">Drag to Pan • Scroll to Zoom</div>
      </div>
      <div class="echoes-map-legend" data-map="legend"></div>
    `;

    this.backdrop.appendChild(panel);
    document.body.appendChild(this.backdrop);

    this.viewportEl = panel.querySelector('[data-map="viewport"]') as HTMLDivElement;
    this.worldLayerEl = panel.querySelector('[data-map="camera-transform"]') as SVGGElement;
    this.routesLayerEl = panel.querySelector('[data-map="routes"]') as SVGGElement;
    this.regionsLayerEl = panel.querySelector('[data-map="regions"]') as SVGGElement;
    this.legendEl = panel.querySelector('[data-map="legend"]') as HTMLDivElement;
    this.zoomBadgeEl = panel.querySelector('[data-map="zoom-label"]') as HTMLSpanElement;
    this.subtitleEl = panel.querySelector('[data-map="subtitle"]') as HTMLParagraphElement;

    this.ashMarkerEl = panel.querySelector('[data-player-marker="ash_kip"]') as SVGGElement;
    this.frostMarkerEl = panel.querySelector('[data-player-marker="frost_kip"]') as SVGGElement;
    this.markerThreadEl = panel.querySelector('[data-map="marker-thread"]') as SVGLineElement;

    const backdropArtEl = panel.querySelector('[data-map="backdrop-art"]') as SVGGElement;
    backdropArtEl.innerHTML = this.buildBackdropDecorSvg();

    panel.querySelector('[data-map="close"]')?.addEventListener("click", onClose);
    panel.querySelector('[data-map="zoom-in"]')?.addEventListener("click", () => {
      this.adjustZoom(0.24);
    });
    panel.querySelector('[data-map="zoom-out"]')?.addEventListener("click", () => {
      this.adjustZoom(-0.24);
    });
    panel.querySelector('[data-map="center"]')?.addEventListener("click", () => {
      this.centerOnTeam(true);
    });
    panel.querySelector('[data-map="fit"]')?.addEventListener("click", () => {
      this.fitEntireWorld();
    });

    this.backdrop.addEventListener("click", (ev) => {
      if (ev.target === this.backdrop) {
        onClose();
      }
    });

    this.bindPanZoomControls();
    this.applyCameraTransform();
  }

  isOpen(): boolean {
    return this.visible;
  }

  setOpen(open: boolean, snapshot?: WorldSnapshot | null): void {
    const wasOpen = this.visible;
    this.visible = open;
    this.backdrop.hidden = !open;
    if (open && snapshot) {
      this.latestSnapshot = snapshot;
      this.render(snapshot);
      if (!wasOpen) {
        this.centerOnTeam(false);
      }
    }
  }

  render(snapshot: WorldSnapshot): void {
    this.latestSnapshot = snapshot;
    if (!this.visible) {
      // Keep track of known discovered regions silently so newly entered ones trigger reveal when opened
      for (const r of snapshot.worldState.discoveredRegions) {
        this.knownDiscoveredRegions.add(r);
      }
      return;
    }

    const ws = snapshot.worldState;
    const unlockedFlags = [
      ...ws.activatedLevers,
      ...ws.openedShortcuts,
      ...ws.unlockedPassages,
    ].sort();
    const sig = [
      snapshot.roomId,
      snapshot.regionId,
      [...ws.discoveredRegions].sort().join(","),
      [...ws.exploredTransitions].sort().join(","),
      [...ws.activatedShelters].sort().join(","),
      unlockedFlags.join(","),
    ].join("|");

    if (sig !== this.lastStaticSignature) {
      this.lastStaticSignature = sig;
      this.renderStaticWorld(snapshot);
    }
    this.updatePlayerMarkers(snapshot);
  }

  destroy(): void {
    this.backdrop.remove();
  }

  private buildBackdropDecorSvg(): string {
    const outer = UNDERGROUND_MASSIF_PATHS.outerBedrock;
    const massifSvg = `
      <g class="map-bedrock-massif">
        <clipPath id="map-massif-clip">
          <path d="${outer}" />
        </clipPath>
        <path d="${outer}" fill="#020508" stroke="#020508" stroke-width="18" stroke-linejoin="round" opacity="0.7" />
        <path d="${outer}" fill="url(#map-bedrock-grad)" stroke="#234350" stroke-width="2.4" stroke-linejoin="round" />
        <g clip-path="url(#map-massif-clip)">
          <rect x="0" y="0" width="${WORLD_MAP_CANVAS.width}" height="${WORLD_MAP_CANVAS.height}" fill="url(#map-rock-grain)" />
          <path d="${UNDERGROUND_MASSIF_PATHS.upperStrataSeam}" fill="none" stroke="#234554" stroke-width="1.2" stroke-opacity="0.34" stroke-dasharray="12 10" />
          <path d="${UNDERGROUND_MASSIF_PATHS.innerStrataSeamA}" fill="none" stroke="#1b3a47" stroke-width="1.3" stroke-opacity="0.38" />
          <path d="${UNDERGROUND_MASSIF_PATHS.innerStrataSeamB}" fill="none" stroke="#16303b" stroke-width="1.3" stroke-opacity="0.36" />
        </g>
        <path d="${outer}" fill="none" stroke="#3c6e80" stroke-width="1" stroke-opacity="0.4" stroke-linejoin="round" />
      </g>
    `;

    // Subtle compass rose anchored on bottom-left deep shelf
    const cx = 120;
    const cy = 656;
    const compass = `
      <g transform="translate(${cx},${cy})" opacity="0.42">
        <circle cx="0" cy="0" r="32" fill="none" stroke="#477c8c" stroke-width="1" stroke-dasharray="3 4" />
        <circle cx="0" cy="0" r="22" fill="none" stroke="#366270" stroke-width="0.9" />
        <polygon points="0,-30 4,-7 0,0 -4,-7" fill="#67e8f9" fill-opacity="0.78" />
        <polygon points="0,30 4,7 0,0 -4,7" fill="#3a6b78" />
        <polygon points="-30,0 -7,-4 0,0 -7,4" fill="#3a6b78" />
        <polygon points="30,0 7,-4 0,0 7,4" fill="#3a6b78" />
        <circle cx="0" cy="0" r="3" fill="#07131a" stroke="#67e8f9" stroke-width="1.2" />
      </g>
    `;

    // Subtle depth elevation tier watermarks along left rock edge
    const depthScale = `
      <g opacity="0.34" fill="#6d9ca9" font-size="10" letter-spacing="0.16em">
        <text x="58" y="182">UPPER CANOPY</text>
        <text x="58" y="344">SANCTUARY TIER</text>
        <text x="58" y="608">SUNKEN DEPTHS</text>
      </g>
    `;

    return `${massifSvg}${compass}${depthScale}`;
  }

  private renderStaticWorld(snapshot: WorldSnapshot): void {
    const ws = snapshot.worldState;
    const discovered = new Set(ws.discoveredRegions);
    const unlockedFlags = new Set([
      ...ws.activatedLevers,
      ...ws.openedShortcuts,
      ...ws.unlockedPassages,
    ]);
    const shelters = new Set(ws.activatedShelters);
    const exploredTransitions = new Set(ws.exploredTransitions);

    const newlyRevealed = new Set<string>();
    for (const r of discovered) {
      if (!this.knownDiscoveredRegions.has(r)) {
        newlyRevealed.add(r);
      }
      this.knownDiscoveredRegions.add(r);
    }

    // 1. Interconnected tunnels, shafts, drop routes & shortcuts
    const routeSvg: string[] = [];
    for (const route of CARTO_ROUTES) {
      const fromDisc = discovered.has(route.from);
      const toDisc = discovered.has(route.to);

      // Secret route remains hidden until traversed and both ends discovered
      if (route.secretTransitionKey) {
        if (!fromDisc || !toDisc || !exploredTransitions.has(route.secretTransitionKey)) {
          continue;
        }
      }

      const unlocked = !route.requiredFlag || unlockedFlags.has(route.requiredFlag);

      if (fromDisc && toDisc) {
        const strokeCol =
          route.kind === "secret"
            ? "#f59e0b"
            : unlocked
              ? "#5eead4"
              : "#f59e0b";
        const isClimb = route.kind === "vertical_shaft" || route.kind === "drop_down";
        routeSvg.push(
          `<path d="${route.pathD}" fill="none" stroke="#284b59" stroke-width="14" stroke-linecap="round" stroke-linejoin="round" />`,
          `<path d="${route.pathD}" fill="none" stroke="#08131a" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" />`,
          `<path d="${route.pathD}" fill="none" stroke="${strokeCol}" stroke-width="${
            unlocked ? 2.1 : 1.7
          }" stroke-dasharray="${
            unlocked ? (route.kind === "secret" ? "5 4" : isClimb ? "3 3" : "none") : "4 4"
          }" stroke-opacity="0.88" stroke-linecap="round" stroke-linejoin="round" />`
        );
        if (!unlocked) {
          routeSvg.push(
            `<polygon points="${route.gatePos.x},${route.gatePos.y - 5.5} ${route.gatePos.x + 5.5},${route.gatePos.y} ${route.gatePos.x},${route.gatePos.y + 5.5} ${route.gatePos.x - 5.5},${route.gatePos.y}" fill="#1a1207" stroke="#f59e0b" stroke-width="1.5" />`
          );
        }
      } else if (fromDisc || toDisc) {
        // Carved passage corridor fading into unexplored cave darkness
        routeSvg.push(
          `<path d="${route.pathD}" fill="none" stroke="#22404c" stroke-width="12" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.72" />`,
          `<path d="${route.pathD}" fill="none" stroke="#071016" stroke-width="8.5" stroke-linecap="round" stroke-linejoin="round" />`,
          `<path d="${route.pathD}" fill="none" stroke="${
            unlocked ? "#67e8f9" : "#64748b"
          }" stroke-width="1.8" stroke-dasharray="4 6" stroke-opacity="0.45" stroke-linecap="round" stroke-linejoin="round" />`
        );
      } else {
        // Faint unexcavated passage trace embedded inside bedrock massif
        routeSvg.push(
          `<path d="${route.pathD}" fill="none" stroke="#10212b" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.65" />`,
          `<path d="${route.pathD}" fill="none" stroke="#244350" stroke-width="1.2" stroke-dasharray="3 6" stroke-opacity="0.28" stroke-linecap="round" stroke-linejoin="round" />`
        );
      }
    }
    this.routesLayerEl.innerHTML = routeSvg.join("");

    // 2. All 12 Regions + Rootbound Curios shop alcove
    const regionSvg: string[] = [];
    for (const node of Object.values(WORLD_MAP_REGIONS)) {
      const shape = CARTO_REGIONS[node.regionId];
      const isDeferred = node.regionId === "drowned_archives" && snapshot.regionId !== "drowned_archives";
      const isDiscovered = !isDeferred && discovered.has(node.regionId);
      const isCurrent = snapshot.regionId === node.regionId;
      const isLitShelter = node.isShelter && shelters.has(node.regionId);
      const isRevealing = newlyRevealed.has(node.regionId);
      const pal = BIOME_PALETTE[shape.biome];

      const clipId = `clip-region-${node.regionId}`;

      if (!isDiscovered) {
        // Unexplored veiled cavern silhouette covered in shadow & fog (no interior geometry or label!)
        const b = shape.mapBounds;
        const fx = b.x + b.width * 0.5;
        const fy = b.y + b.height * 0.5;
        regionSvg.push(`
          <g class="map-region-group is-veiled" data-region="${node.regionId}">
            <clipPath id="${clipId}">
              <path d="${shape.silhouettePath}" />
            </clipPath>
            <path d="${shape.silhouettePath}" fill="url(#map-veiled-grad)" stroke="#386475" stroke-width="1.35" stroke-dasharray="4 5" stroke-opacity="0.44" />
            <g clip-path="url(#clipId)">
              <rect x="${b.x - 24}" y="${b.y - 24}" width="${b.width + 48}" height="${b.height + 48}" fill="url(#map-fog-wisp)" />
              <line x1="${fx - b.width * 0.28}" y1="${fy}" x2="${fx + b.width * 0.28}" y2="${fy}" stroke="#3e6e7d" stroke-width="1" stroke-opacity="0.14" stroke-dasharray="6 8" />
            </g>
            <path d="${shape.silhouettePath}" fill="none" stroke="#03070a" stroke-width="2.5" stroke-opacity="0.4" />
          </g>
        `);
        continue;
      }

      const groupClasses = [
        "map-region-group",
        "is-discovered",
        isCurrent ? "is-current" : "",
        isRevealing ? "is-newly-revealed" : "",
      ]
        .filter(Boolean)
        .join(" ");

      const borderStroke = isCurrent
        ? "#67e8f9"
        : isLitShelter
          ? "#fbbf24"
          : pal.stroke;

      const terrainSvg = shape.terrainRects
        .map(
          (tr) =>
            `<rect x="${tr.x}" y="${tr.y}" width="${tr.width}" height="${tr.height}" fill="#071015" fill-opacity="0.82" />`
        )
        .join("");

      const waterSvg = shape.waterRects
        .map(
          (w) =>
            `<rect x="${w.x}" y="${w.y}" width="${w.width}" height="${w.height}" fill="#165a73" fill-opacity="0.58" />` +
            `<line x1="${w.x}" y1="${w.y}" x2="${w.x + w.width}" y2="${w.y}" stroke="#5eead4" stroke-width="1" stroke-opacity="0.6" />`
        )
        .join("");

      const interiorSvg = shape.interiorPaths
        .map(
          (p) =>
            `<path d="${p}" fill="none" stroke="${pal.line}" stroke-width="1.25" stroke-opacity="0.56" stroke-linecap="round" />`
        )
        .join("");

      const shaftsSvg = shape.shaftMarkers
        .map((sh) => {
          const rungs: string[] = [];
          for (let ry = sh.y1 + 4; ry <= sh.y2 - 3; ry += 5.5) {
            rungs.push(
              `<line x1="${(sh.x - 3.2).toFixed(1)}" y1="${ry.toFixed(1)}" x2="${(sh.x + 3.2).toFixed(1)}" y2="${ry.toFixed(1)}" stroke="${pal.line}" stroke-width="1" stroke-opacity="0.62" />`
            );
          }
          return `<line x1="${sh.x}" y1="${sh.y1}" x2="${sh.x}" y2="${sh.y2}" stroke="${pal.line}" stroke-width="1.1" stroke-opacity="0.58" />${rungs.join("")}`;
        })
        .join("");

      const landmarkSvg = shape.landmarkPos
        ? this.buildLandmarkGlyph(
            shape.landmarkPos.x,
            shape.landmarkPos.y,
            shape.landmarkPos.kind,
            isLitShelter
          )
        : "";

      const b = shape.mapBounds;
      const revealRing = isRevealing
        ? `<circle class="map-region-reveal-ring" cx="${b.x + b.width * 0.5}" cy="${b.y + b.height * 0.5}" r="${Math.max(b.width, b.height) * 0.45}" fill="none" stroke="#67e8f9" stroke-width="2.5" />`
        : "";

      const currentAura = isCurrent
        ? `<path class="map-current-aura" d="${shape.silhouettePath}" fill="none" stroke="#67e8f9" stroke-width="5.5" stroke-opacity="0.38" filter="url(#map-soft-glow)" />`
        : "";

      const shopSvg =
        node.regionId === "shelter"
          ? this.buildShopAlcoveSvg(snapshot.roomId === "room_02_shop")
          : "";

      const titleBadgeText = `${String(node.order).padStart(2, "0")} • ${node.shortTitle}`;

      regionSvg.push(`
        <g class="${groupClasses}" data-region="${node.regionId}">
          <clipPath id="${clipId}">
            <path d="${shape.silhouettePath}" />
          </clipPath>
          ${currentAura}
          <path d="${shape.silhouettePath}" fill="${pal.fill}" stroke="#03070a" stroke-width="3.5" />
          <g clip-path="url(#${clipId})">
            <path d="${shape.silhouettePath}" fill="${pal.fillAlt}" fill-opacity="0.32" transform="translate(0, 8)" />
            ${waterSvg}
            ${terrainSvg}
            ${interiorSvg}
            ${shaftsSvg}
          </g>
          <path d="${shape.silhouettePath}" fill="none" stroke="${borderStroke}" stroke-width="${
            isCurrent ? 2.4 : 1.5
          }" stroke-linejoin="round" />
          ${landmarkSvg}
          ${revealRing}
          ${shopSvg}
          <g transform="translate(${shape.labelPos.x},${shape.labelPos.y})">
            <rect x="-76" y="-11" width="152" height="19" rx="3" fill="#040b10" fill-opacity="0.82" stroke="${
              isCurrent ? "#67e8f9" : "#2f5763"
            }" stroke-opacity="${isCurrent ? 0.72 : 0.42}" stroke-width="0.9" />
            <text x="0" y="2" text-anchor="middle" fill="${
              isCurrent ? "#ffffff" : "#d8eff2"
            }" font-family="Georgia, serif" font-size="10.5" font-weight="600" letter-spacing="0.04em">${escapeHtml(titleBadgeText)}</text>
          </g>
        </g>
      `);
    }

    this.regionsLayerEl.innerHTML = regionSvg.join("");

    this.subtitleEl.textContent = `Current Location: ${snapshot.roomTitle} — Drag to explore cavern routes and track Ash-Kip & Frost-Kip.`;

    const shortcutsOpenCount = ws.openedShortcuts.length + ws.activatedLevers.length;
    this.legendEl.innerHTML = `
      <div class="echoes-map-legend-items">
        <span class="echoes-map-legend-item">
          <img src="${escapeHtml(ASH_KIP_PORTRAIT_URL)}" class="echoes-map-head-icon ash" alt="Ash-Kip" />
          <span>Ash-Kip</span>
        </span>
        <span class="echoes-map-legend-item">
          <img src="${escapeHtml(FROST_KIP_PORTRAIT_URL)}" class="echoes-map-head-icon frost" alt="Frost-Kip" />
          <span>Frost-Kip</span>
        </span>
        <span class="echoes-map-legend-item">
          <span class="echoes-map-swatch" style="background:#133a44;border:1.5px solid #67e8f9;"></span>
          <span>Charted (${Array.from(discovered).filter((r) => r !== "drowned_archives").length}/${Object.keys(WORLD_MAP_REGIONS).length - 1})</span>
        </span>
        <span class="echoes-map-legend-item">
          <span class="echoes-map-swatch" style="background:#050c10;border:1px dashed #3b606e;"></span>
          <span>Unexplored Cavern</span>
        </span>
        <span class="echoes-map-legend-item">
          <span style="color:#fbbf24;font-weight:700;">◆</span>
          <span>Shelter / Locked Gate (${shortcutsOpenCount} Open)</span>
        </span>
        <span class="echoes-map-legend-item">
          <span style="color:#5eead4;font-weight:700;">━━</span>
          <span>Open Passage</span>
        </span>
      </div>
      <span style="color:#7aa6b2;font-size:11px;">Progress persists automatically</span>
    `;
  }

  private buildLandmarkGlyph(
    x: number,
    y: number,
    kind: "hearth" | "shrine" | "nest" | "gate",
    lit: boolean
  ): string {
    if (kind === "hearth") {
      const col = lit ? "#fbbf24" : "#5eead4";
      return `<g transform="translate(${x},${y})"><polygon points="0,-6 4,0 0,6 -4,0" fill="${col}" fill-opacity="0.9" /><circle cx="0" cy="0" r="8" fill="${col}" fill-opacity="0.16" /></g>`;
    }
    if (kind === "nest") {
      return `<circle cx="${x}" cy="${y}" r="4.5" fill="#67e8f9" fill-opacity="0.8" />`;
    }
    if (kind === "gate") {
      return `<rect x="${x - 4}" y="${y - 6}" width="8" height="12" rx="3" fill="none" stroke="#a5f3fc" stroke-width="1.3" />`;
    }
    return `<polygon points="${x},${y - 5} ${x + 4},${y + 3} ${x - 4},${y + 3}" fill="none" stroke="#c4b5fd" stroke-width="1.2" />`;
  }

  private buildShopAlcoveSvg(isInShop: boolean): string {
    const a = CARTO_SHOP_ALCOVE;
    const stroke = isInShop ? "#fbbf24" : "#68987c";
    const terrain = a.terrainRects
      .map(
        (tr) =>
          `<rect x="${tr.x}" y="${tr.y}" width="${tr.width}" height="${tr.height}" fill="#081214" fill-opacity="0.82" />`
      )
      .join("");
    return `
      <g class="map-shop-alcove">
        <path d="${a.connectorPath}" stroke="#284b59" stroke-width="12" stroke-linecap="round" />
        <path d="${a.connectorPath}" stroke="#08131a" stroke-width="8" stroke-linecap="round" />
        <path d="${a.connectorPath}" stroke="#5eead4" stroke-width="2" stroke-opacity="0.82" />
        <path d="${a.silhouettePath}" fill="#1a2722" stroke="${stroke}" stroke-width="${
          isInShop ? 2 : 1.35
        }" stroke-linejoin="round" />
        ${terrain}
        ${a.interiorPaths
          .map(
            (p) =>
              `<path d="${p}" stroke="#d6c59c" stroke-width="1.15" stroke-opacity="0.62" />`
          )
          .join("")}
        <text x="518" y="202" text-anchor="middle" fill="#e5d5ad" font-family="Georgia, serif" font-size="9.5" font-weight="600">Curio Shop</text>
      </g>
    `;
  }

  private updatePlayerMarkers(snapshot: WorldSnapshot): void {
    const pAsh = snapshot.players.find((p) => p.characterId === "character_a") ?? snapshot.players[0];
    const pFrost = snapshot.players.find((p) => p.characterId === "character_b") ?? snapshot.players[1];

    const rawAsh = pAsh ? computePlayerMapCoords(pAsh, snapshot) : null;
    const rawFrost = pFrost ? computePlayerMapCoords(pFrost, snapshot) : null;

    if (!rawAsh) {
      this.ashMarkerEl.style.display = "none";
    }
    if (!rawFrost) {
      this.frostMarkerEl.style.display = "none";
    }

    let ashPos = rawAsh ? { ...rawAsh } : null;
    let frostPos = rawFrost ? { ...rawFrost } : null;

    if (ashPos && frostPos) {
      const dist = Math.hypot(ashPos.x - frostPos.x, ashPos.y - frostPos.y);
      if (dist < 28) {
        // Side-by-side non-overlapping pair when standing together
        const midX = (ashPos.x + frostPos.x) * 0.5;
        const midY = (ashPos.y + frostPos.y) * 0.5;
        ashPos = { x: midX - 16, y: midY };
        frostPos = { x: midX + 16, y: midY };
      }
      this.markerThreadEl.style.display = "inline";
      this.markerThreadEl.setAttribute("x1", ashPos.x.toFixed(1));
      this.markerThreadEl.setAttribute("y1", ashPos.y.toFixed(1));
      this.markerThreadEl.setAttribute("x2", frostPos.x.toFixed(1));
      this.markerThreadEl.setAttribute("y2", frostPos.y.toFixed(1));
    } else {
      this.markerThreadEl.style.display = "none";
    }

    if (ashPos) {
      this.ashMarkerEl.style.display = "inline";
      this.ashMarkerEl.style.opacity = pAsh && !pAsh.connected ? "0.52" : "1";
      this.ashMarkerEl.setAttribute(
        "transform",
        `translate(${ashPos.x.toFixed(1)}, ${ashPos.y.toFixed(1)})`
      );
    }

    if (frostPos) {
      this.frostMarkerEl.style.display = "inline";
      this.frostMarkerEl.style.opacity = pFrost && !pFrost.connected ? "0.52" : "1";
      this.frostMarkerEl.setAttribute(
        "transform",
        `translate(${frostPos.x.toFixed(1)}, ${frostPos.y.toFixed(1)})`
      );
    }
  }

  private bindPanZoomControls(): void {
    this.viewportEl.addEventListener(
      "wheel",
      (ev) => {
        ev.preventDefault();
        const rect = this.viewportEl.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) {
          return;
        }
        const factor = ev.deltaY < 0 ? 1.14 : 0.88;
        const nextZoom = clamp(this.zoom * factor, 0.72, 3.2);
        if (Math.abs(nextZoom - this.zoom) < 0.001) {
          return;
        }

        // Convert cursor through exact xMidYMid-meet SVG scale & offset so zooming anchors accurately at any aspect ratio
        const viewW = WORLD_MAP_CANVAS.width;
        const viewH = WORLD_MAP_CANVAS.height;
        const scale = Math.max(0.01, Math.min(rect.width / viewW, rect.height / viewH));
        const offsetX = rect.left + (rect.width - viewW * scale) * 0.5;
        const offsetY = rect.top + (rect.height - viewH * scale) * 0.5;
        const cursorSvgX = (ev.clientX - offsetX) / scale;
        const cursorSvgY = (ev.clientY - offsetY) / scale;

        const worldX = this.panX + (cursorSvgX - viewW * 0.5) / this.zoom;
        const worldY = this.panY + (cursorSvgY - viewH * 0.5) / this.zoom;

        this.zoom = nextZoom;
        this.panX = worldX - (cursorSvgX - viewW * 0.5) / this.zoom;
        this.panY = worldY - (cursorSvgY - viewH * 0.5) / this.zoom;
        this.clampPan();
        this.applyCameraTransform();
      },
      { passive: false }
    );

    this.viewportEl.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0) {
        return;
      }
      this.dragging = true;
      this.viewportEl.classList.add("is-dragging");
      this.dragStartClientX = ev.clientX;
      this.dragStartClientY = ev.clientY;
      this.dragStartPanX = this.panX;
      this.dragStartPanY = this.panY;
      this.viewportEl.setPointerCapture(ev.pointerId);
    });

    this.viewportEl.addEventListener("pointermove", (ev) => {
      if (!this.dragging) {
        return;
      }
      const rect = this.viewportEl.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return;
      }
      const scale = Math.min(
        rect.width / WORLD_MAP_CANVAS.width,
        rect.height / WORLD_MAP_CANVAS.height
      );
      const dxWorld = (ev.clientX - this.dragStartClientX) / (Math.max(0.1, scale) * this.zoom);
      const dyWorld = (ev.clientY - this.dragStartClientY) / (Math.max(0.1, scale) * this.zoom);
      this.panX = this.dragStartPanX - dxWorld;
      this.panY = this.dragStartPanY - dyWorld;
      this.clampPan();
      this.applyCameraTransform();
    });

    const endDrag = () => {
      this.dragging = false;
      this.viewportEl.classList.remove("is-dragging");
    };
    this.viewportEl.addEventListener("pointerup", endDrag);
    this.viewportEl.addEventListener("pointercancel", endDrag);

    // Two-finger pinch zoom for touchscreens
    this.viewportEl.addEventListener(
      "touchstart",
      (ev) => {
        if (ev.touches.length === 2) {
          this.dragging = false;
          this.activePinchDist = Math.hypot(
            ev.touches[0].clientX - ev.touches[1].clientX,
            ev.touches[0].clientY - ev.touches[1].clientY
          );
          this.pinchStartZoom = this.zoom;
        }
      },
      { passive: true }
    );
    this.viewportEl.addEventListener(
      "touchmove",
      (ev) => {
        if (ev.touches.length === 2 && this.activePinchDist && this.activePinchDist > 10) {
          const dist = Math.hypot(
            ev.touches[0].clientX - ev.touches[1].clientX,
            ev.touches[0].clientY - ev.touches[1].clientY
          );
          this.zoom = clamp(this.pinchStartZoom * (dist / this.activePinchDist), 0.72, 3.2);
          this.clampPan();
          this.applyCameraTransform();
        }
      },
      { passive: true }
    );
    this.viewportEl.addEventListener("touchend", () => {
      this.activePinchDist = null;
    });
  }

  private adjustZoom(delta: number): void {
    this.zoom = clamp(this.zoom + delta, 0.72, 3.2);
    this.clampPan();
    this.applyCameraTransform();
  }

  private centerOnTeam(preferTightZoom: boolean): void {
    const snap = this.latestSnapshot;
    if (!snap) {
      this.fitEntireWorld();
      return;
    }
    const pts = snap.players.map((p) => computePlayerMapCoords(p, snap));
    const avgX = pts.reduce((s, p) => s + p.x, 0) / Math.max(1, pts.length);
    const avgY = pts.reduce((s, p) => s + p.y, 0) / Math.max(1, pts.length);
    const compactScreen = typeof window !== "undefined" && window.innerWidth < 720;
    this.zoom = preferTightZoom ? (compactScreen ? 2.1 : 2.0) : compactScreen ? 1.85 : 1.7;
    this.panX = avgX;
    this.panY = avgY;
    this.clampPan();
    this.applyCameraTransform();
  }

  private fitEntireWorld(): void {
    this.zoom = 0.96;
    this.panX = WORLD_MAP_CANVAS.width * 0.5;
    this.panY = WORLD_MAP_CANVAS.height * 0.5;
    this.clampPan();
    this.applyCameraTransform();
  }

  private clampPan(): void {
    this.panX = clamp(this.panX, 160, WORLD_MAP_CANVAS.width - 160);
    this.panY = clamp(this.panY, 100, WORLD_MAP_CANVAS.height - 100);
  }

  private applyCameraTransform(): void {
    const cx = WORLD_MAP_CANVAS.width * 0.5;
    const cy = WORLD_MAP_CANVAS.height * 0.5;
    this.worldLayerEl.setAttribute(
      "transform",
      `translate(${cx}, ${cy}) scale(${this.zoom.toFixed(3)}) translate(${(-this.panX).toFixed(1)}, ${(-this.panY).toFixed(1)})`
    );
    this.zoomBadgeEl.textContent = `${Math.round(this.zoom * 100)}%`;
  }
}
