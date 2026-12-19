import Phaser from "phaser";
import type { MovementInput } from "../movement/PlayerController";

export type ExtendedControlsSnapshot = {
  movement: MovementInput;
  verticalMove: -1 | 0 | 1;
  walkHeld: boolean;
  crouchHeld: boolean;
  jumpOffClimbPressed: boolean;
  interactPressed: boolean;
  attackPressed: boolean;
  throwPebblePressed: boolean;
  hurtTestPressed: boolean;
  soundTestPressed: boolean;
  switchPressed: boolean;
  mapTogglePressed: boolean;
  mapClosePressed: boolean;
};

export type SingleCharacterControls = {
  movement: MovementInput;
  verticalMove: -1 | 0 | 1;
  crouchHeld: boolean;
  jumpOffClimbPressed?: boolean;
  interactPressed: boolean;
  attackPressed?: boolean;
};

export type DualPlayerControlsSnapshot = {
  player1: SingleCharacterControls;
  player2: SingleCharacterControls;
  switchCameraPressed: boolean;
  mapTogglePressed: boolean;
  mapClosePressed: boolean;
};

/**
 * Reads desktop keyboard controls into clean movement and action snapshots.
 */
export class KeyboardInput {
  private readonly leftKey: Phaser.Input.Keyboard.Key;
  private readonly rightKey: Phaser.Input.Keyboard.Key;
  private readonly aKey: Phaser.Input.Keyboard.Key;
  private readonly dKey: Phaser.Input.Keyboard.Key;
  private readonly upKey: Phaser.Input.Keyboard.Key;
  private readonly wKey: Phaser.Input.Keyboard.Key;
  private readonly downKey: Phaser.Input.Keyboard.Key;
  private readonly sKey: Phaser.Input.Keyboard.Key;
  private readonly spaceKey: Phaser.Input.Keyboard.Key;
  private readonly shiftKey: Phaser.Input.Keyboard.Key;
  private readonly interactKey: Phaser.Input.Keyboard.Key;
  private readonly throwKey: Phaser.Input.Keyboard.Key;
  private readonly hurtKey: Phaser.Input.Keyboard.Key;
  private readonly soundKey: Phaser.Input.Keyboard.Key;
  private readonly switchKey: Phaser.Input.Keyboard.Key;
  private readonly mapKey: Phaser.Input.Keyboard.Key;
  private readonly escKey: Phaser.Input.Keyboard.Key;
  private readonly hP2LeftKey: Phaser.Input.Keyboard.Key;
  private readonly kP2RightKey: Phaser.Input.Keyboard.Key;
  private readonly uP2JumpKey: Phaser.Input.Keyboard.Key;
  private readonly jP2ActionKey: Phaser.Input.Keyboard.Key;
  private readonly qAttackKey: Phaser.Input.Keyboard.Key;
  private readonly xAttackKey: Phaser.Input.Keyboard.Key;
  private readonly oP2AttackKey: Phaser.Input.Keyboard.Key;
  private readonly iP2AttackKey: Phaser.Input.Keyboard.Key;

  private wasJumpHeld = false;
  private wasP1JumpHeld = false;
  private wasP2JumpHeld = false;
  private mapToggleQueued = false;
  private mapCloseQueued = false;

