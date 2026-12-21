export type ServerShopItem = {
  id: string;
  name: string;
  priceShards: number;
};

export const SERVER_SANCTUARY_SHOP_ITEMS: ServerShopItem[] = [
  { id: "echo_sword", name: "ECHO SWORD", priceShards: 35 },
  { id: "echo_dagger", name: "ECHO DAGGER", priceShards: 25 },
  { id: "echo_amplifier", name: "ECHO AMPLIFIER", priceShards: 40 },
  { id: "heart_container", name: "HEART CONTAINER", priceShards: 30 },
];

export function findServerShopItem(itemId: string): ServerShopItem | undefined {
  return SERVER_SANCTUARY_SHOP_ITEMS.find((i) => i.id === itemId);
}
