export type ShopCharmItem = {
  id: string;
  name: string;
  priceShards: number;
  iconColor: string;
  accentColor: string;
  category: "charm";
  originShop: "sanctuary" | "archives";
  plannedNote: string;
  description: string;
};

/**
 * Modular Curio Shop catalog built around the shared Echo Shard currency.
 * Purchases are shared per team across Bramble's Sanctuary Curios and Nereid's Archive Exchange.
 */
export const SANCTUARY_SHOP_CATALOG: ShopCharmItem[] = [
  {
    id: "charm_ember_pebble",
    name: "Emberbound Pebble",
    priceShards: 1,
    iconColor: "#f59e0b",
    accentColor: "#fde68a",
    category: "charm",
    originShop: "sanctuary",
    plannedNote: "Kip Charm • Planned Slot",
    description:
      "A warm hearthstone carried by Ash-Kip scouts. Hums softly near Sanctuary embers.",
  },
  {
    id: "charm_driftmoss_step",
    name: "Driftmoss Step",
    priceShards: 2,
    iconColor: "#34d399",
    accentColor: "#a7f3d0",
    category: "charm",
    originShop: "sanctuary",
    plannedNote: "Kip Charm • Planned Slot",
    description:
      "Supple root fibers woven from high canopy vines. Kept by nimble cavern climbers.",
  },
  {
    id: "charm_tideglass_drop",
    name: "Tideglass Echo",
    priceShards: 2,
    iconColor: "#22d3ee",
    accentColor: "#a5f3fc",
    category: "charm",
    originShop: "sanctuary",
    plannedNote: "Kip Charm • Planned Slot",
    description:
      "A clear cistern droplet sealed inside quartz. Frost-Kip travelers prize its calm chime.",
  },
  {
    id: "charm_resonant_seal",
    name: "Resonant Twin-Seal",
    priceShards: 3,
    iconColor: "#c084fc",
    accentColor: "#fde68a",
    category: "charm",
    originShop: "sanctuary",
    plannedNote: "Co-op Charm • Planned Slot",
    description:
      "Twin amber-and-cyan crest medallion said to answer synchronized Echoes in unison.",
  },
  {
    id: "charm_siphon_astrolabe",
    name: "Siphon Astrolabe",
    priceShards: 2,
    iconColor: "#38bdf8",
    accentColor: "#bae6fd",
    category: "charm",
    originShop: "archives",
    plannedNote: "Archive Reliquary • Planned Slot",
    description:
      "Brass celestial ring fished from the Rotating Stacks. Steadies footing amidst rising tides.",
  },
  {
    id: "charm_pearl_ink",
    name: "Abyssal Pearl-Ink",
    priceShards: 2,
    iconColor: "#a855f7",
    accentColor: "#e9d5ff",
    category: "charm",
    originShop: "archives",
    plannedNote: "Archive Reliquary • Planned Slot",
    description:
      "Luminescent script vials preserved under deep water. Marks forgotten margins cleanly.",
  },
  {
    id: "charm_deepwater_sigil",
    name: "Deepwater Archivist Sigil",
    priceShards: 3,
    iconColor: "#2dd4bf",
    accentColor: "#fde68a",
    category: "charm",
    originShop: "archives",
    plannedNote: "Co-op Archive Crest • Planned Slot",
    description:
      "An heirloom seal of the Drowned Library keepers, glowing brightest when two swim as one.",
  },
];

export function getShopCharmItem(itemId: string): ShopCharmItem | undefined {
  return SANCTUARY_SHOP_CATALOG.find((item) => item.id === itemId);
}
