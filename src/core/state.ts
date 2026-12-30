/**
 * What one run is made of. The run object is changed in place 120 times a second: copying it
 * that often would make work for the garbage collector, and a pause here is a crash for the player.
 */
import { createCanyon, openSky, type Canyon, type Obstacle } from './canyon';
import { LEVELS, type Level, type Task } from './levels';
import { seededRandom, type Random } from './math';

/** Nine lights to Cloud 9: one for each target brought down, whatever the level asks for. */
export const LIGHTS = 9;
export const JETS = 3;
/** How often time can be stopped before an engine or a gate gives one back. */
export const STOPS = 3;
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

/** The one that chases the jet from behind. */
export interface Missile {
  /** Distance in front of the jet; negative while it is still behind. */
  ahead: number;
  u: number;
  y: number;
  /** Once locked it flies dead straight, so a swerve makes it miss. */
  locked: boolean;
  speed: number;
}

/** One of many, fired back at the jet from in front. Together they make a net with a gap in it. */
export interface Rocket {
  readonly id: number;
  /** Rockets fired together share this number, and lock at the same moment. */
  readonly net: number;
  ahead: number;
  u: number;
  y: number;
  /** Seconds since it left. It is not there yet while this is below zero. */
  age: number;
  /** Which way it bursts out before it turns. */
  readonly outU: number;
  readonly outY: number;
  /** Its place in the net, measured from the jet. */
  readonly asideU: number;
  readonly asideY: number;
  /** Where it will cross the jet's path, and where it was when that was settled. */
  cross: { readonly u: number; readonly y: number } | null;
  from: { readonly ahead: number; readonly u: number; readonly y: number } | null;
}

/** An enemy jet of the swarm. */
export interface Bandit {
  readonly id: number;
  /** Its place in the pack. */
  readonly slot: number;
  ahead: number;
  u: number;
  y: number;
  phase: number;
  /** Shots it can still take. */
  armour: number;
}

export interface Shot {
  readonly id: number;
  ahead: number;
  u: number;
  y: number;
}

export type RunEvent =
  | { type: 'crash'; cause: CrashCause; s: number; u: number; y: number }
  | { type: 'respawn' }
  | { type: 'ship' }
  | { type: 'pack'; count: number }
  | { type: 'launch' }
  | { type: 'lock' }
  /** Many missiles leave at once from here. */
  | { type: 'volley'; count: number; ahead: number; u: number; y: number }
  /** The net is set: every rocket in it now flies straight. */
  | { type: 'net' }
  | { type: 'pass'; distance: number }
  | { type: 'whizz'; distance: number }
  | { type: 'shot' }
  | { type: 'spark'; s: number; u: number; y: number }
  | { type: 'burst'; s: number; u: number; y: number }
  | { type: 'hit'; s: number; u: number; y: number; lights: number; task: Task }
  /** A gate comes apart: a missile broke the lock, or a jet flew into it. */
  | { type: 'open'; s: number; u: number; y: number; byJet: boolean }
  /** The missile hit the gate or the flagship, but not the part that breaks. */
  | { type: 'armour' }
  | { type: 'gate' }
  | { type: 'stop' }
  | { type: 'go' }
  /** The next leg starts. `jet` is true when it brought one more jet. */
  | { type: 'leg'; leg: number; jet: boolean }
  | { type: 'blast'; s: number; u: number; y: number; into: Obstacle | 'water' | 'wall' | null }
  | { type: 'fall'; obstacle: Obstacle; u: number; y: number }
  | { type: 'over' }
  | { type: 'won' };

export interface Run {
  readonly level: Level;
  /** Which leg is being flown, and how many lights were on when it began. */
  leg: number;
  legStart: number;
  /** The river being flown. Above the clouds the ending swaps it for a straight path. */
  canyon: Canyon;
  /** Decides only what the enemy does, and the same day always gives the same numbers. */
  readonly random: Random;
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
  /** Targets brought down: ships, jets, gates and engines. */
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
  /** Mines dropped so far: they fall left and right in turn. */
  dropped: number;
  /** Counts what is fired, so that every shot and rocket has a number of its own. */
  made: number;
  missile: Missile | null;
  untilShip: number;
  untilMissile: number;
  bandits: Bandit[];
  shots: Shot[];
  untilShot: number;
  rockets: Rocket[];
  untilVolley: number;
  /** Nets this pack has fired. */
  nets: number;
  /** How often time can still be stopped, and the seconds left of a stop. */
  stops: number;
  stopped: number;
  /** The button was down on the last step. Time only stops on a new press. */
  pressing: boolean;
  /** Rocks the player has knocked down with a missile. */
  readonly fallen: Set<number>;
  events: RunEvent[];
  obstacleCursor: number;
}

export function createRun(seed: number, level: Level = LEVELS[0]): Run {
  return {
    level,
    leg: 0,
    legStart: 0,
    canyon: level.place === 'sky' ? openSky(seed) : createCanyon(seed),
    random: seededRandom(seed * 31 + 7),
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
    made: 0,
    missile: null,
    untilShip: 3.2,
    untilMissile: 2.6,
    bandits: [],
    shots: [],
    untilShot: 0,
    rockets: [],
    untilVolley: 0,
    nets: 0,
    stops: level.power === 'stop' ? STOPS : 0,
    stopped: 0,
    pressing: true,
    fallen: new Set(),
    events: [],
    obstacleCursor: 0,
  };
}

export const taskOf = (run: Run): Task => run.level.legs[run.leg]!.task;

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
