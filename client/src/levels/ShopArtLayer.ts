import Phaser from "phaser";
import type { StoneBlockSpec } from "./AwakeningArtLayer";
import {
  SHELTER_ASSET_KEYS,
  SHELTER_ASSET_MANIFEST,
  prepareShelterTextures,
  type ShelterAtlasFrameSpec,
} from "./ShelterAssetManifest";

type PulsingGlow = {
  sprite: Phaser.GameObjects.Image;
  baseAlpha: number;
  ampAlpha: number;
  baseScale: number;
  ampScale: number;
  phase: number;
  speed: number;
};

type SwayingLantern = {
  container: Phaser.GameObjects.Container;
  glow: Phaser.GameObjects.Image;
  phaseOffset: number;
};

/**
 * Hand-painted atmospheric interior layer for Rootbound Curios (`room_02_shop`).
 * Reuses loaded Sanctuary textures together with warm timber shelving, crystal wares,
 * glowing lanterns, merchant counter, and the unique Bramble Shopkeeper NPC.
 */
export class ShopArtLayer {
  private readonly ownedObjects: Phaser.GameObjects.GameObject[] = [];
  private readonly ownedTweens: Phaser.Tweens.Tween[] = [];
  private readonly pulsingGlows: PulsingGlow[] = [];
  private readonly lanterns: SwayingLantern[] = [];
  private readonly frameLookup = new Map<string, ShelterAtlasFrameSpec>();

  private shopkeeperRig: Phaser.GameObjects.Container | null = null;
  private shopkeeperLantern: Phaser.GameObjects.Arc | null = null;
  private animPhase = 0;

  constructor(private readonly scene: Phaser.Scene) {
    for (const entry of SHELTER_ASSET_MANIFEST) {
      if (entry.frames) {
        for (const [name, spec] of Object.entries(entry.frames)) {
          this.frameLookup.set(`${entry.key}:${name}`, spec);
        }
      }
    }
  }

