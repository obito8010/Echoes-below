import Phaser from "phaser";

export const FINNEAS_ATLAS_KEY = "finneas_atlas";

export type FinneasMerchantMode = "standing" | "seated";

export type FinneasReactionKind =
  | "shop_open"
  | "shop_close"
  | "select_echo_sword"
  | "select_echo_dagger"
  | "select_echo_amplifier"
  | "select_heart_container"
  | "purchase_success"
  | "purchase_fail";

type AnimStep = {
  frame: string;
  durationMs: number;
};

// Strictly separated FULL-BODY STANDING sequences (feet & legs always visible!)
const STANDING_SEQUENCES: Record<string, AnimStep[]> = {
  stand_look_left: [
    { frame: "idle_front", durationMs: 260 },
    { frame: "turn_left", durationMs: 240 },
    { frame: "look_left", durationMs: 1100 },
    { frame: "turn_left", durationMs: 240 },
    { frame: "return_center", durationMs: 260 },
  ],
  stand_look_right: [
    { frame: "idle_front", durationMs: 260 },
    { frame: "turn_right", durationMs: 240 },
    { frame: "look_right", durationMs: 1100 },
    { frame: "turn_right", durationMs: 240 },
    { frame: "return_center", durationMs: 260 },
  ],
  stand_inspect_shard: [
    { frame: "turn_left", durationMs: 260 },
    { frame: "act_lantern", durationMs: 1350 },
    { frame: "return_center", durationMs: 320 },
  ],
  stand_check_lantern: [
    { frame: "idle_front", durationMs: 260 },
    { frame: "act_lantern", durationMs: 1850 },
    { frame: "return_center", durationMs: 360 },
  ],
  stand_count_shards: [
    { frame: "turn_right", durationMs: 320 },
    { frame: "idle_front", durationMs: 650 },
    { frame: "turn_left", durationMs: 320 },
    { frame: "return_center", durationMs: 360 },
  ],
  welcome_player: [
    { frame: "act_shrug", durationMs: 750 },
    { frame: "idle_front", durationMs: 650 },
  ],
  shop_open: [
    { frame: "act_shrug", durationMs: 850 },
    { frame: "idle_front", durationMs: 650 },
  ],
  shop_close: [
    { frame: "act_shrug", durationMs: 750 },
    { frame: "idle_front", durationMs: 450 },
  ],
  select_echo_sword: [
    { frame: "act_shrug", durationMs: 700 },
    { frame: "idle_front", durationMs: 550 },
  ],
  select_echo_dagger: [
    { frame: "turn_left", durationMs: 550 },
    { frame: "return_center", durationMs: 550 },
  ],
  select_echo_amplifier: [
    { frame: "act_lantern", durationMs: 1150 },
    { frame: "idle_front", durationMs: 450 },
  ],
  select_heart_container: [
    { frame: "act_shrug", durationMs: 750 },
    { frame: "idle_front", durationMs: 550 },
  ],
  purchase_success: [
    { frame: "act_shrug", durationMs: 800 },
    { frame: "act_lantern", durationMs: 750 },
    { frame: "idle_front", durationMs: 450 },
  ],
  purchase_fail: [
    { frame: "act_shrug", durationMs: 1200 },
    { frame: "idle_front", durationMs: 550 },
  ],
};

// Strictly separated SEATED sequences (used only on the stump!)
const SEATED_SEQUENCES: Record<string, AnimStep[]> = {
  seat_inspect_relic: [
    { frame: "seat_idle", durationMs: 320 },
    { frame: "seat_reach", durationMs: 420 },
    { frame: "seat_relic", durationMs: 650 },
    { frame: "seat_lift", durationMs: 650 },
    { frame: "seat_loupe", durationMs: 950 },
    { frame: "seat_facets", durationMs: 850 },
    { frame: "seat_nod", durationMs: 520 },
    { frame: "seat_settle", durationMs: 420 },
  ],
  seat_read_book: [
    { frame: "sit_stump", durationMs: 360 },
    { frame: "sit_book", durationMs: 2200 },
    { frame: "sit_chin", durationMs: 1350 },
    { frame: "sit_book", durationMs: 1500 },
    { frame: "sit_stump", durationMs: 360 },
  ],
  seat_count_shards: [
    { frame: "sit_stump", durationMs: 320 },
    { frame: "act_count", durationMs: 1850 },
    { frame: "sit_shard", durationMs: 1050 },
    { frame: "sit_stump", durationMs: 360 },
  ],
  seat_look_around: [
    { frame: "seat_center", durationMs: 280 },
    { frame: "seat_turn_left", durationMs: 260 },
    { frame: "seat_look_left", durationMs: 950 },
    { frame: "seat_return_l", durationMs: 260 },
    { frame: "seat_idle_2", durationMs: 320 },
    { frame: "seat_turn_right", durationMs: 260 },
    { frame: "seat_look_right", durationMs: 950 },
    { frame: "seat_return_r", durationMs: 260 },
  ],
  seat_wake_startled: [
    { frame: "act_wake", durationMs: 900 },
    { frame: "sit_monocle", durationMs: 550 },
  ],
};

