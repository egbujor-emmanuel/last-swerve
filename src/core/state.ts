/**
 * What one run is made of. The run object is changed in place 120 times a second: copying it
 * that often would make work for the garbage collector, and a pause here is a crash for the player.
 */
import { createCanyon, type Canyon, type Obstacle } from './canyon';
import { LEVELS, type Level, type Task } from './levels';

/** Nine lights to Cloud 9: one for each target brought down, whatever the level asks for. */
export const LIGHTS = 9;
export const JETS = 3;
export const STEP = 1 / 120;

/** The missile hits a target that is within this distance of its path. */
export const SHIP_HIT_RADIUS = 25;

export type CrashCause = 'water' | 'wall' | 'missile' | 'pillar' | 'arch' | 'gate' | 'mine';
export type RunState = 'flying' | 'crashed' | 'over' | 'won';

export interface EnemyShip {
  /** Distance in front of the jet. */
  ahead: number;
  u: number;
  y: number;
  phase: number;
  readonly index: number;
}

/** A steel gate across the whole canyon. Only its lock can break it. */
export interface Gate {
  readonly s: number;
  /** The middle of the lock's rail, and how far the lock slides to each side of it. */
  readonly middle: number;
  readonly swing: number;
  /** Where the lock is now. */
  u: number;
  readonly y: number;
  phase: number;
}

/** Dropped by the flagship. It hangs in the air until the jet has gone by. */
export interface Mine {
  readonly id: number;
  readonly s: number;
  readonly u: number;
  readonly y: number;
}

export interface Missile {
  /** Distance in front of the jet; negative while it is still behind. */
  ahead: number;
  u: number;
  y: number;
  /** Once locked it flies dead straight, so a swerve makes it miss. */
  locked: boolean;
  speed: number;
}

export type RunEvent =
  | { type: 'crash'; cause: CrashCause; s: number; u: number; y: number }
  | { type: 'respawn' }
  | { type: 'ship' }
  | { type: 'launch' }
  | { type: 'lock' }
  | { type: 'pass'; distance: number }
  | { type: 'hit'; s: number; u: number; y: number; lights: number; task: Task }
  /** A gate comes apart: a missile broke the lock, or a jet flew into it. */
  | { type: 'open'; s: number; u: number; y: number; byJet: boolean }
  /** The missile hit the gate or the flagship, but not the part that breaks. */
  | { type: 'armour' }
  | { type: 'gate' }
  /** The next level starts. `jet` is true when it brought one more jet. */
  | { type: 'level'; level: number; jet: boolean }
  | { type: 'blast'; s: number; u: number; y: number; into: Obstacle | 'water' | 'wall' | null }
  | { type: 'fall'; obstacle: Obstacle; u: number; y: number }
  | { type: 'over' }
  | { type: 'won' };

export interface Run {
  readonly levels: readonly Level[];
  /** Which level is being flown, and how many lights were on when it began. */
  level: number;
  levelStart: number;
  /** The river being flown. Above the clouds the ending swaps it for a straight path. */
  canyon: Canyon;
  state: RunState;
  s: number;
  u: number;
  y: number;
  speedU: number;
  speedY: number;
  /** Seconds spent flying. Time after a crash is not counted. */
  seconds: number;
  /** Flying time when the latest target was hit: this breaks ties on the list. */
  lastHitAt: number;
  /** Targets brought down: ships, gates and engines. */
  lights: number;
  jets: number;
  /** Seconds left in which nothing can hurt the jet. */
  shield: number;
  crashedFor: number;
  /** The enemy ship, or the flagship in its level. */
  ship: EnemyShip | null;
  gate: Gate | null;
  mines: Mine[];
  untilMine: number;
  dropped: number;
  missile: Missile | null;
  untilShip: number;
  untilMissile: number;
  /** Rocks the player has knocked down with a missile. */
  readonly fallen: Set<number>;
  events: RunEvent[];
  obstacleCursor: number;
}

export function createRun(seed: number, levels: readonly Level[] = LEVELS): Run {
  return {
    levels,
    level: 0,
    levelStart: 0,
    canyon: createCanyon(seed),
    state: 'flying',
    s: 0,
    u: 0,
    y: 52,
    speedU: 0,
    speedY: 0,
    seconds: 0,
    lastHitAt: 0,
    lights: 0,
    jets: JETS,
    shield: 2.5,
    crashedFor: 0,
    ship: null,
    gate: null,
    mines: [],
    untilMine: 0,
    dropped: 0,
    missile: null,
    untilShip: 3.2,
    untilMissile: 2.6,
    fallen: new Set(),
    events: [],
    obstacleCursor: 0,
  };
}

export const taskOf = (run: Run): Task => run.levels[run.level]!.task;

/** Forward speed. It climbs through the run and levels off. */
export const forwardSpeed = (run: Run): number => 205 + Math.min(75, run.seconds * 0.9);

/** Obstacles within `range` of a place on the river. */
export function obstaclesNear(run: Run, s: number, range = 60): Obstacle[] {
  const all = run.canyon.obstacles;
  let i = run.obstacleCursor;
  while (i > 0 && all[i - 1]!.s >= s - range) i--;
  while (i < all.length && all[i]!.s < s - range) i++;
  run.obstacleCursor = i;
  const found: Obstacle[] = [];
  for (; i < all.length && all[i]!.s < s + range; i++) found.push(all[i]!);
  return found;
}
