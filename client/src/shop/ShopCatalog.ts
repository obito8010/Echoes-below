export type ShopItemCategory = "weapon_style" | "upgrade" | "vitality";

export type ShopCharmItem = {
  id: string;
  name: string;
  priceShards: number;
  iconColor: string;
  accentColor: string;
  iconUrl: string;
  textureKey: string;
  category: ShopItemCategory;
  originShop: "sanctuary" | "archives";
  tagline: string;
  description: string;
};

/**
 * Rootbound Curios catalog built around the shared Echo Shard currency.
 * Sword & Dagger are selectable alternative combat styles (non-stackable).
 */
export const SANCTUARY_SHOP_CATALOG: ShopCharmItem[] = [
  {
    id: "echo_sword",
    name: "ECHO SWORD",
    priceShards: 35,
    iconColor: "#38bdf8",
    accentColor: "#bae6fd",
    iconUrl: "assets/shop/item_echo_sword.png",
    textureKey: "shop_item_echo_sword",
    category: "weapon_style",
    originShop: "sanctuary",
    tagline: "Melee Combat Style • Heavy Cleave",
    description:
      "Unlocks a stronger melee combat style. Broad Echo cleaves strike harder and reach further.",
  },
  {
    id: "echo_dagger",
    name: "ECHO DAGGER",
    priceShards: 25,
    iconColor: "#2dd4bf",
    accentColor: "#99f6e4",
    iconUrl: "assets/shop/item_echo_dagger.png",
    textureKey: "shop_item_echo_dagger",
    category: "weapon_style",
    originShop: "sanctuary",
    tagline: "Melee Combat Style • Rapid Slash",
    description:
      "Unlocks a faster melee style with shorter reach. Quick Echo slashes cut recovery time.",
  },
  {
    id: "echo_amplifier",
    name: "ECHO AMPLIFIER",
    priceShards: 40,
    iconColor: "#67e8f9",
    accentColor: "#fde68a",
    iconUrl: "assets/shop/item_echo_amplifier.png",
    textureKey: "shop_item_echo_amplifier",
    category: "upgrade",
    originShop: "sanctuary",
    tagline: "Permanent Relic • Echo Resonance",
    description:
      "Improves Echo Claw effectiveness, widening resonance reach and boosting Echo energy gain.",
  },
  {
    id: "heart_container",
    name: "HEART CONTAINER",
    priceShards: 30,
    iconColor: "#f43f5e",
    accentColor: "#fda4af",
    iconUrl: "assets/shop/item_heart_container.png",
    textureKey: "shop_item_heart_container",
    category: "vitality",
    originShop: "sanctuary",
    tagline: "Permanent Vitality • +1 Max Heart",
    description:
      "Permanently adds one maximum health segment for both Ash-Kip and Frost-Kip.",
  },
];

export function getShopCharmItem(itemId: string): ShopCharmItem | undefined {
  return SANCTUARY_SHOP_CATALOG.find((item) => item.id === itemId);
}
