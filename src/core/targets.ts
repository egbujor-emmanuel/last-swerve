/**
 * What there is to line up with: an enemy ship, a gate with a sliding lock, or the flagship with
 * its six engines. The missile is always the same; only its target changes. The jets of level two
 * are in `pack.ts`.
 */
import { archHeight, wallDistance } from './canyon';
import { clamp, ease } from './math';
import { movePack } from './pack';
import { fireVolley } from './rockets';
import {
  SHIP_HIT_RADIUS,
  forwardSpeed,
  obstaclesNear,
  taskOf,
  type EnemyShip,
  type Gate,
  type Missile,
  type Run,
} from './state';

export const MISSILE_START = -330;
export const CLOSING_SPEED = 165;

const SHIP_AHEAD = 178;
/** Close enough for the enemy to fire at the jet behind it. */
const FIRING_RANGE = 260;

// ---- the missile gets faster, and locks later, as the lights go on

export const missileSpeed = (run: Run): number => (run.lights > 5 ? 195 : CLOSING_SPEED);
/** Around the flagship there is more to look out for, so its missiles do not lock any later. */
export const lockDistance = (run: Run): number =>
  taskOf(run) === 'flagship' ? 77 - (run.lights - run.legStart) * 5 : 122 - run.lights * 8;
const secondsToReachJet = (run: Run): number =>
  (-MISSILE_START - lockDistance(run)) / missileSpeed(run) + lockDistance(run) / CLOSING_SPEED;

// ---- what the player has to line up with

export interface AimPoint {
  /** Distance in front of the jet. */
  readonly ahead: number;
  readonly u: number;
  readonly y: number;
}

/** The six engines of the flagship, measured from its middle, in the order they have to go. */
export const ENGINES = [
  { u: -42, y: -1 },
  { u: 42, y: -1 },
  { u: -20, y: -1 },
  { u: 20, y: -1 },
  { u: 0, y: -8 },
  { u: 0, y: 9 },
] as const;
/** Half its width and height: a missile that meets this much ship goes no further. */
const FLAGSHIP_WIDTH = 74;
const FLAGSHIP_HEIGHT = 13;

/** The engine that is open now. */
export const engineIndex = (run: Run): number =>
  Math.min(ENGINES.length - 1, Math.max(0, run.lights - run.legStart));

export function aimPoint(run: Run): AimPoint | null {
  const { ship, gate } = run;
  if (gate) return { ahead: gate.s - run.s, u: gate.u, y: gate.y };
  if (!ship || taskOf(run) !== 'flagship') return ship;
  // it cannot be aimed at before it has gone by
  if (ship.ahead < 90) return null;
  const engine = ENGINES[engineIndex(run)]!;
  return { ahead: ship.ahead, u: ship.u + engine.u, y: ship.y + engine.y };
}

/** 'broken' when the missile found its target, 'armour' when it hit the steel around it. */
export function strikeTarget(run: Run, missile: Missile): 'broken' | 'armour' | null {
  const point = aimPoint(run);
  if (!point) return null;
  const { gate, ship } = run;
  // a gate cannot be flown around, so arriving at it is enough
  const arrived = gate
    ? missile.ahead > point.ahead - 4
    : Math.abs(missile.ahead - point.ahead) < 14;
  if (!arrived) return null;
  if (Math.hypot(missile.u - point.u, (missile.y - point.y) * 1.25) < SHIP_HIT_RADIUS)
    return 'broken';
  if (gate) return 'armour';
  if (!ship || taskOf(run) !== 'flagship') return null;
  const across = Math.abs(missile.u - ship.u) < FLAGSHIP_WIDTH;
  return across && Math.abs(missile.y - ship.y) < FLAGSHIP_HEIGHT ? 'armour' : null;
}

/** Is it time for a missile to come? */
export function isInReach(run: Run): boolean {
  const { gate, ship } = run;
  if (gate) {
    const ahead = gate.s - run.s;
    return ahead < firingDistance(run) && ahead > firingDistance(run) - TOO_LATE;
  }
  if (!ship) return false;
  return taskOf(run) === 'flagship' ? ship.ahead > FLAGSHIP_AHEAD - 20 : ship.ahead < FIRING_RANGE;
}

// ---- moving them

export function moveTarget(run: Run, dt: number): void {
  const task = taskOf(run);
  if (task === 'pack') movePack(run, dt);
  else if (task === 'gate') moveGate(run, dt);
  else if (task === 'flagship') moveFlagship(run, dt);
  else moveShip(run, dt);
  if (run.mines.length) run.mines = run.mines.filter((mine) => mine.s > run.s - 40);
}

