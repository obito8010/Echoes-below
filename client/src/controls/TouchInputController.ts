import type { SingleCharacterControls } from "./KeyboardInput";

const DEADZONE_NORM = 0.2;
const HORIZONTAL_THRESHOLD = 0.22;
const VERTICAL_THRESHOLD = 0.42;
const CROUCH_VERTICAL_THRESHOLD = 0.68;
const CROUCH_MAX_HORIZONTAL = 0.52;

/**
 * Multitouch mobile control overlay providing a floating/anchored analog
 * joystick on the bottom-left and Jump, Interact, and Echo Claw buttons on the
 * bottom-right, tracking independent pointer IDs so movement and actions work
 * simultaneously without getting stuck on release or focus loss.
 */
export class TouchInputController {
  private readonly root: HTMLDivElement;
  private readonly joystickBase: HTMLDivElement;
  private readonly joystickKnob: HTMLDivElement;
  private readonly upArrow: HTMLSpanElement;
  private readonly rightArrow: HTMLSpanElement;
  private readonly downArrow: HTMLSpanElement;
  private readonly leftArrow: HTMLSpanElement;
  private readonly jumpBtn: HTMLButtonElement;
  private readonly interactBtn: HTMLButtonElement;
  private readonly attackBtn: HTMLButtonElement;

  private joystickPointerId: number | null = null;
  private jumpPointerId: number | null = null;
  private interactPointerId: number | null = null;
  private attackPointerId: number | null = null;

  private joyNormX = 0;
  private joyNormY = 0;
  private joyDistNorm = 0;

  private jumpHeld = false;
  private wasJumpHeld = false;
  private interactQueued = false;
  private attackQueued = false;
  private destroyed = false;

  private readonly onWindowBlur = (): void => {
    this.clearAllPointers();
  };

  private readonly onVisibilityChange = (): void => {
    if (document.hidden) {
      this.clearAllPointers();
    }
  };

  constructor(parent: HTMLElement = document.body) {
    const root = document.createElement("div");
    root.className = "echoes-touch-layer";
    root.dataset.testid = "mobile-touch-controls";

    root.innerHTML = `
      <div class="echoes-touch-left">
        <div class="echoes-joystick-base" data-touch="joystick" aria-label="Movement Joystick">
          <span class="echoes-joystick-arrow is-up" data-joy-arrow="up">
            <svg viewBox="0 0 12 12" fill="currentColor"><path d="M6 2L11 9H1L6 2Z"/></svg>
          </span>
          <span class="echoes-joystick-arrow is-right" data-joy-arrow="right">
            <svg viewBox="0 0 12 12" fill="currentColor"><path d="M10 6L3 11V1L10 6Z"/></svg>
          </span>
          <span class="echoes-joystick-arrow is-down" data-joy-arrow="down">
            <svg viewBox="0 0 12 12" fill="currentColor"><path d="M6 10L1 3H11L6 10Z"/></svg>
          </span>
          <span class="echoes-joystick-arrow is-left" data-joy-arrow="left">
            <svg viewBox="0 0 12 12" fill="currentColor"><path d="M2 6L9 1V11L2 6Z"/></svg>
          </span>
          <div class="echoes-joystick-knob" data-touch="knob"></div>
        </div>
      </div>

      <div class="echoes-touch-right">
        <button type="button" class="echoes-touch-btn echoes-touch-btn-jump" data-touch="jump" aria-label="Jump">
          <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="29" cy="11" r="4" fill="currentColor" stroke="none"/>
            <path d="M26 17L20 24L13 22" stroke-width="3.6"/>
            <path d="M26 17L35 16L39 11" stroke-width="3.6"/>
            <path d="M26 17L22 27L29 33L27 42" stroke-width="3.8"/>
            <path d="M22 27L14 34L9 31" stroke-width="3.8"/>
          </svg>
        </button>

        <button type="button" class="echoes-touch-btn echoes-touch-btn-interact" data-touch="interact" aria-label="Interact">
          <svg viewBox="0 0 36 36" fill="currentColor">
            <path d="M16.5 6.5c.8 0 1.4.6 1.4 1.4v8.4h.9V5.2c0-.8.6-1.4 1.4-1.4s1.4.6 1.4 1.4v11.1h.9V7c0-.8.6-1.4 1.4-1.4s1.4.6 1.4 1.4v10.2h.9v-7c0-.8.6-1.4 1.4-1.4s1.4.6 1.4 1.4v12.1c0 4.8-3.6 8.7-8.2 8.7-3.4 0-6.2-1.8-7.7-4.9l-2.6-5.2c-.4-.8-.1-1.7.7-2.1.7-.4 1.6-.1 2 .6l1.9 3.2V7.9c0-.8.6-1.4 1.4-1.4z"/>
          </svg>
        </button>

        <button type="button" class="echoes-touch-btn echoes-touch-btn-attack" data-touch="attack" aria-label="Echo Claw Attack">
          <svg viewBox="0 0 48 48" fill="currentColor">
            <path d="M10 38C16 25 26 15 39 9C31 18 22 28 14 39C12.8 40.3 9.4 39.2 10 38Z"/>
            <path d="M17 41C24 29 33 19 43 13C36 22 27 32 21 42C19.8 43.2 16.4 42.2 17 41Z"/>
            <path d="M6 31C12 20 21 11 32 6C25 14 17 22 10 32C8.9 33.2 5.4 32.1 6 31Z"/>
          </svg>
        </button>
      </div>
    `;

    parent.appendChild(root);
    this.root = root;
    this.joystickBase = root.querySelector('[data-touch="joystick"]') as HTMLDivElement;
    this.joystickKnob = root.querySelector('[data-touch="knob"]') as HTMLDivElement;
    this.upArrow = root.querySelector('[data-joy-arrow="up"]') as HTMLSpanElement;
    this.rightArrow = root.querySelector('[data-joy-arrow="right"]') as HTMLSpanElement;
    this.downArrow = root.querySelector('[data-joy-arrow="down"]') as HTMLSpanElement;
    this.leftArrow = root.querySelector('[data-joy-arrow="left"]') as HTMLSpanElement;
    this.jumpBtn = root.querySelector('[data-touch="jump"]') as HTMLButtonElement;
    this.interactBtn = root.querySelector('[data-touch="interact"]') as HTMLButtonElement;
    this.attackBtn = root.querySelector('[data-touch="attack"]') as HTMLButtonElement;

    this.bindEvents();
  }

