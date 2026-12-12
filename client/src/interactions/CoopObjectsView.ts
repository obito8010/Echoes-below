import Phaser from "phaser";
import { GameSoundEffects } from "../audio/GameSoundEffects";
import type { RoomBlueprint } from "../levels/LevelTypes";
import type { WorldSnapshot } from "../network/GameplaySync";

type TransitionVisual = {
  id: string;
  requiresDoor: boolean;
  arch: Phaser.GameObjects.Rectangle;
  lanternLeft: Phaser.GameObjects.Arc;
  lanternRight: Phaser.GameObjects.Arc;
};

type CheckpointVisual = {
  id: string;
  beacon: Phaser.GameObjects.Arc;
};

type SecretVisual = {
  id: string;
  veil: Phaser.GameObjects.Rectangle;
  revealed: boolean;
};

/**
 * Renders diegetic interactive objects for any of the 10 rooms:
 * dual seal plates, energy conduits, Resonance Crystal, Sealed Ancient Door,
 * checkpoints, hazards, secret path veils, and multi-way room transitions.
 */
export class CoopObjectsView {
  private readonly ownedObjects: Phaser.GameObjects.GameObject[] = [];

  private readonly plateABox: Phaser.GameObjects.Rectangle;
  private readonly plateAGlow: Phaser.GameObjects.Ellipse;
  private readonly plateBBox: Phaser.GameObjects.Rectangle;
  private readonly plateBGlow: Phaser.GameObjects.Ellipse;

  private readonly conduitA: Phaser.GameObjects.Graphics;
  private readonly conduitB: Phaser.GameObjects.Graphics;

  private readonly crystalShape: Phaser.GameObjects.Polygon;
  private readonly crystalHalo: Phaser.GameObjects.Arc;

  private readonly doorRect: Phaser.GameObjects.Rectangle;
  private readonly doorSealLeft: Phaser.GameObjects.Arc;
  private readonly doorSealRight: Phaser.GameObjects.Arc;
  private readonly doorBody: Phaser.Physics.Arcade.StaticBody;
  private readonly doorOpenY: number;
  private isDoorOpen = false;
  private prevPlateA = false;
  private prevPlateB = false;

