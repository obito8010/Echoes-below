import Phaser from "phaser";
import type { CharacterSlotId } from "../lobby/TeamSession";
import type { EchoClawDirection } from "../network/GameplaySync";

export type CombatRect = {
  left: number;
  top: number;
  width: number;
  height: number;
};

/**
 * Pure directional hitbox matching server-side EchoClawCombat geometry.
 */
export function computeLocalClawHitbox(
  originX: number,
  originY: number,
  direction: EchoClawDirection,
  facing: -1 | 1
): CombatRect {
  switch (direction) {
    case "left":
      return { left: originX - 78, top: originY - 56, width: 72, height: 54 };
    case "right":
      return { left: originX + 6, top: originY - 56, width: 72, height: 54 };
    case "up":
      return { left: originX - 34 + facing * 4, top: originY - 98, width: 68, height: 64 };
    case "down":
      return { left: originX - 34 + facing * 4, top: originY - 22, width: 68, height: 58 };
  }
}

export function combatRectsOverlap(a: CombatRect, b: CombatRect): boolean {
  return (
    a.left < b.left + b.width &&
    a.left + a.width > b.left &&
    a.top < b.top + b.height &&
    a.top + a.height > b.top
  );
}

/**
 * Spawns Ash-Kip (warm amber) or Frost-Kip (cool cyan) directional claw trails
 * and hit sparks purely as lightweight procedural overlay effects.
 */
export function spawnEchoClawSlashFX(
  scene: Phaser.Scene,
  characterId: CharacterSlotId,
  x: number,
  y: number,
  direction: EchoClawDirection,
  hits: Array<{ x: number; y: number }> = []
): void {
  const isAmber = characterId === "character_a";
  const primary = isAmber ? 0xfbbf24 : 0x67e8f9;
  const secondary = isAmber ? 0xf59e0b : 0x22d3ee;

  const offset =
    direction === "left"
      ? { dx: -44, dy: -32, angle: 180 }
      : direction === "right"
      ? { dx: 44, dy: -32, angle: 0 }
      : direction === "up"
      ? { dx: 0, dy: -66, angle: -90 }
      : { dx: 0, dy: -6, angle: 90 };

  const arc = scene.add.graphics().setPosition(x + offset.dx, y + offset.dy).setDepth(14);
  arc.setAngle(offset.angle);
  arc.lineStyle(5, primary, 0.92);
  arc.beginPath();
  arc.arc(0, 0, 32, -0.9, 0.9, false);
  arc.strokePath();
  arc.lineStyle(2.5, secondary, 0.85);
  arc.beginPath();
  arc.arc(5, 0, 24, -0.75, 0.75, false);
  arc.strokePath();

  scene.tweens.add({
    targets: arc,
    scaleX: 1.28,
    scaleY: 1.18,
    alpha: 0,
    duration: 180,
    ease: "Quad.easeOut",
    onComplete: () => arc.destroy(),
  });

  for (const hit of hits) {
    const burst = scene.add.circle(hit.x, hit.y, 12, primary, 0.32).setDepth(15);
    burst.setStrokeStyle(2.5, secondary, 0.95);
    scene.tweens.add({
      targets: burst,
      scale: 2.3,
      alpha: 0,
      duration: 210,
      ease: "Quad.easeOut",
      onComplete: () => burst.destroy(),
    });
  }
}

/**
 * Spawns a gentle warm pat halo + rising affectionate sparkles over Frost-Kip during head-pat interactions.
 */
export function spawnHeadPatSparkle(
  scene: Phaser.Scene,
  targetX: number,
  targetY: number,
  ashSide?: -1 | 1
): void {
  const glow = scene.add
    .circle(targetX, targetY - 58, 9, 0xfde68a, 0.78)
    .setDepth(15);
  const ring = scene.add
    .circle(targetX, targetY - 58, 13, 0xfbbf24, 0)
    .setStrokeStyle(1.8, 0xfef3c7, 0.9)
    .setDepth(15);
  const patArc = scene.add.graphics().setPosition(targetX, targetY - 52).setDepth(15);
  const startAngle = ashSide && ashSide > 0 ? -Math.PI * 0.85 : -Math.PI * 0.55;
  patArc.lineStyle(3, 0xfbbf24, 0.85);
  patArc.beginPath();
  patArc.arc(0, 0, 16, startAngle, startAngle + 0.95, false);
  patArc.strokePath();

  scene.tweens.add({
    targets: [glow, ring, patArc],
    y: "-=20",
    alpha: 0,
    scale: 1.4,
    duration: 1050,
    ease: "Sine.easeOut",
    onComplete: () => {
      glow.destroy();
      ring.destroy();
      patArc.destroy();
    },
  });
}