  constructor(scene: Phaser.Scene) {
    const keyboard = scene.input.keyboard;
    if (!keyboard) {
      throw new Error("Keyboard plugin unavailable");
    }

    this.leftKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT);
    this.rightKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT);
    this.aKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A);
    this.dKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D);
    this.upKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.UP);
    this.wKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W);
    this.downKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN);
    this.sKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S);
    this.spaceKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.shiftKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT);
    this.interactKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.E);
    this.throwKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.F);
    this.hurtKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.H);
    this.soundKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.C);
    this.switchKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.TAB);
    this.mapKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.M);
    this.escKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);
    this.hP2LeftKey = this.hurtKey;
    this.kP2RightKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.K);
    this.uP2JumpKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.U);
    this.jP2ActionKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.J);
    this.qAttackKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.Q);
    this.xAttackKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.X);
    this.oP2AttackKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.O);
    this.iP2AttackKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.I);

    keyboard.addCapture([
      Phaser.Input.Keyboard.KeyCodes.TAB,
      Phaser.Input.Keyboard.KeyCodes.SPACE,
      Phaser.Input.Keyboard.KeyCodes.UP,
      Phaser.Input.Keyboard.KeyCodes.DOWN,
      Phaser.Input.Keyboard.KeyCodes.LEFT,
      Phaser.Input.Keyboard.KeyCodes.RIGHT,
    ]);

    if (typeof window !== "undefined") {
      const onWindowKeyDown = (event: KeyboardEvent) => {
        if (event.repeat) {
          return;
        }
        const targetTag = (event.target as HTMLElement | null)?.tagName;
        if (targetTag === "INPUT" || targetTag === "TEXTAREA") {
          return;
        }
        if (event.code === "KeyM" || event.key === "m" || event.key === "M") {
          this.mapToggleQueued = true;
        } else if (event.code === "Escape" || event.key === "Escape") {
          this.mapCloseQueued = true;
        }
      };
      window.addEventListener("keydown", onWindowKeyDown);
      scene.events?.once(Phaser.Scenes.Events.SHUTDOWN, () => {
        window.removeEventListener("keydown", onWindowKeyDown);
      });
    }
  }

  readAll(): ExtendedControlsSnapshot {
    const left = this.leftKey.isDown || this.aKey.isDown;
    const right = this.rightKey.isDown || this.dKey.isDown;
    const up = this.wKey.isDown || this.upKey.isDown;
    const down = this.sKey.isDown || this.downKey.isDown;

    let moveX: -1 | 0 | 1 = 0;
    if (left && !right) {
      moveX = -1;
    } else if (right && !left) {
      moveX = 1;
    }

    let verticalMove: -1 | 0 | 1 = 0;
    if (up && !down) {
      verticalMove = -1;
    } else if (down && !up) {
      verticalMove = 1;
    }

    const walkHeld = this.shiftKey.isDown;
    const crouchHeld = down;

    const jumpHeld = this.spaceKey.isDown || up;
    const jumpPressed = jumpHeld && !this.wasJumpHeld;
    const jumpJustReleased = !jumpHeld && this.wasJumpHeld;
    this.wasJumpHeld = jumpHeld;

    const spacePressed = Phaser.Input.Keyboard.JustDown(this.spaceKey);

    return {
      movement: {
        moveX,
        verticalMove,
        jumpPressed,
        jumpHeld,
        jumpJustReleased,
        speedMultiplier: walkHeld ? 0.45 : 1,
      },
      verticalMove,
      walkHeld,
      crouchHeld,
      jumpOffClimbPressed: spacePressed || (moveX !== 0 && jumpPressed),
      interactPressed: Phaser.Input.Keyboard.JustDown(this.interactKey),
      attackPressed:
        Phaser.Input.Keyboard.JustDown(this.jP2ActionKey) ||
        Phaser.Input.Keyboard.JustDown(this.xAttackKey) ||
        Phaser.Input.Keyboard.JustDown(this.qAttackKey),
      throwPebblePressed: Phaser.Input.Keyboard.JustDown(this.throwKey),
      hurtTestPressed: Phaser.Input.Keyboard.JustDown(this.hurtKey),
      soundTestPressed: Phaser.Input.Keyboard.JustDown(this.soundKey),
      switchPressed: Phaser.Input.Keyboard.JustDown(this.switchKey),
      mapTogglePressed: this.consumeMapToggle(),
      mapClosePressed: this.consumeMapClose(),
    };
  }

  private consumeMapToggle(): boolean {
    const phaserJustDown = Phaser.Input.Keyboard.JustDown(this.mapKey);
    const queued = this.mapToggleQueued;
    this.mapToggleQueued = false;
    return phaserJustDown || queued;
  }

  private consumeMapClose(): boolean {
    const phaserJustDown = Phaser.Input.Keyboard.JustDown(this.escKey);
    const queued = this.mapCloseQueued;
    this.mapCloseQueued = false;
    return phaserJustDown || queued;
  }

  /**
   * Reads independent simultaneous controls for local two-player testing
   * on the same keyboard without conflicts:
   * Player 1: A (left), D (right), W (jump), S (crouch / interact)
   * Player 2: H (left), K (right), U (jump), J (crouch / interact)
   */
  readLocalTwoPlayer(): DualPlayerControlsSnapshot {
    const p1Left = this.aKey.isDown;
    const p1Right = this.dKey.isDown;
    const p1JumpHeld = this.wKey.isDown;
    const p1ActionHeld = this.sKey.isDown;

    const p1JumpPressed = p1JumpHeld && !this.wasP1JumpHeld;
    const p1JumpJustReleased = !p1JumpHeld && this.wasP1JumpHeld;
    this.wasP1JumpHeld = p1JumpHeld;

    const p2Left = this.hP2LeftKey.isDown;
    const p2Right = this.kP2RightKey.isDown;
    const p2JumpHeld = this.uP2JumpKey.isDown;
    const p2ActionHeld = this.jP2ActionKey.isDown;

    const p2JumpPressed = p2JumpHeld && !this.wasP2JumpHeld;
    const p2JumpJustReleased = !p2JumpHeld && this.wasP2JumpHeld;
    this.wasP2JumpHeld = p2JumpHeld;

    const p1MoveX: -1 | 0 | 1 =
      p1Left && !p1Right ? -1 : p1Right && !p1Left ? 1 : 0;
    const p1Vert: -1 | 0 | 1 =
      p1JumpHeld && !p1ActionHeld ? -1 : p1ActionHeld && !p1JumpHeld ? 1 : 0;

    const p2MoveX: -1 | 0 | 1 =
      p2Left && !p2Right ? -1 : p2Right && !p2Left ? 1 : 0;
    const p2Vert: -1 | 0 | 1 =
      p2JumpHeld && !p2ActionHeld ? -1 : p2ActionHeld && !p2JumpHeld ? 1 : 0;

    return {
      player1: {
        movement: {
          moveX: p1MoveX,
          verticalMove: p1Vert,
          jumpPressed: p1JumpPressed,
          jumpHeld: p1JumpHeld,
          jumpJustReleased: p1JumpJustReleased,
          speedMultiplier: 1,
        },
        verticalMove: p1Vert,
        crouchHeld: p1ActionHeld,
        jumpOffClimbPressed: p1MoveX !== 0 && p1JumpPressed,
        interactPressed: Phaser.Input.Keyboard.JustDown(this.sKey),
        attackPressed:
          Phaser.Input.Keyboard.JustDown(this.qAttackKey) ||
          Phaser.Input.Keyboard.JustDown(this.interactKey),
      },
      player2: {
        movement: {
          moveX: p2MoveX,
          verticalMove: p2Vert,
          jumpPressed: p2JumpPressed,
          jumpHeld: p2JumpHeld,
          jumpJustReleased: p2JumpJustReleased,
          speedMultiplier: 1,
        },
        verticalMove: p2Vert,
        crouchHeld: p2ActionHeld,
        jumpOffClimbPressed: p2MoveX !== 0 && p2JumpPressed,
        interactPressed: Phaser.Input.Keyboard.JustDown(this.jP2ActionKey),
        attackPressed:
          Phaser.Input.Keyboard.JustDown(this.oP2AttackKey) ||
          Phaser.Input.Keyboard.JustDown(this.iP2AttackKey),
      },
      switchCameraPressed: Phaser.Input.Keyboard.JustDown(this.switchKey),
      mapTogglePressed: this.consumeMapToggle(),
      mapClosePressed: this.consumeMapClose(),
    };
  }
}