function arrives(run: Run, dt: number): boolean {
  run.untilShip -= dt;
  return run.untilShip <= 0;
}

function moveShip(run: Run, dt: number): void {
  if (!run.ship && arrives(run, dt)) {
    run.ship = { ahead: 900, u: 0, y: 60, phase: run.lights * 2.1, index: run.lights };
    run.events.push({ type: 'ship' });
  }
  const { ship } = run;
  if (!ship) return;
  ship.phase += dt;
  ship.ahead += (SHIP_AHEAD - ship.ahead) * ease(1.9, dt);
  let wantU = Math.sin(ship.phase * 0.62 + ship.index) * 34;
  const wantY = 58 + Math.sin(ship.phase * 0.47 + ship.index * 2) * 17;
  for (const rock of obstaclesNear(run, run.s + ship.ahead + 90, 130)) {
    if (rock.kind !== 'pillar' || run.fallen.has(rock.id)) continue;
    if (Math.abs(wantU - rock.u) < rock.radius + 26)
      wantU = rock.u + (rock.u > 0 ? -1 : 1) * (rock.radius + 30);
  }
  steer(ship, wantU, wantY, dt);
}

function steer(ship: EnemyShip, wantU: number, wantY: number, dt: number): void {
  ship.u += clamp(wantU - ship.u, -1, 1) * Math.min(48 * dt, Math.abs(wantU - ship.u));
  ship.y += clamp(wantY - ship.y, -1, 1) * Math.min(26 * dt, Math.abs(wantY - ship.y));
}

// ---- a gate

/** How far away a gate stands when it is first put up: the first of the level further off. */
const FIRST_GATE = 1500;
const NEXT_GATE = 1000;
/** The gate is this far in front of the jet when the missile goes past it. */
const GATE_WHEN_PASSED = 205;
/** Closer than this to the firing distance and the missile would arrive after the jet. */
const TOO_LATE = 60;
/**
 * The lock slides, further on each gate. It keeps sliding while the missile flies its last stretch,
 * so a wide swing would carry it away from a swerve that was right.
 */
const SWINGS = [6, 11, 16] as const;
/** A gate may stand this much further on, to find a clear place. */
const GATE_SEARCH = 600;
const SWING_RATE = 0.75;

const firingDistance = (run: Run): number =>
  forwardSpeed(run) * secondsToReachJet(run) + GATE_WHEN_PASSED;

/** Seconds until a gate too close for a missile is behind the jet, or 0 when there is none. */
export function untilGateIsPast(run: Run): number {
  if (!run.gate) return 0;
  const ahead = run.gate.s - run.s;
  const speed = forwardSpeed(run);
  return ahead < firingDistance(run) + speed * 0.4 ? ahead / speed + 0.3 : 0;
}

function moveGate(run: Run, dt: number): void {
  if (!run.gate && arrives(run, dt)) {
    run.gate = placeGate(run);
    run.events.push({ type: 'gate' });
  }
  const { gate } = run;
  if (!gate) return;
  gate.phase += dt;
  gate.u = gate.middle + Math.sin(gate.phase * SWING_RATE) * gate.swing;
}

/**
 * A gate must be fair: it stands clear of the rocks, and the missile's last stretch to the lock,
 * which the jet has to fly too, is the clearest there is around the place it would like to be.
 * That stretch begins well before the missile locks: a rock there would push the jet out of line.
 */
const CLEAR_STRETCH = 580;

function placeGate(run: Run): Gate {
  const nth = run.lights - run.legStart;
  const swing = SWINGS[Math.min(SWINGS.length - 1, nth)]!;
  const from = run.s + (nth === 0 ? FIRST_GATE : NEXT_GATE);
  const like = Math.sin(run.canyon.seed * 1.7 + from * 0.013) * 34;
  let best = { score: -Infinity, s: from, u: 0, y: 58 };
  for (let s = from; s <= from + GATE_SEARCH; s += 24)
    for (let u = -36; u <= 36; u += 6)
      for (const y of [44, 56, 68]) {
        const score =
          Math.min(24, roomTo(run, s, u, y, swing)) * 3 -
          Math.abs(u - like) * 0.4 -
          (s - from) * 0.03;
        if (score > best.score) best = { score, s, u, y };
      }
  return { s: best.s, middle: best.u, u: best.u, y: best.y, swing, phase: nth * 2 };
}

