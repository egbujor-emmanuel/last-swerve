/**
 * One run, from launch to the ninth ship or the last jet. No drawing, no clock, no randomness.
 *
 * The run object is changed in place 120 times a second: copying it that often would make
 * work for the garbage collector, and a pause here is a crash for the player.
 */
import {
  CANYON_LENGTH,
  archHeight,
  createCanyon,
  pillarRadius,
  rimHeight,
  wallDistance,
  type Canyon,
  type Obstacle,
} from './canyon';
import { clamp, ease } from './math';

export const SHIPS = 9;
export const JETS = 3;
export const STEP = 1 / 120;

/** The missile hits a ship that is within this distance of its path. */
export const SHIP_HIT_RADIUS = 25;
/** The missile hits the jet that is within this distance of its path. */
const JET_HIT_RADIUS = 6.2;
const JET_SIZE = 3;
const RESPAWN_SECONDS = 1.35;
const MISSILE_START = -330;
const MISSILE_RANGE = 620;
const CLOSING_SPEED = 165;
const PASSING_SPEED = 460;

export type CrashCause = 'water' | 'wall' | 'missile' | 'pillar' | 'arch';
export type RunState = 'flying' | 'crashed' | 'over' | 'won';

export interface EnemyShip {
  /** Distance in front of the jet. */
  ahead: number;
  u: number;
  y: number;
  phase: number;
  readonly index: number;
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
  | { type: 'hit'; s: number; u: number; y: number; ships: number }
  | { type: 'blast'; s: number; u: number; y: number; into: Obstacle | 'water' | 'wall' | null }
  | { type: 'fall'; obstacle: Obstacle; u: number; y: number }
  | { type: 'over' }
  | { type: 'won' };

export interface Run {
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
  /** Flying time when the latest ship was hit: this breaks ties on the list. */
  lastHitAt: number;
  ships: number;
  jets: number;
  /** Seconds left in which nothing can hurt the jet. */
  shield: number;
  crashedFor: number;
  ship: EnemyShip | null;
  missile: Missile | null;
  untilShip: number;
  untilMissile: number;
  /** Rocks the player has knocked down with a missile. */
  readonly fallen: Set<number>;
  events: RunEvent[];
  obstacleCursor: number;
}

export function createRun(seed: number): Run {
  return {
    canyon: createCanyon(seed),
    state: 'flying',
    s: 0,
    u: 0,
    y: 52,
    speedU: 0,
    speedY: 0,
    seconds: 0,
    lastHitAt: 0,
    ships: 0,
    jets: JETS,
    shield: 2.5,
    crashedFor: 0,
    ship: null,
    missile: null,
    untilShip: 3.2,
    untilMissile: 2.6,
    fallen: new Set(),
    events: [],
    obstacleCursor: 0,
  };
}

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

/** What a thing of this size would hit here, or null if the air is clear. */
export function hitAt(
  run: Run,
  s: number,
  u: number,
  y: number,
  size = 0,
): Obstacle | 'water' | 'wall' | null {
  if (y < 2.2 + size * 0.4) return 'water';
  const side = u < 0 ? -1 : 1;
  const { shape } = run.canyon;
  if (
    Math.abs(u) + size > wallDistance(side, s, Math.max(0, y), shape) &&
    y < rimHeight(side, s, shape)
  )
    return 'wall';
  for (const rock of obstaclesNear(run, s)) {
    if (run.fallen.has(rock.id)) continue;
    if (rock.kind === 'pillar') {
      if (Math.hypot(s - rock.s, u - rock.u) < pillarRadius(rock, y) + size) return rock;
    } else if (
      Math.abs(s - rock.s) < rock.depth + size &&
      Math.abs(y - archHeight(rock, u)) < rock.thickness + size
    ) {
      return rock;
    }
  }
  return null;
}

function crash(run: Run, cause: CrashCause): void {
  if (run.shield > 0 || run.state !== 'flying') return;
  run.jets--;
  run.state = 'crashed';
  run.crashedFor = 0;
  run.events.push({ type: 'crash', cause, s: run.s, u: run.u, y: run.y });
  run.missile = null;
}

function waitForNextJet(run: Run, dt: number): void {
  run.crashedFor += dt;
  if (run.crashedFor <= RESPAWN_SECONDS) return;
  if (run.jets <= 0) {
    run.state = 'over';
    run.events.push({ type: 'over' });
    return;
  }
  run.state = 'flying';
  run.shield = 2.4;
  run.u = 0;
  run.y = 58;
  run.speedU = run.speedY = 0;
  run.untilMissile = Math.max(run.untilMissile, 1.6);
  run.events.push({ type: 'respawn' });
}

/** A damped spring takes the jet to where the player points: quick, with no overshoot. */
function flyTowards(run: Run, targetU: number, targetY: number, dt: number): void {
  const pull = 62;
  const damping = 15.4;
  const limit = 1150;
  run.speedU += clamp((targetU - run.u) * pull - run.speedU * damping, -limit, limit) * dt;
  run.speedY += clamp((targetY - run.y) * pull - run.speedY * damping, -limit, limit) * dt;
  run.speedU = clamp(run.speedU, -190, 190);
  run.speedY = clamp(run.speedY, -150, 150);
  run.u += run.speedU * dt;
  run.y += run.speedY * dt;
}

/** Returns true when the jet is lost. A shielded jet is pushed clear instead. */
function touchRock(run: Run): boolean {
  const hit = hitAt(run, run.s, run.u, run.y, JET_SIZE);
  if (!hit) return false;
  if (run.shield > 0) {
    if (hit === 'water') run.y = Math.max(run.y, 5);
    else if (hit === 'wall') run.u *= 0.96;
    return false;
  }
  crash(run, typeof hit === 'string' ? hit : hit.kind);
  return true;
}

function moveShip(run: Run, dt: number): void {
  if (!run.ship && run.ships < SHIPS) {
    run.untilShip -= dt;
    if (run.untilShip <= 0) {
      run.ship = { ahead: 900, u: 0, y: 60, phase: run.ships * 2.1, index: run.ships };
      run.events.push({ type: 'ship' });
    }
  }
  const ship = run.ship;
  if (!ship) return;
  ship.phase += dt;
  ship.ahead += (178 - ship.ahead) * ease(1.9, dt);
  let wantU = Math.sin(ship.phase * 0.62 + ship.index) * 34;
  const wantY = 58 + Math.sin(ship.phase * 0.47 + ship.index * 2) * 17;
  for (const rock of obstaclesNear(run, run.s + ship.ahead + 90, 130)) {
    if (rock.kind !== 'pillar' || run.fallen.has(rock.id)) continue;
    if (Math.abs(wantU - rock.u) < rock.radius + 26)
      wantU = rock.u + (rock.u > 0 ? -1 : 1) * (rock.radius + 30);
  }
  ship.u += clamp(wantU - ship.u, -1, 1) * Math.min(48 * dt, Math.abs(wantU - ship.u));
  ship.y += clamp(wantY - ship.y, -1, 1) * Math.min(26 * dt, Math.abs(wantY - ship.y));
}

function launchMissile(run: Run, dt: number): void {
  if (run.missile || !run.ship || run.ship.ahead >= 260) return;
  run.untilMissile -= dt;
  if (run.untilMissile > 0) return;
  run.missile = {
    ahead: MISSILE_START,
    u: run.u,
    y: run.y,
    locked: false,
    speed: run.ships > 5 ? 195 : 165,
  };
  run.events.push({ type: 'launch' });
}

/** It closes in at a pace a person can beat, then leaves the jet behind in a flash. */
const lockedSpeed = (ahead: number, dt: number): number =>
  ahead + PASSING_SPEED * dt < 0 ? CLOSING_SPEED : PASSING_SPEED;

function moveMissile(run: Run, dt: number): void {
  const missile = run.missile;
  if (!missile) return;
  const before = missile.ahead;
  if (missile.locked) {
    missile.ahead += lockedSpeed(before, dt) * dt;
  } else {
    missile.ahead += missile.speed * dt;
    missile.u += (run.u - missile.u) * ease(9, dt);
    missile.y += (run.y - missile.y) * ease(9, dt);
    if (missile.ahead > -(122 - run.ships * 8)) {
      missile.locked = true;
      missile.ahead = before + CLOSING_SPEED * dt;
      run.events.push({ type: 'lock' });
    }
  }

  if (before < 0 && missile.ahead >= 0) {
    const distance = Math.hypot(missile.u - run.u, missile.y - run.y);
    if (distance < JET_HIT_RADIUS) {
      run.missile = null;
      crash(run, 'missile');
      return;
    }
    run.events.push({ type: 'pass', distance });
  }
  if (missile.ahead > 4) strikeAhead(run, missile);
}

function strikeAhead(run: Run, missile: Missile): void {
  const ship = run.ship;
  if (
    ship &&
    Math.abs(missile.ahead - ship.ahead) < 14 &&
    Math.hypot(missile.u - ship.u, (missile.y - ship.y) * 1.25) < SHIP_HIT_RADIUS
  ) {
    run.ships++;
    run.lastHitAt = run.seconds;
    const at = { s: run.s + ship.ahead, u: ship.u, y: ship.y };
    run.events.push({ type: 'hit', ...at, ships: run.ships });
    run.ship = null;
    run.missile = null;
    run.untilShip = 0.5;
    run.untilMissile = 0.8;
    if (run.ships === SHIPS) {
      run.state = 'won';
      run.events.push({ type: 'won' });
    }
    return;
  }
  const s = run.s + missile.ahead;
  const into = hitAt(run, s, missile.u, missile.y, 1);
  if (!into && missile.ahead <= MISSILE_RANGE) return;
  run.events.push({ type: 'blast', s, u: missile.u, y: missile.y, into });
  if (into && typeof into !== 'string') {
    run.fallen.add(into.id);
    run.events.push({ type: 'fall', obstacle: into, u: missile.u, y: missile.y });
  }
  run.missile = null;
  run.untilMissile = 0.95 - Math.min(0.35, run.ships * 0.045);
}

/** Move the run on by `dt` seconds, with the player pointing at (targetU, targetY). */
export function stepRun(run: Run, targetU: number, targetY: number, dt: number): void {
  if (run.state === 'flying') run.seconds += dt;
  run.shield = Math.max(0, run.shield - dt);
  if (run.state === 'crashed') return waitForNextJet(run, dt);
  if (run.state !== 'flying') return;

  run.s += forwardSpeed(run) * dt;
  flyTowards(run, targetU, targetY, dt);
  if (touchRock(run)) return;
  moveShip(run, dt);
  launchMissile(run, dt);
  moveMissile(run, dt);

  if (run.state === 'flying' && run.s > CANYON_LENGTH - 600) {
    run.state = 'over';
    run.events.push({ type: 'over' });
  }
}

export function takeEvents(run: Run): RunEvent[] {
  const events = run.events;
  run.events = [];
  return events;
}