const STANDING_IDLE_POOL = [
  "stand_look_left",
  "stand_look_right",
  "stand_inspect_shard",
  "stand_check_lantern",
  "stand_count_shards",
];

const SEATED_IDLE_POOL = [
  "seat_inspect_relic",
  "seat_read_book",
  "seat_count_shards",
  "seat_look_around",
];

/**
 * Finneas the Rootmonger NPC renderer and autonomous behaviour controller.
 * Enforces two strictly mutually exclusive presentation modes:
 *  - STANDING MERCHANT behind the right-hand counter (stump stays empty)
 *  - SEATED MERCHANT on the wooden stump (never shown simultaneously with standing)
 */
export class FinneasNpcView {
  private readonly container: Phaser.GameObjects.Container;
  private readonly sprite: Phaser.GameObjects.Sprite | null = null;
  private readonly stumpSprite: Phaser.GameObjects.Image | null = null;
  private readonly shadow: Phaser.GameObjects.Ellipse;
  private readonly lanternGlow: Phaser.GameObjects.Ellipse;
  private readonly shardGlow: Phaser.GameObjects.Ellipse;

  private readonly counterPos: { x: number; y: number };
  private readonly stumpPos: { x: number; y: number };
  private readonly standingSize = 148;
  private readonly seatedSize = 132;

