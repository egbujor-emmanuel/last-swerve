/**
 * Keeps the game smooth on any computer by changing how sharp the picture is.
 * A strong booth PC climbs to full sharpness; an old laptop gets a softer picture, not a slower one.
 */
const KEY = 'last-swerve.sharpness';
const LOWEST = 0.4;
const HIGHEST = 1.5;
const START = 0.66;
const STALL_MS = 58;
const SMOOTH_MS = 20.5;
const PAUSED_MS = 1500;

export class Quality {
  /** Picture pixels per screen pixel, along one side. */
  ratio: number;
  private ceiling: number;
  private readonly highest: number;
  private frames: number[] = [];
  private steadyMs = 0;
  private restSeconds = 1.5;
  private last = 0;

  constructor(
    private readonly storage: Pick<Storage, 'getItem' | 'setItem'>,
    screenRatio: number,
  ) {
    this.highest = Math.min(HIGHEST, Math.max(1, screenRatio));
    this.ceiling = this.highest;
    const saved = Number(storage.getItem(KEY));
    this.ratio = saved >= LOWEST && saved <= this.highest ? saved : START;
  }

  /** Ignore the next moments, while something heavy loads. */
  rest(seconds: number): void {
    this.restSeconds = seconds;
    this.frames = [];
  }

  /** Call once a frame. Returns true when `ratio` changed. Only sharpens when `idle`. */
  update(now: number, idle: boolean): boolean {
    const took = now - this.last;
    this.last = now;
    if (took > PAUSED_MS) {
      this.frames = [];
      return false;
    }
    this.restSeconds -= took / 1000;
    if (this.restSeconds > 0) return false;

    this.frames.push(took);
    const total = this.frames.reduce((sum, ms) => sum + ms, 0);
    const average = total / this.frames.length;
    const stalls = this.frames.filter((ms) => ms > STALL_MS).length;
    if (stalls >= 2 || (total > 700 && average > SMOOTH_MS)) {
      this.ceiling = Math.min(this.ceiling, this.ratio * 0.97);
      this.steadyMs = 0;
      return this.change(this.ratio * (stalls >= 2 || average > 30 ? 0.82 : 0.9));
    }
    if (total <= 700) return false;
    this.steadyMs += total;
    this.frames = [];
    if (this.steadyMs <= 3500 || !idle) return false;
    this.steadyMs = 0;
    return this.change(this.ratio * 1.1);
  }

  private change(wanted: number): boolean {
    this.frames = [];
    const next = Math.max(LOWEST, Math.min(wanted, this.ceiling, this.highest));
    if (Math.abs(next - this.ratio) <= 0.02) return false;
    this.ratio = next;
    this.restSeconds = 0.7;
    try {
      this.storage.setItem(KEY, next.toFixed(3));
    } catch {
      // Storage can be full or blocked. The game then finds its sharpness again next time.
    }
    return true;
  }
}
