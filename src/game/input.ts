/** Mouse, finger, keyboard or gamepad: all of them end up as one point and one button. */
import { clamp } from '../core/math';

const KEY_SPEED = 2.3;
/** A finger hides what is under it, so the jet flies a little above the finger. */
const FINGER_LIFT = 0.22;
/** How far from its resting place the stick must go before it counts as pushed. */
const STICK_REST = 0.12;
/** A stick further out than this when first seen is being pushed, not resting. */
const REST_LIMIT = 0.5;
/** The stick must hold this still for this many frames to show where it rests. */
const REST_STILL = 0.02;
const REST_FRAMES = 8;
/** Smaller wobbles than this are the stick's own noise, not a player. */
const STICK_CHANGE = 0.04;
/** How far the stick must go to mean "the next button", and how often it repeats when held. */
const STEP_AT = 0.6;
const STEP_AGAIN_MS = 230;
/** The cross on a standard gamepad: up, down, left, right. */
const CROSS = [12, 13, 14, 15] as const;
/** Select and Start on a standard gamepad. */
const MENU = [8, 9] as const;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);

/** The one button. Space pauses, so it is never this. */
const BUTTON = new Set(['Enter', 'KeyF', 'ShiftLeft', 'ShiftRight']);

export type Device = 'pointer' | 'touch' | 'keys' | 'pad';

/** Where the player was pointing, kept while the booth controls are open. */
export interface Aim {
  readonly x: number;
  readonly y: number;
  readonly device: Device;
}

/** What one gamepad was doing when it was last looked at. */
interface PadState {
  readonly key: string;
  /** Where the stick sits untouched, or null until it has held still once. */
  rest: readonly [number, number] | null;
  still: number;
  raw: readonly [number, number];
  stick: readonly [number, number];
  buttons: string;
}

/** One axis measured from its resting place, so that full travel still reaches 1. */
const fromRest = (value: number, rest: number): number => {
  const room = value >= rest ? 1 - rest : 1 + rest;
  return room > 0 ? clamp((value - rest) / room, -1, 1) : 0;
};

/** Which buttons are down, as one string that is easy to compare with the last frame's. */
const pressedOf = (pad: Gamepad): string =>
  pad.buttons.map((button) => (button.pressed ? '1' : '0')).join('');

export class Input {
  /** -1 is the left or bottom edge of the screen, 1 the right or top. */
  x = 0;
  y = 0;
  device: Device = 'pointer';
  /** The one button is down, or was tapped since the last frame. */
  pressing = false;
  /** A finger is on the screen. */
  touching = false;
  /** When the player last did anything, for the booth's own reset. */
  lastUsed = performance.now();
  /** A gamepad button was pressed. `menu` is true for Start and Select. */
  onStart: (menu: boolean) => void = () => {};
  /** The gamepad asks for the next button in this direction. */
  onStep: (dx: number, dy: number) => void = () => {};
  private readonly held = new Set<string>();
  private padButton = false;
  private padPress = false;
  /** Mouse buttons and extra fingers that are down. */
  private readonly pressed = new Set<number>();
  private tapped = false;
  private stepped = -Infinity;
  private pad: PadState | null = null;

  constructor(private readonly surface: HTMLElement) {
    const point = (event: PointerEvent) => this.point(event);
    addEventListener('pointermove', point);
    addEventListener('pointerdown', (event) => {
      point(event);
      const finger = event.pointerType === 'touch';
      // the first finger steers, so the button is a second one
      if (finger && event.isPrimary) this.touching = true;
      else this.press(event.pointerId);
    });
    for (const type of ['pointerup', 'pointercancel'] as const)
      addEventListener(type, (event) => {
        this.pressed.delete(event.pointerId);
        if (event.pointerType === 'touch' && event.isPrimary) this.touching = false;
      });
    addEventListener('keydown', (event) => {
      this.lastUsed = performance.now();
      this.held.add(event.code);
      if (BUTTON.has(event.code) && !event.repeat) this.tapped = true;
      if (event.code.startsWith('Arrow') && !(event.target instanceof HTMLInputElement))
        event.preventDefault();
    });
    addEventListener('keyup', (event) => this.held.delete(event.code));
    addEventListener('blur', () => this.letGo());
  }

  /** Presses the one button until this pointer is lifted. */
  press(pointer: number): void {
    this.pressed.add(pointer);
    this.tapped = true;
  }

  /** Forgets everything that is held, as when the window loses the keyboard. */
  letGo(): void {
    this.held.clear();
    this.pressed.clear();
    this.touching = this.tapped = this.pressing = false;
  }

  centre(): void {
    this.x = this.y = 0;
  }

  snapshot(): Aim {
    return { x: this.x, y: this.y, device: this.device };
  }

  restore(aim: Aim): void {
    this.x = aim.x;
    this.y = aim.y;
    this.device = aim.device;
  }

