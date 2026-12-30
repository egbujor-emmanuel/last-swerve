/**
 * One run, from launch to the ninth light or the last jet. No drawing, no clock, no randomness.
 * What a run is made of is in `state.ts`, and what there is to hit in each level is in `targets.ts`.
 */
import {
  CANYON_LENGTH,
  archHeight,
  pillarRadius,
  rimHeight,
  wallDistance,
  type Obstacle,
} from './canyon';
import { clamp, ease } from './math';
import {
  CLOSING_SPEED,
  MISSILE_START,
  isInReach,
  lockDistance,
  missileSpeed,
  moveTarget,
  strikeTarget,
  untilGateIsPast,
} from './targets';
import {
  JETS,
  LIGHTS,
  forwardSpeed,
  obstaclesNear,
  taskOf,
  type CrashCause,
  type Missile,
  type Run,
  type RunEvent,
} from './state';

export * from './state';

/** The missile hits the jet that is within this distance of its path. */
const JET_HIT_RADIUS = 6.2;
const JET_SIZE = 3;
const MINE_SIZE = 5;
const RESPAWN_SECONDS = 1.35;
const SHIELD_SECONDS = 2.4;
const MISSILE_RANGE = 620;
const PASSING_SPEED = 460;
/** A quiet moment to read what the next level asks for. */
const LEVEL_PAUSE = 1.6;
/** Time to see an engine burn and to cross over to the next one. */
const ENGINE_PAUSE = 1.5;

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
  // a gate that is already too close for a missile is one the new jet may fly through
  run.shield = Math.max(SHIELD_SECONDS, untilGateIsPast(run));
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

/** Flying into a shut gate or a mine. A shielded jet breaks through. */
function touchTarget(run: Run): boolean {
  const { gate } = run;
  if (gate && run.s > gate.s - JET_SIZE) {
    run.gate = null;
    run.untilShip = 0.6;
    run.missile = null;
    run.events.push({ type: 'open', s: gate.s, u: run.u, y: run.y, byJet: true });
    if (run.shield > 0) return false;
    crash(run, 'gate');
    return true;
  }
  for (const mine of run.mines) {
    if (Math.hypot(mine.s - run.s, mine.u - run.u, mine.y - run.y) > MINE_SIZE + JET_SIZE) continue;
    if (run.shield > 0) return false;
    run.mines = run.mines.filter((other) => other !== mine);
    crash(run, 'mine');
    return true;
  }
  return false;
}

function launchMissile(run: Run, dt: number): void {
  if (run.missile || !isInReach(run)) return;
  run.untilMissile -= dt;
  // a gate cannot wait: its missile leaves in time to arrive before the jet does
  if (run.untilMissile > 0 && !run.gate) return;
  run.missile = {
    ahead: MISSILE_START,
    u: run.u,
    y: run.y,
    locked: false,
    speed: missileSpeed(run),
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
    if (missile.ahead > -lockDistance(run)) {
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

/** One more light is on. The last one in a level opens the next, and gives a lost jet back. */
function lightUp(run: Run, at: { s: number; u: number; y: number }): void {
  const task = taskOf(run);
  run.lights++;
  run.lastHitAt = run.seconds;
  run.events.push({ type: 'hit', ...at, lights: run.lights, task });
  run.missile = null;
  run.untilShip = 0.5;
  run.untilMissile = task === 'flagship' ? ENGINE_PAUSE : 0.8;
  const done = run.lights - run.levelStart >= run.levels[run.level]!.lights;
  if (task !== 'flagship' || done) run.ship = null;
  if (run.lights === LIGHTS) {
    run.state = 'won';
    run.mines = [];
    run.events.push({ type: 'won' });
  } else if (done) startLevel(run, run.level + 1);
}

function startLevel(run: Run, level: number): void {
  const jet = run.jets < JETS;
  if (jet) run.jets++;
  run.level = level;
  run.levelStart = run.lights;
  run.untilShip = LEVEL_PAUSE;
  run.events.push({ type: 'level', level, jet });
}

const shipPlace = (run: Run, { ahead, u, y }: { ahead: number; u: number; y: number }) => ({
  s: run.s + ahead,
  u,
  y,
});

function strikeAhead(run: Run, missile: Missile): void {
  const struck = strikeTarget(run, missile);
  if (struck === 'broken') {
    const { gate, ship } = run;
    const at = { s: run.s + missile.ahead, u: missile.u, y: missile.y };
    if (ship) lightUp(run, taskOf(run) === 'ship' ? shipPlace(run, ship) : at);
    else if (gate) {
      run.gate = null;
      run.events.push({ type: 'open', s: gate.s, u: gate.u, y: gate.y, byJet: false });
      lightUp(run, { s: gate.s, u: gate.u, y: gate.y });
    }
    return;
  }
  const s = run.s + missile.ahead;
  const into = struck ? null : hitAt(run, s, missile.u, missile.y, 1);
  if (!struck && !into && missile.ahead <= MISSILE_RANGE) return;
  if (struck) run.events.push({ type: 'armour' });
  run.events.push({ type: 'blast', s, u: missile.u, y: missile.y, into });
  if (into && typeof into !== 'string') {
    run.fallen.add(into.id);
    run.events.push({ type: 'fall', obstacle: into, u: missile.u, y: missile.y });
  }
  run.missile = null;
  run.untilMissile = 0.95 - Math.min(0.35, run.lights * 0.045);
}

/** Move the run on by `dt` seconds, with the player pointing at (targetU, targetY). */
export function stepRun(run: Run, targetU: number, targetY: number, dt: number): void {
  if (run.state === 'flying') run.seconds += dt;
  run.shield = Math.max(0, run.shield - dt);
  if (run.state === 'crashed') return waitForNextJet(run, dt);
  if (run.state !== 'flying') return;

  run.s += forwardSpeed(run) * dt;
  flyTowards(run, targetU, targetY, dt);
  if (touchRock(run) || touchTarget(run)) return;
  moveTarget(run, dt);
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
