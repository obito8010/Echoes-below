import Phaser from "phaser";
import { GameSoundEffects } from "../audio/GameSoundEffects";
import type { RoomBlueprint, TransitionDirection } from "../levels/LevelTypes";
import type { WorldSnapshot } from "../network/GameplaySync";

type TransitionVisual = {
  id: string;
  x: number;
  requiresDoor: boolean;
  requiredFlag?: string;
  direction?: TransitionDirection;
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

type LeverVisual = {
  id: string;
  x: number;
  flagId: string;
  handle: Phaser.GameObjects.Rectangle;
  orb: Phaser.GameObjects.Arc;
  activated: boolean;
};

type ShortcutWallVisual = {
  id: string;
  x: number;
  flagId: string;
  kind: "breakable" | "gate" | "root_barrier";
  wallRect: Phaser.GameObjects.Rectangle;
  detailGfx: Phaser.GameObjects.Graphics;
  body: Phaser.Physics.Arcade.StaticBody;
  isOpen: boolean;
};

function hasWorldFlag(snapshot: WorldSnapshot, flagId: string): boolean {
  const ws = snapshot.worldState;
  if (!ws) return false;
  return (
    ws.openedShortcuts.includes(flagId) ||
    ws.activatedLevers.includes(flagId) ||
    ws.unlockedPassages.includes(flagId)
  );
}

/**
 * Renders diegetic interactive objects across connected regions:
 * optional pressure plates & energy conduits, Resonance Crystals, Sealed Doors,
 * levers, breakable/gated shortcut barriers, checkpoints, hazards, secret veils,
 * and multi-directional region transitions (east, west, shaft_up, drop_down, secret).
 */
export class CoopObjectsView {
  private readonly ownedObjects: Phaser.GameObjects.GameObject[] = [];

  private readonly plateABox: Phaser.GameObjects.Rectangle | null = null;
  private readonly plateAGlow: Phaser.GameObjects.Ellipse | null = null;
  private readonly plateBBox: Phaser.GameObjects.Rectangle | null = null;
  private readonly plateBGlow: Phaser.GameObjects.Ellipse | null = null;

  private readonly conduitA: Phaser.GameObjects.Graphics | null = null;
  private readonly conduitB: Phaser.GameObjects.Graphics | null = null;

  private readonly crystalShape: Phaser.GameObjects.Polygon | null = null;
  private readonly crystalHalo: Phaser.GameObjects.Arc | null = null;

  private readonly doorRect: Phaser.GameObjects.Rectangle | null = null;
  private readonly doorSealLeft: Phaser.GameObjects.Arc | null = null;
  private readonly doorSealRight: Phaser.GameObjects.Arc | null = null;
  private readonly doorBody: Phaser.Physics.Arcade.StaticBody | null = null;
  private readonly doorOpenY: number = 0;
  private isDoorOpen = false;
  private prevPlateA = false;
  private prevPlateB = false;

  private readonly levers: LeverVisual[] = [];
  private readonly shortcutWalls: ShortcutWallVisual[] = [];
  private readonly transitions: TransitionVisual[] = [];
  private readonly checkpoints: CheckpointVisual[] = [];
  private readonly secrets: SecretVisual[] = [];
  private trainingRig: Phaser.GameObjects.Container | null = null;
  private trainingRune: Phaser.GameObjects.Arc | null = null;
  private lastTrainingHitTimestamp = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly blueprint: RoomBlueprint,
    solidGroup: Phaser.Physics.Arcade.StaticGroup
  ) {
    const pA = blueprint.plates[0] ?? null;
    const pB = blueprint.plates[1] ?? null;

    if (pA) {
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
    }

    if (pB) {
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
    }

    // Sealed Ancient Door (optional in interconnected non-door regions)
    if (blueprint.door) {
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

      if (pA) {
        this.conduitA = this.track(scene.add.graphics().setDepth(3));
        this.drawConduit(
          this.conduitA,
          pA.x,
          pA.y + pA.height,
          d.x - 10,
          d.y + 88,
          false
        );
      }
      if (pB) {
        this.conduitB = this.track(scene.add.graphics().setDepth(3));
        this.drawConduit(
          this.conduitB,
          pB.x,
          pB.y + pB.height,
          d.x - 10,
          d.y + 132,
          false
        );
      }
    }

    // Resonance Crystal (optional)
    if (blueprint.crystal) {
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
    }

    // Mechanical Levers
    for (const lv of blueprint.levers ?? []) {
      this.track(
        scene.add.circle(lv.x, lv.y - 14, 28, 0x2dd4bf, 0.1).setDepth(3)
      );
      this.track(
        scene.add
          .rectangle(lv.x, lv.y - 8, 36, 16, 0x1c2b33)
          .setStrokeStyle(1.5, 0x456b78, 0.9)
          .setDepth(4)
      );
      const handle = this.track(
        scene.add
          .rectangle(lv.x, lv.y - 14, 6, 36, 0x64748b)
          .setOrigin(0.5, 1)
          .setAngle(-28)
          .setStrokeStyle(1, 0x94a3b8, 0.85)
          .setDepth(5)
      );
      const orb = this.track(
        scene.add
          .circle(lv.x, lv.y - 50, 7, 0x1e3a46, 0.9)
          .setStrokeStyle(1.5, 0x5eead4, 0.65)
          .setDepth(6)
      );
      this.levers.push({
        id: lv.id,
        x: lv.x,
        flagId: lv.flagId,
        handle,
        orb,
        activated: false,
      });
    }

    // Unlockable Shortcut Walls / Gates / Root Barriers
    for (const sw of blueprint.shortcutWalls ?? []) {
      const centerY = sw.y + sw.height / 2;
      const fill =
        sw.kind === "gate"
          ? 0x15222b
          : sw.kind === "root_barrier"
            ? 0x1a261f
            : 0x222933;
      const stroke =
        sw.kind === "gate"
          ? 0x5eead4
          : sw.kind === "root_barrier"
            ? 0x4ade80
            : 0xf59e0b;

      const wallRect = this.track(
        scene.add
          .rectangle(sw.x, centerY, sw.width, sw.height, fill, 0.95)
          .setStrokeStyle(2, stroke, 0.78)
          .setDepth(5)
      );
      scene.physics.add.existing(wallRect, true);
      solidGroup.add(wallRect);
      const body = wallRect.body as Phaser.Physics.Arcade.StaticBody;

      const detailGfx = this.track(scene.add.graphics().setDepth(6));
      if (sw.kind === "gate") {
        detailGfx.lineStyle(3, 0x67e8f9, 0.48);
        for (let bx = sw.x - sw.width * 0.28; bx <= sw.x + sw.width * 0.28; bx += 12) {
          detailGfx.lineBetween(bx, sw.y + 8, bx, sw.y + sw.height - 8);
        }
      } else {
        detailGfx.lineStyle(2, stroke, 0.72);
        detailGfx.lineBetween(
          sw.x - sw.width * 0.3,
          sw.y + 18,
          sw.x + sw.width * 0.25,
          centerY - 10
        );
        detailGfx.lineBetween(
          sw.x + sw.width * 0.25,
          centerY - 10,
          sw.x - sw.width * 0.2,
          sw.y + sw.height - 20
        );
        detailGfx.lineBetween(
          sw.x - sw.width * 0.1,
          centerY + 8,
          sw.x + sw.width * 0.32,
          sw.y + sw.height * 0.72
        );
      }

      this.shortcutWalls.push({
        id: sw.id,
        x: sw.x,
        flagId: sw.flagId,
        kind: sw.kind,
        wallRect,
        detailGfx,
        body,
        isOpen: false,
      });
    }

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

    // Sanctuary Echo Claw Training Target
    if (blueprint.trainingTarget) {
      const tt = blueprint.trainingTarget;
      const rig = this.track(scene.add.container(tt.x, tt.y).setDepth(6));
      const gfx = scene.add.graphics();
      // Carved root post & crossbeam
      gfx.fillStyle(0x2a1c14, 1);
      gfx.fillRoundedRect(-6, -68, 12, 68, 4);
      gfx.fillStyle(0x3a261a, 1);
      gfx.fillRoundedRect(-22, -52, 44, 10, 4);
      // Woven bark husk bolster
      gfx.fillStyle(0x4b3523, 1);
      gfx.fillRoundedRect(-17, -64, 34, 40, 8);
      gfx.lineStyle(1.8, 0x926841, 0.85);
      gfx.strokeRoundedRect(-17, -64, 34, 40, 8);
      // Rope binding bands
      gfx.lineStyle(2, 0x785a3c, 0.9);
      gfx.lineBetween(-16, -50, 16, -50);
      gfx.lineBetween(-16, -34, 16, -34);

      const rune = scene.add
        .circle(0, -44, 8, 0xf59e0b, 0.72)
        .setStrokeStyle(1.5, 0xfef3c7, 0.85);
      rig.add([gfx, rune]);
      this.trainingRig = rig;
      this.trainingRune = rune;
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
        hazardGlow.fillStyle(0xa7f3d0, 0.72);
        for (let bx = h.x + 14; bx < h.x + h.width - 10; bx += 26) {
          hazardGlow.fillCircle(bx, h.y + 6, 2.5);
        }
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

    // Multi-directional Room Transitions (East, West, Shaft Up, Drop Down, Secret)
    for (const t of blueprint.transitions) {
      const dir = t.direction;
      const isBack = dir === "west" || t.id === "back_portal";
      const isVertical = dir === "shaft_up" || dir === "drop_down" || dir === "north" || dir === "south";
      const isSecret = dir === "secret" || t.id.includes("secret");
      const isShelter = Boolean(blueprint.isShelter);
      const borderColor = isSecret
        ? 0x38bdf8
        : isVertical
          ? isShelter ? 0x5eead4 : 0x67e8f9
          : isBack
            ? 0x64748b
            : isShelter ? 0xd97706 : 0x2dd4bf;

      const arch = this.track(
        scene.add
          .rectangle(
            t.x,
            t.y + t.height / 2,
            t.width,
            t.height,
            isShelter ? 0x0b1518 : 0x0b262e,
            isShelter ? 0.22 : 0.42
          )
          .setStrokeStyle(isShelter ? 1.2 : 2, borderColor, isShelter ? 0.28 : 0.58)
          .setDepth(4)
      );

      // Subtle directional chevron indicator
      if (isVertical) {
        const dirGfx = this.track(scene.add.graphics().setDepth(5));
        dirGfx.lineStyle(2.5, borderColor, 0.78);
        const cy = t.y + t.height * 0.5;
        const pointUp = dir === "shaft_up" || dir === "north";
        const dy = pointUp ? -10 : 10;
        dirGfx.beginPath();
        dirGfx.moveTo(t.x - 14, cy - dy * 0.5);
        dirGfx.lineTo(t.x, cy + dy);
        dirGfx.lineTo(t.x + 14, cy - dy * 0.5);
        dirGfx.strokePath();
      } else if (dir === "east" || dir === "west") {
        const dirGfx = this.track(scene.add.graphics().setDepth(5));
        dirGfx.lineStyle(2, borderColor, 0.58);
        const cy = t.y + t.height * 0.5;
        const dx = dir === "east" ? 8 : -8;
        dirGfx.beginPath();
        dirGfx.moveTo(t.x - dx * 0.6, cy - 11);
        dirGfx.lineTo(t.x + dx, cy);
        dirGfx.lineTo(t.x - dx * 0.6, cy + 11);
        dirGfx.strokePath();
      }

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
        x: t.x,
        requiresDoor: t.requiresDoor,
        requiredFlag: t.requiredFlag,
        direction: t.direction,
        arch,
        lanternLeft,
        lanternRight,
      });
    }
  }

  applySnapshot(snapshot: WorldSnapshot, listenerX?: number): void {
    const defaultRefX =
      this.blueprint.door?.x ??
      this.blueprint.levers?.[0]?.x ??
      this.blueprint.worldWidth * 0.5;
    const refX = listenerX ?? defaultRefX;

    // Optional plates + sealed door
    const pA = this.blueprint.plates[0] ?? null;
    const pB = this.blueprint.plates[1] ?? null;
    const activeA = snapshot.plates.plateA || snapshot.doorOpen;
    const activeB = snapshot.plates.plateB || snapshot.doorOpen;

    if (pA && this.plateABox && this.plateAGlow) {
      if (activeA !== this.prevPlateA) {
        this.prevPlateA = activeA;
        GameSoundEffects.playPlateToggle(activeA, pA.x, refX);
      }
      this.plateABox.setFillStyle(activeA ? 0x5eead4 : 0x162a33);
      this.plateAGlow.setAlpha(activeA ? 0.45 : 0.14);
      if (this.conduitA && this.blueprint.door) {
        this.drawConduit(
          this.conduitA,
          pA.x,
          pA.y + pA.height,
          this.blueprint.door.x - 10,
          this.blueprint.door.y + 88,
          activeA
        );
      }
    }

    if (pB && this.plateBBox && this.plateBGlow) {
      if (activeB !== this.prevPlateB) {
        this.prevPlateB = activeB;
        GameSoundEffects.playPlateToggle(activeB, pB.x, refX);
      }
      this.plateBBox.setFillStyle(activeB ? 0x5eead4 : 0x162a33);
      this.plateBGlow.setAlpha(activeB ? 0.45 : 0.14);
      if (this.conduitB && this.blueprint.door) {
        this.drawConduit(
          this.conduitB,
          pB.x,
          pB.y + pB.height,
          this.blueprint.door.x - 10,
          this.blueprint.door.y + 132,
          activeB
        );
      }
    }

    if (this.doorSealLeft && this.doorSealRight) {
      this.doorSealLeft.setFillStyle(activeA ? 0x67e8f9 : 0x1e3a46, 1);
      this.doorSealRight.setFillStyle(activeB ? 0x5eead4 : 0x1e3a46, 1);
    }

    if (this.crystalShape && this.crystalHalo) {
      if (snapshot.crystalActive) {
        this.crystalShape.setFillStyle(0x164e63, 0.95);
        this.crystalShape.setStrokeStyle(2, 0x67e8f9, 0.95);
        this.crystalHalo.setAlpha(0.2);
      } else {
        this.crystalShape.setFillStyle(0x0f172a, 0.7);
        this.crystalShape.setStrokeStyle(1.5, 0x475569, 0.7);
        this.crystalHalo.setAlpha(0.04);
      }
    }

    if (this.blueprint.door && this.doorRect && this.doorBody && snapshot.doorOpen && !this.isDoorOpen) {
      this.isDoorOpen = true;
      this.doorBody.enable = false;
      this.doorRect.setStrokeStyle(2.5, 0x67e8f9, 1);
      GameSoundEffects.playDoorOpen(this.blueprint.door.x, refX);
      const targets: Phaser.GameObjects.GameObject[] = [this.doorRect];
      if (this.doorSealLeft) targets.push(this.doorSealLeft);
      if (this.doorSealRight) targets.push(this.doorSealRight);
      this.scene.tweens.add({
        targets,
        y: `-=${Math.abs(this.doorRect.y - this.doorOpenY)}`,
        alpha: 0.3,
        duration: 520,
        ease: "Cubic.easeOut",
      });
    }

    // Mechanical levers synced with persistent world state
    for (const lv of this.levers) {
      const isActivated = hasWorldFlag(snapshot, lv.flagId);
      if (isActivated && !lv.activated) {
        lv.activated = true;
        lv.orb.setFillStyle(0x5eead4, 1);
        GameSoundEffects.playPlateToggle(true, lv.x, refX);
        this.scene.tweens.add({
          targets: lv.handle,
          angle: 28,
          duration: 240,
          ease: "Back.easeOut",
        });
      }
    }

    // Unlockable shortcut walls & gates synced with persistent world state
    for (const sw of this.shortcutWalls) {
      const shouldBeOpen = hasWorldFlag(snapshot, sw.flagId);
      if (shouldBeOpen && !sw.isOpen) {
        sw.isOpen = true;
        sw.body.enable = false;
        GameSoundEffects.playDoorOpen(sw.x, refX);
        if (sw.kind === "gate") {
          this.scene.tweens.add({
            targets: [sw.wallRect, sw.detailGfx],
            y: "-=150",
            alpha: 0.18,
            duration: 460,
            ease: "Cubic.easeOut",
          });
        } else {
          this.scene.tweens.add({
            targets: [sw.wallRect, sw.detailGfx],
            alpha: 0.12,
            scaleY: 0.25,
            duration: 380,
            ease: "Quad.easeOut",
          });
        }
      }
    }

    for (const cp of this.checkpoints) {
      const lit = snapshot.activeCheckpointId === cp.id;
      cp.beacon.setFillStyle(lit ? 0x5eead4 : 0x1e3a46, 1);
    }

    if (
      snapshot.trainingTarget &&
      snapshot.trainingTarget.lastHitTime > this.lastTrainingHitTimestamp
    ) {
      this.lastTrainingHitTimestamp = snapshot.trainingTarget.lastHitTime;
      this.triggerTrainingHit();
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
      const unlocked =
        (!tr.requiresDoor || snapshot.doorOpen) &&
        (!tr.requiredFlag || hasWorldFlag(snapshot, tr.requiredFlag));
      const isShelter = Boolean(this.blueprint.isShelter);
      const strokeColor =
        tr.direction === "secret"
          ? 0x38bdf8
          : tr.direction === "shaft_up" || tr.direction === "drop_down"
            ? 0x5eead4
            : isShelter ? 0xf59e0b : 0x5eead4;

      if (tr.id === "exit_portal") {
        tr.lanternLeft.setFillStyle(atGateCount >= 1 ? (isShelter ? 0xfbbf24 : 0x67e8f9) : 0x1e3a46, 1);
        tr.lanternRight.setFillStyle(atGateCount >= 2 ? (isShelter ? 0xfde68a : 0x5eead4) : 0x1e3a46, 1);
      } else {
        tr.lanternLeft.setFillStyle(unlocked ? strokeColor : 0x1e3a46, 0.85);
        tr.lanternRight.setFillStyle(atGateCount >= 1 && unlocked ? strokeColor : 0x1e3a46, 0.85);
      }

      tr.arch.setStrokeStyle(
        isShelter ? 1.2 : unlocked ? 2.5 : 1.5,
        unlocked ? strokeColor : 0x334155,
        isShelter ? (unlocked ? 0.34 : 0.18) : unlocked ? 0.88 : 0.45
      );
    }
  }

  playCrystalPulse(listenerX?: number): void {
    if (!this.crystalShape) return;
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

  triggerTrainingHit(accentColor = 0x67e8f9): void {
    if (!this.trainingRig || !this.trainingRune) {
      return;
    }
    this.trainingRune.setFillStyle(accentColor, 1);
    this.scene.tweens.killTweensOf(this.trainingRig);
    this.trainingRig.setAngle(0);
    this.scene.tweens.add({
      targets: this.trainingRig,
      angle: 11,
      duration: 75,
      yoyo: true,
      repeat: 1,
      ease: "Sine.easeOut",
      onComplete: () => {
        this.trainingRig?.setAngle(0);
        this.trainingRune?.setFillStyle(0xf59e0b, 0.72);
      },
    });
  }

  destroy(): void {
    this.trainingRig = null;
    this.trainingRune = null;
    for (const obj of this.ownedObjects) {
      obj.destroy();
    }
    this.ownedObjects.length = 0;
    this.levers.length = 0;
    this.shortcutWalls.length = 0;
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