  private mode: FinneasMerchantMode = "standing";
  private activeSeqName: string | null = null;
  private activeSeqLocked = false;
  private seqIndex = 0;
  private seqTimerMs = 0;
  private lastIdleActivity = "";
  private nextActivityCountdownMs = 3200;
  private aloneDurationMs = 0;
  private sleeping = false;
  private wasPlayerNear = false;
  private sleepZTimerMs = 0;
  private elapsedMs = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    counterX = 1090,
    counterY = 580,
    stumpX = 1005,
    stumpY = 582,
    initialMode?: FinneasMerchantMode
  ) {
    this.counterPos = { x: counterX, y: counterY };
    this.stumpPos = { x: stumpX, y: stumpY };
    this.mode = initialMode ?? (Math.random() < 0.5 ? "standing" : "seated");

    // Standalone empty stump placed at the blue-marked floor spot
    if (scene.textures.exists("shop_stump_front")) {
      this.stumpSprite = scene.add
        .image(stumpX, stumpY, "shop_stump_front")
        .setOrigin(0.5, 0.96)
        .setDisplaySize(78, 50)
        .setDepth(-0.45);
    }

    this.container = scene.add
      .container(counterX, counterY)
      .setDepth(-0.9);
    this.shadow = scene.add.ellipse(0, 1, 74, 15, 0x050708, 0.48);
    this.lanternGlow = scene.add
      .ellipse(-18, -56, 92, 92, 0xfbbf24, 0.2)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.shardGlow = scene.add
      .ellipse(18, -74, 56, 56, 0x67e8f9, 0.0)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.container.add([this.shadow, this.lanternGlow, this.shardGlow]);

    if (scene.textures.exists(FINNEAS_ATLAS_KEY)) {
      this.sprite = scene.add
        .sprite(0, 0, FINNEAS_ATLAS_KEY, this.mode === "standing" ? "idle_front" : "seat_idle")
        .setOrigin(0.5, 0.98)
        .setDisplaySize(
          this.mode === "standing" ? this.standingSize : this.seatedSize,
          this.mode === "standing" ? this.standingSize : this.seatedSize
        );
      this.container.add(this.sprite);
    }
    this.applyModeVisuals();
  }

  getDebugInfo(): { mode: string; frame: string; seq: string | null } {
    return {
      mode: this.mode,
      frame: this.sprite?.frame?.name ?? "none",
      seq: this.activeSeqName,
    };
  }

  getDisplayObject(): Phaser.GameObjects.Container {
    return this.container;
  }

  getStumpDisplayObject(): Phaser.GameObjects.Image | null {
    return this.stumpSprite;
  }

  getMode(): FinneasMerchantMode {
    return this.mode;
  }

  /**
   * Switches cleanly between STANDING (behind counter) and SEATED (on stump),
   * never displaying both simultaneously.
   */
  setMode(nextMode: FinneasMerchantMode, immediate = false): void {
    if (this.mode === nextMode && !immediate) return;
    this.mode = nextMode;
    this.sleeping = false;
    this.activeSeqName = null;
    this.activeSeqLocked = false;
    this.seqIndex = 0;
    this.seqTimerMs = 0;

    this.applyModeVisuals();
    this.setFrame(nextMode === "standing" ? "idle_front" : "seat_idle");

    if (!immediate && this.sprite) {
      this.scene.tweens.killTweensOf(this.container);
      this.container.setAlpha(0.35);
      this.scene.tweens.add({
        targets: this.container,
        alpha: 1,
        duration: 200,
        ease: "Sine.Out",
      });
    }
  }

  triggerReaction(kind: FinneasReactionKind): void {
    this.aloneDurationMs = 0;
    if (this.mode !== "standing") {
      this.setMode("standing", false);
    }
    this.startSequence(kind, true);
  }

  triggerSeatedActivity(seqName: keyof typeof SEATED_SEQUENCES = "seat_read_book"): void {
    if (this.mode !== "seated") {
      this.setMode("seated", true);
    }
    this.startSequence(seqName, false);
  }

  update(deltaMs: number, nearestPlayerDist: number, isShopOpen: boolean): void {
    this.elapsedMs += deltaMs;
    const t = this.elapsedMs * 0.001;
    const isNear = nearestPlayerDist <= 185;

    // Approach & welcoming transition (stay in initial working mode until player approaches or interacts!)
    if (isNear || isShopOpen) {
      this.aloneDurationMs = 0;
      if (this.mode === "seated" && !this.activeSeqLocked) {
        if (this.sleeping) {
          this.sleeping = false;
          this.startSequence("seat_wake_startled", true);
        } else {
          this.setMode("standing", false);
          if (!isShopOpen) {
            this.startSequence("welcome_player", true);
          }
        }
      } else if (this.mode === "standing" && !this.wasPlayerNear && !this.activeSeqLocked && !isShopOpen) {
        this.startSequence("welcome_player", true);
      }
    } else {
      this.aloneDurationMs += deltaMs;
    }
    this.wasPlayerNear = isNear;

    // Advance active animation sequence strictly within current mode
    const seqMap = this.mode === "standing" ? STANDING_SEQUENCES : SEATED_SEQUENCES;
    if (this.activeSeqName) {
      const seq = seqMap[this.activeSeqName];
      if (!seq || seq.length === 0) {
        this.activeSeqName = null;
        this.activeSeqLocked = false;
      } else {
        this.seqTimerMs += deltaMs;
        const step = seq[this.seqIndex];
        if (this.seqTimerMs >= step.durationMs) {
          this.seqTimerMs = 0;
          this.seqIndex += 1;
          if (this.seqIndex >= seq.length) {
            const finished = this.activeSeqName;
            this.activeSeqName = null;
            this.activeSeqLocked = false;
            if (finished === "seat_wake_startled") {
              this.setMode("standing", false);
              this.startSequence("welcome_player", false);
            } else {
              this.setFrame(
                this.mode === "standing"
                  ? "idle_front"
                  : "seat_idle"
              );
              this.nextActivityCountdownMs = Phaser.Math.Between(5000, 10500);
            }
          } else {
            this.setFrame(seq[this.seqIndex].frame);
          }
        }
      }
    } else if (this.sleeping && this.mode === "seated") {
      this.setFrame("act_sleep");
      this.sleepZTimerMs += deltaMs;
      if (this.sleepZTimerMs >= 1450) {
        this.sleepZTimerMs = 0;
        const zTxt = this.scene.add
          .text(this.stumpPos.x + 18, this.stumpPos.y - 108, "z", {
            fontFamily: "Georgia, serif",
            fontSize: "14px",
            color: "#cbd5e1",
          })
          .setAlpha(0.75)
          .setDepth(2);
        this.scene.tweens.add({
          targets: zTxt,
          x: zTxt.x + 14,
          y: zTxt.y - 26,
          alpha: 0,
          duration: 1200,
          onComplete: () => zTxt.destroy(),
        });
      }
    } else if (isShopOpen && this.mode === "standing") {
      this.setFrame("idle_front");
    } else {
      this.nextActivityCountdownMs -= deltaMs;
      if (this.nextActivityCountdownMs <= 0) {
        if (this.mode === "seated" && this.aloneDurationMs >= 26000) {
          this.sleeping = true;
          this.setFrame("act_sleep");
        } else {
          const pool = this.mode === "standing" ? STANDING_IDLE_POOL : SEATED_IDLE_POOL;
          const filtered = pool.filter((c) => c !== this.lastIdleActivity);
          const pick = filtered[Math.floor(Math.random() * filtered.length)] ?? pool[0];
          this.lastIdleActivity = pick;
          this.startSequence(pick, false);
        }
      }
    }

    // Continuous subtle breathing + pose-matched glow
    if (this.sprite) {
      const baseSz = this.mode === "standing" ? this.standingSize : this.seatedSize;
      const breathSpeed = this.sleeping ? 1.35 : 2.25;
      const breathAmp = this.sleeping ? 0.016 : 0.011;
      const sy = 1 + Math.sin(t * breathSpeed) * breathAmp;
      const sx = 1 - Math.sin(t * breathSpeed) * (breathAmp * 0.6);
      this.sprite.setDisplaySize(baseSz * sx, baseSz * sy);

      const curFrame = this.sprite.frame?.name ?? "idle_front";
      const lanternBoost = curFrame === "act_lantern" ? 0.42 : 0.16;
      this.lanternGlow.setAlpha(lanternBoost + Math.sin(t * 2.5) * 0.04);
      const shardActive =
        curFrame === "talk_shard" ||
        curFrame === "sit_shard" ||
        curFrame === "seat_relic" ||
        curFrame === "seat_lift" ||
        curFrame === "seat_facets" ||
        curFrame === "act_count";
      this.shardGlow.setAlpha(shardActive ? 0.24 + Math.sin(t * 3.1) * 0.07 : 0);
    }
  }

  private applyModeVisuals(): void {
    if (this.mode === "standing") {
      // Full-body Finneas standing in the open counter booth, feet grounded on y=580
      this.container.setPosition(this.counterPos.x, this.counterPos.y).setDepth(-0.8);
      this.shadow.setVisible(true);
      this.stumpSprite?.setVisible(true);
    } else {
      // Seated on the wooden stump in front-left of counter
      this.container.setPosition(this.stumpPos.x, this.stumpPos.y).setDepth(-0.4);
      this.shadow.setVisible(true);
      this.stumpSprite?.setVisible(false);
    }
  }

  private startSequence(seqName: string, locked: boolean): void {
    const seqMap = this.mode === "standing" ? STANDING_SEQUENCES : SEATED_SEQUENCES;
    const seq = seqMap[seqName];
    if (!seq || seq.length === 0) return;
    this.activeSeqName = seqName;
    this.activeSeqLocked = locked;
    this.seqIndex = 0;
    this.seqTimerMs = 0;
    this.setFrame(seq[0].frame);
  }

  private setFrame(frameName: string): void {
    if (!this.sprite) return;
    if (this.sprite.frame?.name !== frameName && this.scene.textures.get(FINNEAS_ATLAS_KEY).has(frameName)) {
      this.sprite.setFrame(frameName);
    }
    this.sprite.y = 0;
  }

  destroy(): void {
    this.container.destroy();
    this.stumpSprite?.destroy();
  }
}
