export type ServerShopItem = {
  id: string;
  name: string;
  priceShards: number;
};

export const SERVER_SANCTUARY_SHOP_ITEMS: ServerShopItem[] = [
  { id: "charm_ember_pebble", name: "Emberbound Pebble", priceShards: 1 },
  { id: "charm_driftmoss_step", name: "Driftmoss Step", priceShards: 2 },
  { id: "charm_tideglass_drop", name: "Tideglass Echo", priceShards: 2 },
  { id: "charm_resonant_seal", name: "Resonant Twin-Seal", priceShards: 3 },
  { id: "charm_siphon_astrolabe", name: "Siphon Astrolabe", priceShards: 2 },
  { id: "charm_pearl_ink", name: "Abyssal Pearl-Ink", priceShards: 2 },
  { id: "charm_deepwater_sigil", name: "Deepwater Archivist Sigil", priceShards: 3 },
];

export function findServerShopItem(itemId: string): ServerShopItem | undefined {
  return SERVER_SANCTUARY_SHOP_ITEMS.find((i) => i.id === itemId);
}
