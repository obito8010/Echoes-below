export type EchoClawDirection = "left" | "right" | "up" | "down";

export type CombatRect = {
  left: number;
  top: number;
  width: number;
  height: number;
};

/**
 * Computes the directional Echo Claw hitbox rectangle relative to the attacker's feet (x, y).
 */
export function computeEchoClawHitbox(
  originX: number,
  originY: number,
  direction: EchoClawDirection,
  facing: -1 | 1
): CombatRect {
  switch (direction) {
    case "left":
      return {
        left: originX - 78,
        top: originY - 56,
        width: 72,
        height: 54,
      };
    case "right":
      return {
        left: originX + 6,
        top: originY - 56,
        width: 72,
        height: 54,
      };
    case "up":
      return {
        left: originX - 34 + facing * 4,
        top: originY - 98,
        width: 68,
        height: 64,
      };
    case "down":
      return {
        left: originX - 34 + facing * 4,
        top: originY - 22,
        width: 68,
        height: 58,
      };
  }
}

export function rectsOverlap(a: CombatRect, b: CombatRect): boolean {
  return (
    a.left < b.left + b.width &&
    a.left + a.width > b.left &&
    a.top < b.top + b.height &&
    a.top + a.height > b.top
  );
}