/** The smallest gap between the lock's path and any rock on the way to it. */
function roomTo(run: Run, s: number, u: number, y: number, swing: number): number {
  const { shape } = run.canyon;
  let room = Infinity;
  for (let back = 0; back <= CLEAR_STRETCH; back += 60)
    room = Math.min(room, wallDistance(u < 0 ? -1 : 1, s - back, y, shape) - Math.abs(u) - swing);
  for (const rock of obstaclesNear(run, s - CLEAR_STRETCH / 2, CLEAR_STRETCH / 2 + 40)) {
    const depth = rock.kind === 'pillar' ? rock.radius * 1.12 : rock.depth;
    if (Math.abs(rock.s - s) < depth + 22) return -Infinity;
    if (rock.s > s) continue;
    room = Math.min(
      room,
      rock.kind === 'pillar'
        ? Math.abs(u - rock.u) - depth - swing
        : archHeight(rock, u) - rock.thickness - y,
    );
  }
  return room;
}

// ---- the flagship

const FLAGSHIP_AHEAD = 185;
/** It comes from behind, low over the jet. */
const FLAGSHIP_FROM = { ahead: -330, y: 122 } as const;
const MINE_EVERY = 1.1;
/** Rockets in its first net. Every second engine adds one. */
const FIRST_NET = 5;
/** Where on its back the rockets leave from. */
const LAUNCHERS = [
  { u: -30, y: 16 },
  { u: 30, y: 16 },
] as const;

function moveFlagship(run: Run, dt: number): void {
  if (!run.ship && arrives(run, dt)) {
    run.ship = { ...FLAGSHIP_FROM, u: 0, phase: 0, index: 0 };
    run.untilMissile = 1;
    run.untilMine = 1.5;
    // the first missile comes alone: one thing at a time
    run.untilVolley = Infinity;
    run.events.push({ type: 'ship' });
  }
  const { ship } = run;
  if (!ship) return;
  ship.phase += dt;
  ship.ahead += Math.min(230 * dt, (FLAGSHIP_AHEAD - ship.ahead) * ease(2.2, dt));
  const over = ship.ahead < 90;
  steer(
    ship,
    Math.sin(ship.phase * 0.5) * 9,
    over ? 122 : 60 + Math.sin(ship.phase * 0.4) * 9,
    dt * (over ? 1 : 2),
  );
  breakRocks(run, ship);
  if (ship.ahead <= FLAGSHIP_AHEAD - 20) return;
  dropMines(run, dt);
  run.untilVolley -= dt;
  if (run.untilVolley > 0) return;
  run.untilVolley = Infinity;
  const count = FIRST_NET + (engineIndex(run) >> 1);
  fireVolley(
    run,
    count,
    LAUNCHERS.map(({ u, y }) => ({ ahead: ship.ahead, u: ship.u + u, y: ship.y + y })),
  );
}

/** From its fourth engine on, the net and the missile come at the same time. */
const BOTH_FROM = 3;

/** After every missile the flagship answers with a net, and then sends the next missile. */
export function answerWithNet(run: Run): void {
  run.untilVolley = 0.35;
  run.untilMissile = engineIndex(run) < BOTH_FROM ? 1.5 : 0.75;
}

/** How close a net comes before it is set. */
export const flagshipLock = (run: Run): number => 108 - engineIndex(run) * 5;

/** Nothing in the canyon is wide enough for it, so it goes through. */
function breakRocks(run: Run, ship: EnemyShip): void {
  const s = run.s + ship.ahead;
  for (const rock of obstaclesNear(run, s, 45)) {
    if (run.fallen.has(rock.id)) continue;
    run.fallen.add(rock.id);
    const y = rock.kind === 'pillar' ? rock.height / 2 : archHeight(rock, 0);
    run.events.push({ type: 'fall', obstacle: rock, u: rock.kind === 'pillar' ? rock.u : 0, y });
  }
}

/** Mines fall beside the line to the engine, never on it: they make a wide swerve dangerous. */
function dropMines(run: Run, dt: number): void {
  run.untilMine -= dt;
  const point = aimPoint(run);
  if (run.untilMine > 0 || !point) return;
  run.untilMine = MINE_EVERY;
  const id = ++run.dropped;
  const side = id % 2 ? 1 : -1;
  const aside = 24 + ((id * 7) % 5) * 3;
  run.mines = [
    ...run.mines,
    {
      id,
      s: run.s + point.ahead - 12,
      u: clamp(point.u + side * aside, -62, 62),
      y: point.y + (((id * 5) % 7) - 3) * 2.5,
    },
  ];
}