  private bindEvents(): void {
    this.root.addEventListener("contextmenu", (e) => e.preventDefault());

    this.joystickBase.addEventListener("pointerdown", (e) => {
      if (this.destroyed || (this.joystickPointerId !== null && this.joystickPointerId !== e.pointerId)) {
        return;
      }
      e.preventDefault();
      this.joystickPointerId = e.pointerId;
      this.joystickBase.classList.add("is-active");
      try {
        this.joystickBase.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic test pointer events may skip pointer capture
      }
      this.updateJoystickFromClientXY(e.clientX, e.clientY);
    });

    this.joystickBase.addEventListener("pointermove", (e) => {
      if (this.destroyed || e.pointerId !== this.joystickPointerId) {
        return;
      }
      e.preventDefault();
      this.updateJoystickFromClientXY(e.clientX, e.clientY);
    });

    const releaseJoystick = (e: PointerEvent) => {
      if (e.pointerId !== this.joystickPointerId) {
        return;
      }
      this.resetJoystick();
    };
    this.joystickBase.addEventListener("pointerup", releaseJoystick);
    this.joystickBase.addEventListener("pointercancel", releaseJoystick);
    this.joystickBase.addEventListener("lostpointercapture", releaseJoystick);

    this.bindActionButton(
      this.jumpBtn,
      () => this.jumpPointerId,
      (id) => {
        this.jumpPointerId = id;
      },
      (pressed) => {
        this.jumpHeld = pressed;
      }
    );

    this.bindActionButton(
      this.interactBtn,
      () => this.interactPointerId,
      (id) => {
        this.interactPointerId = id;
      },
      (pressed) => {
        if (pressed) {
          this.interactQueued = true;
        }
      }
    );

    this.bindActionButton(
      this.attackBtn,
      () => this.attackPointerId,
      (id) => {
        this.attackPointerId = id;
      },
      (pressed) => {
        if (pressed) {
          this.attackQueued = true;
        }
      }
    );

    window.addEventListener("blur", this.onWindowBlur);
    document.addEventListener("visibilitychange", this.onVisibilityChange);
  }

  private bindActionButton(
    button: HTMLButtonElement,
    getPointerId: () => number | null,
    setPointerId: (id: number | null) => void,
    onStateChange: (pressed: boolean) => void
  ): void {
    button.addEventListener("pointerdown", (e) => {
      if (this.destroyed) {
        return;
      }
      const activeId = getPointerId();
      if (activeId !== null && activeId !== e.pointerId) {
        return;
      }
      e.preventDefault();
      setPointerId(e.pointerId);
      button.classList.add("is-pressed");
      try {
        button.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic test pointer events may skip pointer capture
      }
      onStateChange(true);
    });

    const release = (e: PointerEvent) => {
      if (e.pointerId !== getPointerId()) {
        return;
      }
      setPointerId(null);
      button.classList.remove("is-pressed");
      onStateChange(false);
    };

    button.addEventListener("pointerup", release);
    button.addEventListener("pointercancel", release);
    button.addEventListener("lostpointercapture", release);
  }