  update(dt: number): void {
    const pressed = (keys: Set<string>) => (this.isHeld(keys) ? 1 : 0);
    const dx = pressed(RIGHT) - pressed(LEFT);
    const dy = pressed(UP) - pressed(DOWN);
    if (dx || dy) {
      this.device = 'keys';
      this.x = clamp(this.x + dx * dt * KEY_SPEED, -1, 1);
      this.y = clamp(this.y + dy * dt * KEY_SPEED, -1, 1);
    }
    this.padPress = false;
    this.readPad();
    this.pressing = this.tapped || this.padPress || this.pressed.size > 0 || this.isHeld(BUTTON);
    this.tapped = false;
  }

  private isHeld(keys: Set<string>): boolean {
    for (const key of keys) if (this.held.has(key)) return true;
    return false;
  }

  private point(event: PointerEvent): void {
    this.lastUsed = performance.now();
    if (!event.isPrimary) return;
    const { width, height } = this.surface.getBoundingClientRect();
    const finger = event.pointerType === 'touch';
    this.device = finger ? 'touch' : 'pointer';
    this.x = clamp((event.clientX / width) * 2 - 1, -1, 1);
    this.y = clamp(1 - (event.clientY / height) * 2 + (finger ? FINGER_LIFT : 0), -1, 1);
  }

  private readPad(): void {
    const pad = navigator.getGamepads?.().find((candidate) => candidate?.connected);
    if (!pad) {
      this.pad = null;
      return;
    }
    const state = this.padState(pad);
    const stick = this.measure(state, pad.axes);
    const buttons = pressedOf(pad);
    const changed =
      Math.abs(stick[0] - state.stick[0]) > STICK_CHANGE ||
      Math.abs(stick[1] - state.stick[1]) > STICK_CHANGE ||
      buttons !== state.buttons;
    // compared with the last real change, not the last frame, so that a slow push counts too
    if (changed) state.stick = stick;
    state.buttons = buttons;

    const [stickX, stickY] = stick;
    const [up, below, left, right] = CROSS.map((i) => (pad.buttons[i]?.pressed ? 1 : 0)) as [
      number,
      number,
      number,
      number,
    ];
    // the cross steers exactly like the stick pushed all the way
    const aimX = clamp(stickX + right - left, -1, 1);
    const aimY = clamp(-stickY + up - below, -1, 1);
    const pushed = Math.hypot(aimX, aimY) > STICK_REST;

    // a pad only takes over when someone moves it, so a stick that drifts never steals the jet
    if (changed) this.lastUsed = performance.now();
    if (changed && pushed) this.device = 'pad';
    if (this.device === 'pad') {
      this.x = pushed ? clamp(aimX * 1.05, -1, 1) : 0;
      this.y = pushed ? clamp(aimY * 1.05, -1, 1) : 0;
    }
    this.step(stickX + right - left, stickY + below - up);
    const down = pad.buttons.some(
      (button, i) => button.pressed && !(CROSS as readonly number[]).includes(i),
    );
    const menu = MENU.some((i) => pad.buttons[i]?.pressed);
    this.padPress = down && !menu;
    if (this.padPress) this.device = 'pad';
    if (down && !this.padButton) this.onStart(menu);
    this.padButton = down;
  }

  /** The pad as it was last frame. A different pad starts again from nothing. */
  private padState(pad: Gamepad): PadState {
    const key = `${pad.index}:${pad.id}`;
    if (this.pad?.key === key) return this.pad;
    const raw = [pad.axes[0] ?? 0, pad.axes[1] ?? 0] as const;
    // first sight is the starting point, so a pad that is only lying there never counts as used
    const state: PadState = { key, rest: null, still: 0, raw, stick: raw, buttons: pressedOf(pad) };
    this.pad = state;
    return state;
  }

  /**
   * The stick measured from where it rests. The resting place is learned the first time the
   * stick holds still near the middle: a pad is often first seen while someone pushes it.
   */
  private measure(state: PadState, axes: readonly number[]): readonly [number, number] {
    const raw = [axes[0] ?? 0, axes[1] ?? 0] as const;
    if (!state.rest) {
      const still =
        Math.abs(raw[0] - state.raw[0]) < REST_STILL &&
        Math.abs(raw[1] - state.raw[1]) < REST_STILL;
      const near = Math.hypot(raw[0], raw[1]) < REST_LIMIT;
      state.still = still && near ? state.still + 1 : 0;
      if (state.still >= REST_FRAMES) state.rest = raw;
    }
    state.raw = raw;
    const [restX, restY] = state.rest ?? [0, 0];
    return [fromRest(raw[0], restX), fromRest(raw[1], restY)];
  }

  private step(x: number, y: number): void {
    if (Math.max(Math.abs(x), Math.abs(y)) < STEP_AT) {
      this.stepped = -Infinity;
      return;
    }
    const now = performance.now();
    if (now - this.stepped < STEP_AGAIN_MS) return;
    this.stepped = now;
    this.device = 'pad';
    if (Math.abs(x) > Math.abs(y)) this.onStep(Math.sign(x), 0);
    else this.onStep(0, Math.sign(y));
  }
}