  private readonly transitions: TransitionVisual[] = [];
  private readonly checkpoints: CheckpointVisual[] = [];
  private readonly secrets: SecretVisual[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly blueprint: RoomBlueprint,
    solidGroup: Phaser.Physics.Arcade.StaticGroup
  ) {
    const [pA, pB] = blueprint.plates;

    this.plateAGlow = this.track(
      scene.add
        .ellipse(pA.x, pA.y + 4, pA.width * 1.2, 22, 0x2dd4bf, 0.14)
        .setDepth(4)
    );
    this.plateABox = this.track(
      scene.add
        .rectangle(pA.x, pA.y + pA.height / 2, pA.width, pA.height, 0x162a33)
        .setStrokeStyle(2, 0x5eead4, 0.75)
        .setDepth(5)
    );

    this.plateBGlow = this.track(
      scene.add
        .ellipse(pB.x, pB.y + 4, pB.width * 1.2, 22, 0x2dd4bf, 0.14)
        .setDepth(4)
    );
    this.plateBBox = this.track(
      scene.add
        .rectangle(pB.x, pB.y + pB.height / 2, pB.width, pB.height, 0x162a33)
        .setStrokeStyle(2, 0x5eead4, 0.75)
        .setDepth(5)
    );

    this.conduitA = this.track(scene.add.graphics().setDepth(3));
    this.conduitB = this.track(scene.add.graphics().setDepth(3));
    this.drawConduit(
      this.conduitA,
      pA.x,
      pA.y + pA.height,
      blueprint.door.x - 10,
      blueprint.door.y + 88,
      false
    );
    this.drawConduit(
      this.conduitB,
      pB.x,
      pB.y + pB.height,
      blueprint.door.x - 10,
      blueprint.door.y + 132,
      false
    );

    // Resonance Crystal
    const c = blueprint.crystal;
    this.crystalHalo = this.track(
      scene.add.circle(c.x, c.y - 24, 30, 0x67e8f9, 0.16).setDepth(4)
    );
    this.crystalShape = this.track(
      scene.add
        .polygon(c.x, c.y - 24, [0, -22, 14, 0, 0, 22, -14, 0], 0x164e63, 0.95)
        .setStrokeStyle(2, 0x67e8f9, 0.95)
        .setDepth(5)
    );

    // Sealed Ancient Door
    const d = blueprint.door;
    const doorCenterY = d.y + d.height / 2;
    this.doorOpenY = d.y - d.height * 0.45;

    this.doorRect = this.track(
      scene.add
        .rectangle(d.x, doorCenterY, d.width, d.height, 0x152730)
        .setStrokeStyle(2.5, 0x457d8a, 0.95)
        .setDepth(5)
    );
    scene.physics.add.existing(this.doorRect, true);
    solidGroup.add(this.doorRect);
    this.doorBody = this.doorRect.body as Phaser.Physics.Arcade.StaticBody;

    this.doorSealLeft = this.track(
      scene.add
        .circle(d.x - 9, doorCenterY - 18, 7, 0x1e3a46, 0.9)
        .setStrokeStyle(2, 0x5eead4, 0.45)
        .setDepth(6)
    );
    this.doorSealRight = this.track(
      scene.add
        .circle(d.x + 9, doorCenterY + 18, 7, 0x1e3a46, 0.9)
        .setStrokeStyle(2, 0x5eead4, 0.45)
        .setDepth(6)
    );

    // Checkpoints
    for (const cp of blueprint.checkpoints) {
      this.track(
        scene.add
          .rectangle(cp.x, cp.y - 20, 14, 40, 0x182b34)
          .setStrokeStyle(1.5, 0x3b6875, 0.9)
          .setDepth(4)
      );
      const beacon = this.track(
        scene.add
          .circle(cp.x, cp.y - 44, 7, 0x1e3a46, 0.85)
          .setStrokeStyle(1.5, 0x5eead4, 0.5)
          .setDepth(5)
      );
      this.checkpoints.push({ id: cp.id, beacon });
    }

    // Environmental Hazards (with high-readability top warning edge)
    for (const h of blueprint.hazards) {
      const fillColor = h.kind === "acid_pool" ? 0x0f766e : 0x7f1d1d;
      const strokeColor = h.kind === "acid_pool" ? 0x5eead4 : 0xf87171;
      this.track(
        scene.add
          .rectangle(h.x + h.width / 2, h.y + h.height / 2, h.width, h.height, fillColor, 0.72)
          .setStrokeStyle(1.5, strokeColor, 0.95)
          .setDepth(7)
      );
      const hazardGlow = this.track(scene.add.graphics().setDepth(7));
      if (h.kind === "acid_pool") {
        hazardGlow.lineStyle(2, 0x99f6e4, 0.85);
        hazardGlow.beginPath();
        hazardGlow.moveTo(h.x + 2, h.y + 1);
        hazardGlow.lineTo(h.x + h.width - 2, h.y + 1);
        hazardGlow.strokePath();
      } else {
        hazardGlow.fillStyle(0xfca5a5, 0.85);
        for (let tx = h.x + 8; tx < h.x + h.width - 6; tx += 16) {
          hazardGlow.fillTriangle(tx - 5, h.y + 6, tx + 5, h.y + 6, tx, h.y - 4);
        }
      }
    }

    // Secret Path Veils
    for (const sec of blueprint.secretPaths) {
      const veil = this.track(
        scene.add
          .rectangle(
            sec.x + sec.width / 2,
            sec.y + sec.height / 2,
            sec.width,
            sec.height,
            0x0b1920,
            0.78
          )
          .setStrokeStyle(1, 0x2a4e5a, 0.35)
          .setDepth(13)
      );
      this.secrets.push({ id: sec.id, veil, revealed: false });
    }

    // Room Transitions (Exit, Back, Secret Portals)
    for (const t of blueprint.transitions) {
      const isBack = t.id === "back_portal";
      const isSecret = t.id.includes("secret");
      const borderColor = isSecret ? 0x38bdf8 : isBack ? 0x64748b : 0x2dd4bf;

      const arch = this.track(
        scene.add
          .rectangle(t.x, t.y + t.height / 2, t.width, t.height, 0x0b262e, 0.55)
          .setStrokeStyle(2, borderColor, 0.6)
          .setDepth(4)
      );
      const lanternLeft = this.track(
        scene.add
          .circle(t.x - t.width / 2 - 8, t.y + 22, 5.5, 0x1e3a46, 0.8)
          .setStrokeStyle(1.5, borderColor, 0.55)
          .setDepth(5)
      );
      const lanternRight = this.track(
        scene.add
          .circle(t.x + t.width / 2 + 8, t.y + 22, 5.5, 0x1e3a46, 0.8)
          .setStrokeStyle(1.5, borderColor, 0.55)
          .setDepth(5)
      );

      this.transitions.push({
        id: t.id,
        requiresDoor: t.requiresDoor,
        arch,
        lanternLeft,
        lanternRight,
      });
    }
  }