  private trackObj<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.ownedObjects.push(obj);
    return obj;
  }

  private trackTween(tween: Phaser.Tweens.Tween): Phaser.Tweens.Tween {
    this.ownedTweens.push(tween);
    return tween;
  }

  private getDeckFrac(textureKey: string, frameName: string, fallback = 0.12): number {
    return this.frameLookup.get(`${textureKey}:${frameName}`)?.deckOffsetFrac ?? fallback;
  }

  build(
    worldWidth: number,
    worldHeight: number,
    blocks: StoneBlockSpec[],
    npcPos: { x: number; y: number }
  ): void {
    const ready = prepareShelterTextures(this.scene);

    // 1. Cozy interior stone backdrop using existing Sanctuary chamber art
    this.trackObj(
      this.scene.add
        .rectangle(worldWidth / 2, worldHeight / 2, worldWidth, worldHeight, 0x0b1214, 1)
        .setDepth(-25)
    );

    if (ready) {
      const midKey = this.scene.textures.exists(SHELTER_ASSET_KEYS.BG_MID_SOFT)
        ? SHELTER_ASSET_KEYS.BG_MID_SOFT
        : SHELTER_ASSET_KEYS.BG_MID;
      this.trackObj(
        this.scene.add
          .image(worldWidth / 2, worldHeight / 2 + 12, midKey)
          .setOrigin(0.5, 0.5)
          .setDisplaySize(worldWidth + 140, worldHeight + 40)
          .setAlpha(0.55)
          .setTint(0x7c8e8a)
          .setDepth(-18)
      );

      const safeKey = this.scene.textures.exists(SHELTER_ASSET_KEYS.SAFE_ROOM_SOFT)
        ? SHELTER_ASSET_KEYS.SAFE_ROOM_SOFT
        : SHELTER_ASSET_KEYS.SAFE_ROOM;
      this.trackObj(
        this.scene.add
          .image(worldWidth / 2 + 80, worldHeight / 2 - 20, safeKey)
          .setOrigin(0.5, 0.5)
          .setDisplaySize(1340, 660)
          .setAlpha(0.92)
          .setTint(0xd8c3a5)
          .setDepth(-12)
      );
    }

    // 2. Interior warm hearth alcove, doorway arch & carved walls/floors
    const floorY = 580;
    if (ready && this.scene.textures.exists(SHELTER_ASSET_KEYS.LANDMARKS)) {
      this.trackObj(
        this.scene.add
          .image(135, floorY + 4, SHELTER_ASSET_KEYS.LANDMARKS, "lm_portal_arch")
          .setOrigin(0.5, 1)
          .setDisplaySize(218, 198)
          .setDepth(1.2)
      );
      this.trackObj(
        this.scene.add
          .image(npcPos.x - 10, floorY + 4, SHELTER_ASSET_KEYS.LANDMARKS, "lm_workshop_alcove")
          .setOrigin(0.5, 1)
          .setDisplaySize(320, 240)
          .setAlpha(0.92)
          .setDepth(0.9)
      );
      this.trackObj(
        this.scene.add
          .image(445, floorY + 4, SHELTER_ASSET_KEYS.LANDMARKS, "lm_sleeping_alcove")
          .setOrigin(0.5, 1)
          .setDisplaySize(220, 170)
          .setAlpha(0.72)
          .setDepth(0.8)
      );
    }

    // 3. Stone floors, loft beam & interior walls
    const backGfx = this.trackObj(this.scene.add.graphics().setDepth(2));
    backGfx.fillStyle(0x0c1315, 1);
    backGfx.fillRect(0, 0, worldWidth, 92);
    backGfx.fillRect(0, floorY + 18, worldWidth, worldHeight - floorY - 18);

    for (const b of blocks) {
      if (b.top === 0) continue;
      if (b.width <= 60 && b.height >= 200) {
        if (ready && this.scene.textures.exists(SHELTER_ASSET_KEYS.PLATFORM_TILES)) {
          for (let wy = b.top; wy < b.top + b.height; wy += 160) {
            this.trackObj(
              this.scene.add
                .image(b.left + b.width / 2, wy, SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_pillar_wall")
                .setOrigin(0.5, 0)
                .setDisplaySize(b.width + 12, 172)
                .setFlipX(b.left > 600)
                .setDepth(2.6)
            );
          }
        }
        continue;
      }

      if (b.top === 440 && b.width <= 260) {
        if (ready && this.scene.textures.exists(SHELTER_ASSET_KEYS.PLATFORM_TILES)) {
          this.trackObj(
            this.scene.add
              .image(b.left + b.width / 2, b.top, SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_root_branch")
              .setOrigin(0.5, this.getDeckFrac(SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_root_branch", 0.12))
              .setDisplaySize(b.width + 20, 74)
              .setDepth(3)
          );
        }
        continue;
      }

      if (b.top === floorY && ready && this.scene.textures.exists(SHELTER_ASSET_KEYS.PLATFORM_TILES)) {
        for (let cx = 0; cx < b.width; cx += 330) {
          this.trackObj(
            this.scene.add
              .image(cx, b.top, SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_moss_long")
              .setOrigin(0, this.getDeckFrac(SHELTER_ASSET_KEYS.PLATFORM_TILES, "plat_moss_long", 0.14))
              .setDisplaySize(360, 96)
              .setTint(0xc5b8a4)
              .setDepth(2.85)
          );
        }
      }
    }

    // 4. Cozy Wooden Curio Shelves, Crystal Wares & Merchant Counter
    this.createShopFurnishings(npcPos.x, floorY, ready);

    // 5. Swinging Warm Shopkeeper Lanterns
    if (ready && this.scene.textures.exists(SHELTER_ASSET_KEYS.DECORATIONS)) {
      const spots = [
        { x: 290, y: 92 },
        { x: 630, y: 92 },
        { x: 910, y: 92 },
        { x: 1125, y: 92 },
      ];
      for (let i = 0; i < spots.length; i += 1) {
        const s = spots[i];
        const glow = this.trackObj(
          this.scene.add
            .image(s.x, s.y + 92, SHELTER_ASSET_KEYS.FX_SHEET, "fx_amber_orb")
            .setDisplaySize(195, 195)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setAlpha(0.18)
            .setDepth(3.6)
        );
        const rig = this.trackObj(this.scene.add.container(s.x, s.y).setDepth(4.5));
        const ch = this.scene.add.graphics();
        ch.lineStyle(2.2, 0x3b2c20, 0.95);
        ch.lineBetween(0, 0, 0, 34);
        const lantern = this.scene.add
          .image(0, 30, SHELTER_ASSET_KEYS.DECORATIONS, "dec_lantern")
          .setOrigin(0.5, 0)
          .setDisplaySize(46, 58);
        rig.add([ch, lantern]);
        this.lanterns.push({ container: rig, glow, phaseOffset: i * 1.25 });
      }

      // Hanging vines & cozy shop pottery
      for (const vx of [210, 480, 770, 1050]) {
        this.trackObj(
          this.scene.add
            .image(vx, 88, SHELTER_ASSET_KEYS.DECORATIONS, "dec_hanging_vines")
            .setOrigin(0.5, 0)
            .setDisplaySize(118, 104)
            .setAlpha(0.76)
            .setDepth(2.3)
        );
      }
      this.trackObj(
        this.scene.add
          .image(335, floorY + 2, SHELTER_ASSET_KEYS.DECORATIONS, "dec_rooted_vase")
          .setOrigin(0.5, 1)
          .setDisplaySize(54, 68)
          .setDepth(2.9)
      );
      this.trackObj(
        this.scene.add
          .image(1165, floorY + 2, SHELTER_ASSET_KEYS.DECORATIONS, "dec_shrooms_amber")
          .setOrigin(0.5, 1)
          .setDisplaySize(52, 64)
          .setDepth(3.1)
      );
    }

    // 6. Bramble the Collector (Unique Shopkeeper NPC)
    this.createShopkeeperNpc(npcPos.x, npcPos.y);
  }

  private createShopFurnishings(npcX: number, floorY: number, ready: boolean): void {
    const gfx = this.trackObj(this.scene.add.graphics().setDepth(2.4));

    // Left Apothecary Shelf Case (x = 395..525, y = 410..580)
    gfx.fillStyle(0x2d1f16, 1);
    gfx.fillRoundedRect(395, 410, 130, 170, 6);
    gfx.lineStyle(2.5, 0x6f513b, 0.9);
    gfx.strokeRoundedRect(395, 410, 130, 170, 6);
    for (const sy of [456, 502, 548]) {
      gfx.fillStyle(0x4f3726, 1);
      gfx.fillRect(403, sy, 114, 7);
    }

    // Merchant Counter Stand right in front of Bramble (`x = 765..945`)
    gfx.fillStyle(0x3a2619, 1);
    gfx.fillRoundedRect(npcX - 145, floorY - 52, 165, 52, 6);
    gfx.fillStyle(0x5a3d29, 1);
    gfx.fillRoundedRect(npcX - 152, floorY - 58, 178, 12, 4);
    gfx.lineStyle(2, 0x8b6242, 0.9);
    gfx.strokeRoundedRect(npcX - 152, floorY - 58, 178, 12, 4);
    // Mossy emerald-teal woven runner & gold trim on counter
    gfx.fillStyle(0x134e4a, 0.92);
    gfx.fillRect(npcX - 115, floorY - 46, 56, 46);
    gfx.lineStyle(1.6, 0xfbbf24, 0.78);
    gfx.strokeRect(npcX - 115, floorY - 46, 56, 46);
    gfx.fillStyle(0xfef3c7, 0.9);
    gfx.fillRoundedRect(npcX - 46, floorY - 64, 28, 6, 2);

    if (ready && this.scene.textures.exists(SHELTER_ASSET_KEYS.DECORATIONS)) {
      this.trackObj(
        this.scene.add
          .image(575, 442, SHELTER_ASSET_KEYS.DECORATIONS, "dec_rooted_vase")
          .setOrigin(0.5, 1)
          .setDisplaySize(44, 54)
          .setDepth(3.1)
      );
      this.trackObj(
        this.scene.add
          .image(622, 442, SHELTER_ASSET_KEYS.DECORATIONS, "dec_shrooms_amber")
          .setOrigin(0.5, 1)
          .setDisplaySize(40, 48)
          .setDepth(3.1)
      );
    }

    // Displayed crystal charms & glowing potions on shelves
    if (ready && this.scene.textures.exists(SHELTER_ASSET_KEYS.DECORATIONS)) {
      const wares = [
        { x: 428, y: 454, tint: 0xfbbf24, size: 32 },
        { x: 465, y: 454, tint: 0x34d399, size: 30 },
        { x: 498, y: 500, tint: 0x67e8f9, size: 32 },
        { x: 432, y: 500, tint: 0xc084fc, size: 30 },
        { x: 675, y: 440, tint: 0xfde68a, size: 42 },
        { x: npcX - 88, y: floorY - 56, tint: 0x67e8f9, size: 34 },
      ];
      for (const w of wares) {
        this.trackObj(
          this.scene.add
            .image(w.x, w.y, SHELTER_ASSET_KEYS.DECORATIONS, "dec_amber_crystal")
            .setOrigin(0.5, 1)
            .setDisplaySize(w.size, w.size + 4)
            .setTint(w.tint)
            .setDepth(3.1)
        );
      }
    }

    if (ready && this.scene.textures.exists(SHELTER_ASSET_KEYS.FX_SHEET)) {
      for (const orb of [
        { x: 145, y: 505, key: "fx_amber_orb", size: 220, alpha: 0.22 },
        { x: 460, y: 485, key: "fx_cyan_orb", size: 170, alpha: 0.16 },
        { x: npcX - 50, y: floorY - 68, key: "fx_amber_orb", size: 230, alpha: 0.2 },
      ]) {
        const spr = this.trackObj(
          this.scene.add
            .image(orb.x, orb.y, SHELTER_ASSET_KEYS.FX_SHEET, orb.key)
            .setDisplaySize(orb.size, orb.size)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setAlpha(orb.alpha)
            .setDepth(3.4)
        );
        this.pulsingGlows.push({
          sprite: spr,
          baseAlpha: orb.alpha * 0.78,
          ampAlpha: orb.alpha * 0.28,
          baseScale: spr.scaleX,
          ampScale: spr.scaleX * 0.06,
          phase: orb.x * 0.01,
          speed: 1.8,
        });
      }
    }
  }

  private createShopkeeperNpc(x: number, y: number): void {
    const rig = this.trackObj(this.scene.add.container(x, y).setDepth(5.6));
    rig.setData("baseY", y);
    this.shopkeeperRig = rig;

    const gfx = this.scene.add.graphics();
    // Mossy forest-dweller wide mantle & woven collector satchel
    gfx.fillStyle(0x28362a, 1);
    gfx.fillRoundedRect(-28, -50, 56, 50, 14);
    gfx.fillStyle(0x3a4d3c, 0.96);
    gfx.fillRoundedRect(-26, -66, 52, 34, 16);
    gfx.lineStyle(1.6, 0x86efac, 0.52);
    gfx.strokeRoundedRect(-26, -66, 52, 34, 16);

    // Wide botanical leaf-brim collector hat
    gfx.fillStyle(0x423022, 1);
    gfx.fillEllipse(0, -68, 66, 18);
    gfx.fillStyle(0x2e2117, 1);
    gfx.fillTriangle(-20, -68, 2, -92, 22, -68);
    gfx.lineStyle(1.4, 0xfbbf24, 0.55);
    gfx.strokeEllipse(0, -68, 66, 18);

    // Shadowed face & glowing emerald-gold collector spectacles facing left toward counter
    gfx.fillStyle(0x0c1415, 1);
    gfx.fillEllipse(-4, -52, 24, 18);
    const eyeL = this.scene.add.circle(-10, -52, 3.2, 0x6ee7b7, 0.95).setStrokeStyle(1, 0xfbbf24, 0.9);
    const eyeR = this.scene.add.circle(-2, -52, 3.2, 0x6ee7b7, 0.95).setStrokeStyle(1, 0xfbbf24, 0.9);

    // Collector crook staff with warm amber crystal
    gfx.lineStyle(3, 0x5c4028, 0.95);
    gfx.lineBetween(24, 0, 28, -76);
    const lanternGlow = this.scene.add.circle(28, -78, 6.5, 0xfbbf24, 0.92);
    this.shopkeeperLantern = lanternGlow;

    rig.add([gfx, eyeL, eyeR, lanternGlow]);
  }

  playReaction(): void {
    if (!this.shopkeeperRig || !this.shopkeeperLantern) {
      return;
    }
    this.trackTween(
      this.scene.tweens.add({
        targets: this.shopkeeperRig,
        scaleY: 0.95,
        duration: 160,
        yoyo: true,
        ease: "Sine.easeInOut",
      })
    );
    this.trackTween(
      this.scene.tweens.add({
        targets: this.shopkeeperLantern,
        scale: 1.85,
        duration: 240,
        yoyo: true,
        ease: "Quad.easeOut",
      })
    );
  }

  update(deltaMs: number): void {
    const dt = Math.min(deltaMs, 50) / 1000;
    this.animPhase += dt * 1.7;

    if (this.shopkeeperRig) {
      const baseY = this.shopkeeperRig.getData("baseY") as number;
      this.shopkeeperRig.y = baseY + Math.sin(this.animPhase * 1.1) * 1.3;
    }
    for (const l of this.lanterns) {
      l.container.setAngle(Math.sin(this.animPhase * 0.72 + l.phaseOffset) * 2.2);
      l.glow.setAlpha(0.16 + 0.045 * Math.sin(this.animPhase * 2.3 + l.phaseOffset));
    }
    for (const p of this.pulsingGlows) {
      p.phase += dt * p.speed;
      const s = 0.5 + 0.5 * Math.sin(p.phase);
      p.sprite.setAlpha(p.baseAlpha + p.ampAlpha * s);
      p.sprite.setScale(p.baseScale + p.ampScale * s);
    }
  }

  destroy(): void {
    for (const t of this.ownedTweens) t.stop();
    this.ownedTweens.length = 0;
    for (const obj of this.ownedObjects) obj.destroy();
    this.ownedObjects.length = 0;
    this.pulsingGlows.length = 0;
    this.lanterns.length = 0;
    this.shopkeeperRig = null;
    this.shopkeeperLantern = null;
  }
}
