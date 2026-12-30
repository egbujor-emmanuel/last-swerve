/** The player's own pause: Space, Escape or P, Start on a gamepad, or a button for a finger. */
import { find } from './dom';

const COUNT_FROM = 3;
const COUNT_MS = 500;
/** The hand is still leaving the button for this long. */
const JUST_PRESSED_MS = 60;
/** A paused game nobody comes back to gives the booth to the next person. */
const IDLE_MS = 120_000;
const IDLE_CHECK_MS = 1000;

const KEYS = new Set(['Space', 'Escape', 'KeyP']);

type State = 'off' | 'on' | 'counting';

export class Pause {
  private state: State = 'off';
  private timer = 0;
  /** One of our keys is still down from the press that was just answered. */
  private pressing = false;
  /** Anyone who steers after this, while the count runs, has chosen a new place to fly. */
  handsOff = Infinity;
  private readonly screen = find('paused');
  private readonly count = find('paused-count');
  /** Told when the run must stand still, and when it can move again. */
  onChange: () => void = () => {};
  /** The player gives this run up. */
  onLeave: () => void = () => {};

  /** `lastUsed` says when anybody last touched a mouse, key, screen or gamepad. */
  constructor(
    private readonly canPause: () => boolean,
    private readonly lastUsed: () => number,
  ) {
    find('carry-on').addEventListener('click', () => this.carryOn());
    find('leave').addEventListener('click', () => this.leave());
    const button = find('pause');
    // a press on the button is not steering
    button.addEventListener('pointerdown', (event) => event.stopPropagation());
    button.addEventListener('click', () => {
      this.start();
      // the jet followed the pointer up to the button, and must not be sent back there
      this.handsOff = -Infinity;
    });
    addEventListener('keydown', (event) => {
      // while the booth controls are open these keys belong to them
      if (!KEYS.has(event.code) || !this.canPause()) return;
      const onButton = document.activeElement instanceof HTMLButtonElement;
      // on the pause screen, Space presses the button that is chosen
      if (event.code === 'Space' && this.state === 'on' && onButton && !this.pressing) return;
      event.preventDefault();
      if (event.repeat) return;
      this.pressing = true;
      this.toggle();
    });
    addEventListener('keyup', (event) => {
      if (!this.pressing) return;
      this.pressing = false;
      // the press that paused must not also press the button that has just appeared
      if (event.code === 'Space') event.preventDefault();
    });
    document.addEventListener('visibilitychange', () => document.hidden && this.start());
    // Escape leaves full screen before the page can hear it, so this is that same press
    document.addEventListener('fullscreenchange', () => {
      if (!document.fullscreenElement) this.start();
    });
    setInterval(() => this.leaveWhenIdle(), IDLE_CHECK_MS);
  }

  /** True until the count has finished and the run moves again. */
  get isOn(): boolean {
    return this.state !== 'off';
  }

  private toggle(): void {
    if (this.state === 'on') this.carryOn();
    else this.start();
  }

  start(): void {
    if (this.state === 'on' || !this.canPause()) return;
    this.set('on');
    this.handsOff = Infinity;
    find('carry-on').focus({ preventScroll: true });
  }

  /** Counts down first, so the player can get a hand back on the jet. */
  private carryOn(): void {
    if (this.state !== 'on') return;
    this.set('counting');
    if (this.handsOff === Infinity) this.handsOff = performance.now() + JUST_PRESSED_MS;
    this.tick(COUNT_FROM);
  }

  private tick(left: number): void {
    if (left === 0) return this.set('off');
    this.count.textContent = String(left);
    this.timer = window.setTimeout(() => this.tick(left - 1), COUNT_MS);
  }

  private leave(): void {
    if (this.state !== 'on') return;
    this.set('off');
    this.onLeave();
  }

  private leaveWhenIdle(): void {
    if (this.state !== 'on' || document.hidden || !this.canPause()) return;
    if (performance.now() - this.lastUsed() > IDLE_MS) this.leave();
  }

  private set(state: State): void {
    clearTimeout(this.timer);
    this.state = state;
    this.screen.hidden = state !== 'on';
    this.count.hidden = state !== 'counting';
    document.body.classList.toggle('held', state !== 'off');
    this.onChange();
  }
}
