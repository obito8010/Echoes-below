import Phaser from "phaser";

export type BodyRectBounds = {
  left: number;
  top: number;
  right: number;
  bottom: number;
  enabled?: boolean;
};

export const STANDING_BODY_SIZE = {
  width: 32,
  height: 48,
  offsetX: 48,
  offsetY: 74,
} as const;

export const CRAWL_BODY_SIZE = {
  width: 34,
  height: 28,
  offsetX: 47,
  offsetY: 94,
} as const;

/**
 * Pure clearance test verifying whether a crawling character (28px tall)
 * has enough unobstructed overhead headroom to expand back to 48px standing height.
 */
export function canStandFromCrawl(
  bodyLeft: number,
  bodyWidth: number,
  bodyBottom: number,
  solids: ReadonlyArray<BodyRectBounds>
): boolean {
  const centerX = bodyLeft + bodyWidth * 0.5;
  const standLeft = centerX - STANDING_BODY_SIZE.width * 0.5 + 2;
  const standRight = centerX + STANDING_BODY_SIZE.width * 0.5 - 2;
  const standTop = bodyBottom - STANDING_BODY_SIZE.height + 2;
  const standBottom = bodyBottom - CRAWL_BODY_SIZE.height;

  for (const s of solids) {
    if (s.enabled === false) {
      continue;
    }
    const overlapsX = standRight > s.left && standLeft < s.right;
    const overlapsY = standBottom > s.top && standTop < s.bottom;
    if (overlapsX && overlapsY) {
      return false;
    }
  }
  return true;
}

/**
 * Manages solid environmental colliders (ground, floating platforms, walls, ceilings).
 * Keeps physics collision bodies separate from visual art layers.
 */
export class PlatformCollision {
  private readonly solids: Phaser.Physics.Arcade.StaticGroup;
  private readonly dynamics: Phaser.Physics.Arcade.Group;

  constructor(private readonly scene: Phaser.Scene) {
    this.solids = this.scene.physics.add.staticGroup();
    this.dynamics = this.scene.physics.add.group({
      immovable: true,
      allowGravity: false,
    });
  }

  /**
   * Registers a kinematic solid platform collider for moving lifts,
   * collapsing bridges, or crushing stone monoliths.
   */
  addDynamicRect(
    left: number,
    top: number,
    width: number,
    height: number
  ): Phaser.GameObjects.Zone {
    const safeWidth = Math.max(24, width);
    const safeHeight = Math.max(24, height);
    const centerX = left + safeWidth / 2;
    const centerY = top + safeHeight / 2;

    const zone = this.scene.add.zone(centerX, centerY, safeWidth, safeHeight);
    this.scene.physics.add.existing(zone, false);
    const body = zone.body as Phaser.Physics.Arcade.Body;
    body.setImmovable(true);
    body.setAllowGravity(false);
    body.moves = false;
    this.dynamics.add(zone);
    return zone;
  }

  /**
   * Registers a pure invisible solid physics collider so visual decoration
   * can be drawn independently on separate depth layers.
   */
  addColliderRect(
    left: number,
    top: number,
    width: number,
    height: number
  ): Phaser.GameObjects.Zone {
    const safeWidth = Math.max(24, width);
    const safeHeight = Math.max(24, height);
    const centerX = left + safeWidth / 2;
    const centerY = top + safeHeight / 2;

    const zone = this.scene.add.zone(centerX, centerY, safeWidth, safeHeight);
    this.scene.physics.add.existing(zone, true);
    this.solids.add(zone);
    return zone;
  }

  /**
   * Helper for prototype fallback rooms that draw simple stone blocks directly.
   */
  addSolidBlock(
    left: number,
    top: number,
    width: number,
    height: number,
    fillColor = 0x122229,
    strokeColor = 0x2a4a55
  ): Phaser.GameObjects.Rectangle {
    const safeWidth = Math.max(24, width);
    const safeHeight = Math.max(24, height);
    const centerX = left + safeWidth / 2;
    const centerY = top + safeHeight / 2;

    const block = this.scene.add.rectangle(
      centerX,
      centerY,
      safeWidth,
      safeHeight,
      fillColor
    );
    block.setStrokeStyle(2, strokeColor, 0.9);
    this.scene.physics.add.existing(block, true);
    this.solids.add(block);
    return block;
  }

  bindCharacter(sprite: Phaser.Physics.Arcade.Sprite): Phaser.Physics.Arcade.Collider {
    this.scene.physics.add.collider(sprite, this.dynamics);
    return this.scene.physics.add.collider(sprite, this.solids);
  }

  hasOverheadStandingClearance(body: Phaser.Physics.Arcade.Body): boolean {
    const rects: BodyRectBounds[] = [];
    for (const child of this.solids.getChildren()) {
      const b = child.body as Phaser.Physics.Arcade.StaticBody | undefined;
      if (b && b.enable) {
        rects.push({
          left: b.x,
          top: b.y,
          right: b.right,
          bottom: b.bottom,
          enabled: true,
        });
      }
    }
    for (const child of this.dynamics.getChildren()) {
      const b = child.body as Phaser.Physics.Arcade.Body | undefined;
      if (b && b.enable) {
        rects.push({
          left: b.x,
          top: b.y,
          right: b.right,
          bottom: b.bottom,
          enabled: true,
        });
      }
    }
    return canStandFromCrawl(body.x, body.width, body.bottom, rects);
  }

  getGroup(): Phaser.Physics.Arcade.StaticGroup {
    return this.solids;
  }

  getDynamicGroup(): Phaser.Physics.Arcade.Group {
    return this.dynamics;
  }

  clearAll(): void {
    // Phaser destroys group.children during Scene.shutdown before SHUTDOWN listeners fire.
    if ((this.solids as unknown as { children?: unknown }).children) {
      this.solids.clear(true, true);
    }
    if ((this.dynamics as unknown as { children?: unknown }).children) {
      this.dynamics.clear(true, true);
    }
  }
}