  applySnapshot(snapshot: WorldSnapshot, listenerX?: number): void {
    const refX = listenerX ?? this.blueprint.door.x;
    const [pA, pB] = this.blueprint.plates;
    const activeA = snapshot.plates.plateA || snapshot.doorOpen;
    const activeB = snapshot.plates.plateB || snapshot.doorOpen;

    if (activeA !== this.prevPlateA) {
      this.prevPlateA = activeA;
      GameSoundEffects.playPlateToggle(activeA, pA.x, refX);
    }
    if (activeB !== this.prevPlateB) {
      this.prevPlateB = activeB;
      GameSoundEffects.playPlateToggle(activeB, pB.x, refX);
    }

    this.plateABox.setFillStyle(activeA ? 0x5eead4 : 0x162a33);
    this.plateAGlow.setAlpha(activeA ? 0.45 : 0.14);

    this.plateBBox.setFillStyle(activeB ? 0x5eead4 : 0x162a33);
    this.plateBGlow.setAlpha(activeB ? 0.45 : 0.14);

    this.drawConduit(
      this.conduitA,
      pA.x,
      pA.y + pA.height,
      this.blueprint.door.x - 10,
      this.blueprint.door.y + 88,
      activeA
    );
    this.drawConduit(
      this.conduitB,
      pB.x,
      pB.y + pB.height,
      this.blueprint.door.x - 10,
      this.blueprint.door.y + 132,
      activeB
    );

    this.doorSealLeft.setFillStyle(activeA ? 0x67e8f9 : 0x1e3a46, 1);
    this.doorSealRight.setFillStyle(activeB ? 0x5eead4 : 0x1e3a46, 1);

    if (snapshot.crystalActive) {
      this.crystalShape.setFillStyle(0x164e63, 0.95);
      this.crystalShape.setStrokeStyle(2, 0x67e8f9, 0.95);
      this.crystalHalo.setAlpha(0.2);
    } else {
      this.crystalShape.setFillStyle(0x0f172a, 0.7);
      this.crystalShape.setStrokeStyle(1.5, 0x475569, 0.7);
      this.crystalHalo.setAlpha(0.04);
    }

    if (snapshot.doorOpen && !this.isDoorOpen) {
      this.isDoorOpen = true;
      this.doorBody.enable = false;
      this.doorRect.setStrokeStyle(2.5, 0x67e8f9, 1);
      GameSoundEffects.playDoorOpen(this.blueprint.door.x, refX);
      this.scene.tweens.add({
        targets: [this.doorRect, this.doorSealLeft, this.doorSealRight],
        y: `-=${Math.abs(this.doorRect.y - this.doorOpenY)}`,
        alpha: 0.3,
        duration: 520,
        ease: "Cubic.easeOut",
      });
    }

    for (const cp of this.checkpoints) {
      const lit = snapshot.activeCheckpointId === cp.id;
      cp.beacon.setFillStyle(lit ? 0x5eead4 : 0x1e3a46, 1);
    }

    for (const sec of this.secrets) {
      if (!sec.revealed && snapshot.discoveredSecrets.includes(sec.id)) {
        sec.revealed = true;
        GameSoundEffects.playSecretDiscovered(sec.veil.x, refX);
        this.scene.tweens.add({
          targets: sec.veil,
          alpha: 0.12,
          duration: 420,
          ease: "Sine.easeOut",
        });
      }
    }

    const atGateCount = snapshot.players.filter(
      (p) => p.connected && p.atExitGate
    ).length;

    for (const tr of this.transitions) {
      if (tr.id === "exit_portal") {
        tr.lanternLeft.setFillStyle(atGateCount >= 1 ? 0x67e8f9 : 0x1e3a46, 1);
        tr.lanternRight.setFillStyle(atGateCount >= 2 ? 0x5eead4 : 0x1e3a46, 1);
        tr.arch.setStrokeStyle(
          snapshot.doorOpen ? 2.5 : 1.5,
          snapshot.doorOpen ? 0x5eead4 : 0x334155,
          snapshot.doorOpen ? 0.9 : 0.55
        );
      }
    }
  }

  playCrystalPulse(listenerX?: number): void {
    GameSoundEffects.playCrystalPulse(
      this.crystalShape.x,
      listenerX ?? this.crystalShape.x
    );
    const pulse = this.scene.add.circle(
      this.crystalShape.x,
      this.crystalShape.y,
      12,
      0x67e8f9,
      0
    );
    pulse.setStrokeStyle(3, 0x67e8f9, 0.95).setDepth(9);
    this.scene.tweens.add({
      targets: pulse,
      radius: 170,
      alpha: 0,
      duration: 480,
      ease: "Quad.easeOut",
      onComplete: () => pulse.destroy(),
    });
  }

  destroy(): void {
    for (const obj of this.ownedObjects) {
      obj.destroy();
    }
    this.ownedObjects.length = 0;
    this.transitions.length = 0;
    this.checkpoints.length = 0;
    this.secrets.length = 0;
  }

  private track<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.ownedObjects.push(obj);
    return obj;
  }

  private drawConduit(
    gfx: Phaser.GameObjects.Graphics,
    startX: number,
    startY: number,
    endX: number,
    endY: number,
    lit: boolean
  ): void {
    gfx.clear();
    gfx.lineStyle(lit ? 3 : 1.5, lit ? 0x5eead4 : 0x264852, lit ? 0.85 : 0.45);
    gfx.beginPath();
    gfx.moveTo(startX, startY);
    gfx.lineTo(startX, endY);
    gfx.lineTo(endX, endY);
    gfx.strokePath();
  }
}
