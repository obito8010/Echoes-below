import { WORLD_MAP_REGIONS, type WorldRegionId } from "./WorldMapData";

const STORAGE_KEY = "echoes_below_world_discovery_v1";

export type SavedWorldDiscovery = {
  discoveredRegions: string[];
  exploredTransitions: string[];
  activatedShelters: string[];
};

const VALID_REGION_IDS = new Set<string>(Object.keys(WORLD_MAP_REGIONS));

function filterStrings(list: unknown, validator?: (v: string) => boolean): string[] {
  if (!Array.isArray(list)) {
    return [];
  }
  const unique = new Set<string>();
  for (const item of list) {
    if (typeof item === "string" && (!validator || validator(item))) {
      unique.add(item);
    }
  }
  return Array.from(unique);
}

/**
 * Persists charted world regions, traversed routes, and lit shelters
 * across browser sessions for both Local 2P and Online Co-op.
 */
export const WorldDiscoveryStorage = {
  load(): SavedWorldDiscovery {
    const empty: SavedWorldDiscovery = {
      discoveredRegions: [],
      exploredTransitions: [],
      activatedShelters: [],
    };
    try {
      if (typeof window === "undefined" || !window.localStorage) {
        return empty;
      }
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return empty;
      }
      const parsed = JSON.parse(raw) as Partial<SavedWorldDiscovery>;
      return {
        discoveredRegions: filterStrings(parsed.discoveredRegions, (id) =>
          VALID_REGION_IDS.has(id)
        ),
        exploredTransitions: filterStrings(
          parsed.exploredTransitions,
          (key) => key.includes(":") && key.length < 120
        ),
        activatedShelters: filterStrings(parsed.activatedShelters, (id) =>
          Boolean(WORLD_MAP_REGIONS[id as WorldRegionId]?.isShelter)
        ),
      };
    } catch {
      return empty;
    }
  },

  hasSavedProgress(): boolean {
    const saved = this.load();
    return (
      saved.discoveredRegions.some((r) => r !== "awakening") ||
      saved.exploredTransitions.length > 0 ||
      saved.activatedShelters.length > 0
    );
  },

  mergeAndSave(next: SavedWorldDiscovery): SavedWorldDiscovery {
    const prev = this.load();
    const merged: SavedWorldDiscovery = {
      discoveredRegions: Array.from(
        new Set([
          ...prev.discoveredRegions,
          ...filterStrings(next.discoveredRegions, (id) => VALID_REGION_IDS.has(id)),
        ])
      ),
      exploredTransitions: Array.from(
        new Set([
          ...prev.exploredTransitions,
          ...filterStrings(
            next.exploredTransitions,
            (key) => key.includes(":") && key.length < 120
          ),
        ])
      ),
      activatedShelters: Array.from(
        new Set([
          ...prev.activatedShelters,
          ...filterStrings(next.activatedShelters, (id) =>
            Boolean(WORLD_MAP_REGIONS[id as WorldRegionId]?.isShelter)
          ),
        ])
      ),
    };
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
      }
    } catch {
      // Ignore private-mode storage quota failures
    }
    return merged;
  },
};
