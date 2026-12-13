import Phaser from "phaser";

/**
 * Manages solid environmental colliders (ground, floating platforms, walls, ceilings).
 * Keeps physics collision bodies separate from visual art layers.
 */
export class PlatformCollision {
  private readonly solids: Phaser.Physics.Arcade.StaticGroup;

  constructor(private readonly scene: Phaser.Scene) {
    this.solids = this.scene.physics.add.staticGroup();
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
    return this.scene.physics.add.collider(sprite, this.solids);
  }

  getGroup(): Phaser.Physics.Arcade.StaticGroup {
    return this.solids;
  }

  clearAll(): void {
    this.solids.clear(true, true);
  }
}