  private updateJoystickFromClientXY(clientX: number, clientY: number): void {
    const rect = this.joystickBase.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxTravel = Math.max(24, rect.width * 0.34);

    let dx = clientX - cx;
    let dy = clientY - cy;
    const rawDist = Math.hypot(dx, dy);
    if (rawDist > maxTravel) {
      const scale = maxTravel / rawDist;
      dx *= scale;
      dy *= scale;
    }

    this.joyNormX = dx / maxTravel;
    this.joyNormY = dy / maxTravel;
    this.joyDistNorm = Math.min(1, rawDist / maxTravel);

    this.joystickKnob.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;

    const active = this.joyDistNorm >= DEADZONE_NORM;
    this.upArrow.classList.toggle("is-lit", active && this.joyNormY < -VERTICAL_THRESHOLD);
    this.downArrow.classList.toggle("is-lit", active && this.joyNormY > VERTICAL_THRESHOLD);
    this.leftArrow.classList.toggle("is-lit", active && this.joyNormX < -HORIZONTAL_THRESHOLD);
    this.rightArrow.classList.toggle("is-lit", active && this.joyNormX > HORIZONTAL_THRESHOLD);
  }

  private resetJoystick(): void {
    this.joystickPointerId = null;
    this.joyNormX = 0;
    this.joyNormY = 0;
    this.joyDistNorm = 0;
    this.joystickBase.classList.remove("is-active");
    this.joystickKnob.style.transform = "translate3d(0, 0, 0)";
    this.upArrow.classList.remove("is-lit");
    this.rightArrow.classList.remove("is-lit");
    this.downArrow.classList.remove("is-lit");
    this.leftArrow.classList.remove("is-lit");
  }

  clearAllPointers(): void {
    this.resetJoystick();
    this.jumpPointerId = null;
    this.interactPointerId = null;
    this.attackPointerId = null;
    this.jumpHeld = false;
    this.wasJumpHeld = false;
    this.interactQueued = false;
    this.attackQueued = false;
    this.jumpBtn.classList.remove("is-pressed");
    this.interactBtn.classList.remove("is-pressed");
    this.attackBtn.classList.remove("is-pressed");
  }

  setVisible(visible: boolean): void {
    if (this.destroyed) {
      return;
    }
    this.root.hidden = !visible;
    if (!visible) {
      this.clearAllPointers();
    }
  }

  consumeSnapshot(): SingleCharacterControls {
    const active = !this.root.hidden && this.joyDistNorm >= DEADZONE_NORM;

    let moveX: -1 | 0 | 1 = 0;
    if (active && this.joyNormX < -HORIZONTAL_THRESHOLD) {
      moveX = -1;
    } else if (active && this.joyNormX > HORIZONTAL_THRESHOLD) {
      moveX = 1;
    }

    let verticalMove: -1 | 0 | 1 = 0;
    if (active && this.joyNormY < -VERTICAL_THRESHOLD) {
      verticalMove = -1;
    } else if (active && this.joyNormY > VERTICAL_THRESHOLD) {
      verticalMove = 1;
    }

    const crouchHeld =
      active &&
      this.joyNormY > CROUCH_VERTICAL_THRESHOLD &&
      Math.abs(this.joyNormX) < CROUCH_MAX_HORIZONTAL;

    const speedMultiplier =
      moveX !== 0 && this.joyDistNorm < 0.56 ? 0.45 : 1;

    const jumpHeldNow = !this.root.hidden && this.jumpHeld;
    const jumpPressed = jumpHeldNow && !this.wasJumpHeld;
    const jumpJustReleased = !jumpHeldNow && this.wasJumpHeld;
    this.wasJumpHeld = jumpHeldNow;

    const interactPressed = this.interactQueued;
    const attackPressed = this.attackQueued;
    this.interactQueued = false;
    this.attackQueued = false;

    return {
      movement: {
        moveX,
        verticalMove,
        jumpPressed,
        jumpHeld: jumpHeldNow,
        jumpJustReleased,
        speedMultiplier,
      },
      verticalMove,
      crouchHeld,
      jumpOffClimbPressed: moveX !== 0 && jumpPressed,
      interactPressed,
      attackPressed,
    };
  }

  destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.clearAllPointers();
    window.removeEventListener("blur", this.onWindowBlur);
    document.removeEventListener("visibilitychange", this.onVisibilityChange);
    this.root.remove();
  }
}
