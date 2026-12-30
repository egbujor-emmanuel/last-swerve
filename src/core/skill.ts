/** Measures the skill the game trains: how fast you react, and how late you dare to move. */

/** Faster than this is a guess, not a reaction. Athletics uses the same limit for a false start. */
export const GUESS_MS = 100;
/** The pointer has to travel this far from where it was before it counts as a swerve. */
export const SWERVE_DISTANCE = 9;

export interface SkillReport {
  /** Fastest real reaction to SWERVE, in milliseconds. */
  readonly reactionMs: number | null;
  /** Middle reaction over the run, in milliseconds. */
  readonly typicalMs: number | null;
  /** Nearest a missile came without hitting, in metres. */
  readonly closest: number | null;
  /** The part of the shots that hit something, from 0 to 1. Null when none were fired. */
  readonly accuracy: number | null;
}

export class SkillMeter {
  private locked: { at: number; u: number; y: number } | null = null;
  private readonly reactions: number[] = [];
  private closest: number | null = null;
  private fired = 0;
  private landed = 0;

  /** The missile has committed, and SWERVE is on the screen. */
  lock(nowMs: number, u: number, y: number): void {
    this.locked = { at: nowMs, u, y };
  }

  /** Call every frame with where the player points. */
  point(nowMs: number, u: number, y: number): void {
    const start = this.locked;
    if (!start || Math.hypot(u - start.u, y - start.y) < SWERVE_DISTANCE) return;
    const took = nowMs - start.at;
    this.locked = null;
    if (took >= GUESS_MS) this.reactions.push(took);
  }

  /** The missile went past at this distance. */
  pass(distance: number): void {
    this.locked = null;
    this.near(distance);
  }

  /** One of a net went past. */
  near(distance: number): void {
    this.closest = this.closest === null ? distance : Math.min(this.closest, distance);
  }

  shot(): void {
    this.fired++;
  }

  onTarget(): void {
    this.landed++;
  }

  /** The jet was lost or the game was paused, so this swerve has no honest reaction time. */
  forget(): void {
    this.locked = null;
  }

  report(): SkillReport {
    const sorted = [...this.reactions].sort((a, b) => a - b);
    return {
      reactionMs: sorted[0] ?? null,
      typicalMs: sorted[sorted.length >> 1] ?? null,
      closest: this.closest,
      accuracy: this.fired ? Math.min(1, this.landed / this.fired) : null,
    };
  }
}
