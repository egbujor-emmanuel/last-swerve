/**
 * Nets of rockets. They burst out of the enemy in front, spread, turn, and come back at the jet
 * together. At one moment the whole net locks: from then on every rocket flies straight, so there
 * is always a gap, and the player has to see it and be in it.
 */
import { clamp, ease } from './math';
import type { Rocket, Run } from './state';

/** The jet is hit by a rocket that crosses its path within this distance. */
export const ROCKET_HIT_RADIUS = 5.2;
/** How fast the distance to the jet closes. */
export const ROCKET_SPEED = 235;
/** Rockets of one net leave this many seconds apart. */
const RIPPLE = 0.075;
const BURST_SECONDS = 0.55;
/** Space between two rockets of a net, where they cross the jet's path. */
const SPACING = 13;
/** A net is set for where the jet is heading, this many seconds on. Drifting is not a way out. */
const LEAD = 0.24;

interface Place {
  readonly u: number;
  readonly y: number;
}

/** The shapes a net comes in. One rocket always comes straight at the jet, so nobody can sit still. */
function shapeOf(kind: number, count: number, turn: number): Place[] {
  const inLine = (angle: number): Place[] =>
    Array.from({ length: count }, (_, i) => {
      const along = Math.ceil(i / 2) * (i % 2 ? 1 : -1) * SPACING;
      return { u: Math.cos(angle) * along, y: Math.sin(angle) * along };
    });
  // side by side, on top of each other, or on a slope
  if (kind < 0.55) return inLine(([0, Math.PI / 2, 0.7, -0.7] as const)[Math.floor(turn * 4)] ?? 0);
  // one in the middle and the rest around it
  return Array.from({ length: count }, (_, i) => {
    if (!i) return { u: 0, y: 0 };
    const angle = (i / (count - 1) + turn) * Math.PI * 2;
    return { u: Math.cos(angle) * SPACING * 1.25, y: Math.sin(angle) * SPACING * 1.25 };
  });
}

/** Fires a net of `count` rockets, shared between these places. */
export function fireVolley(
  run: Run,
  count: number,
  launchers: readonly (Place & { ahead: number })[],
): void {
  const first = launchers[0];
  if (!first) return;
  const net = ++run.made;
  const shape = shapeOf(run.random(), count, run.random());
  const rockets = shape.map(({ u, y }, i): Rocket => {
    const from = launchers[i % launchers.length]!;
    const angle = ((i + run.random() * 0.5) / count) * Math.PI * 2;
    return {
      id: ++run.made,
      net,
      ahead: from.ahead,
      u: from.u,
      y: from.y,
      age: -i * RIPPLE,
      outU: Math.cos(angle) * 78,
      outY: Math.sin(angle) * 46 + 26,
      asideU: u,
      asideY: y,
      cross: null,
      from: null,
    };
  });
  run.rockets = [...run.rockets, ...rockets];
  run.events.push({ type: 'volley', count, ahead: first.ahead, u: first.u, y: first.y });
}

/** The first rocket this close settles where the whole net will cross. */
function lockNet(run: Run, net: number): void {
  for (const rocket of run.rockets) {
    if (rocket.net !== net || rocket.cross) continue;
    rocket.cross = {
      u: run.u + run.speedU * LEAD + rocket.asideU,
      y: Math.max(12, run.y + run.speedY * LEAD + rocket.asideY),
    };
    rocket.from = { ahead: Math.max(1, rocket.ahead), u: rocket.u, y: rocket.y };
  }
  run.events.push({ type: 'net' });
}

/** Moves every rocket. Returns true when one of them hits the jet. */
export function moveRockets(run: Run, dt: number, lockAt: number): boolean {
  let struck = false;
  for (const rocket of run.rockets) {
    rocket.age += dt;
    if (rocket.age < 0) continue;
    const before = rocket.ahead;
    if (rocket.cross && rocket.from) {
      rocket.ahead -= ROCKET_SPEED * dt;
      const left = clamp(rocket.ahead / rocket.from.ahead, -0.5, 1);
      rocket.u = rocket.cross.u + (rocket.from.u - rocket.cross.u) * left;
      rocket.y = rocket.cross.y + (rocket.from.y - rocket.cross.y) * left;
    } else if (rocket.age < BURST_SECONDS) {
      const slowing = 1 - rocket.age / BURST_SECONDS;
      rocket.u += rocket.outU * slowing * dt;
      rocket.y += rocket.outY * slowing * dt;
      rocket.ahead -= ROCKET_SPEED * (1 - slowing) * dt;
    } else {
      rocket.ahead -= ROCKET_SPEED * dt;
      rocket.u += (run.u + rocket.asideU - rocket.u) * ease(2.6, dt);
      rocket.y += (run.y + rocket.asideY - rocket.y) * ease(2.6, dt);
      if (rocket.ahead < lockAt) lockNet(run, rocket.net);
    }
    if (before < 0 || rocket.ahead >= 0) continue;
    const distance = Math.hypot(rocket.u - run.u, rocket.y - run.y);
    if (distance < ROCKET_HIT_RADIUS && run.shield <= 0) struck = true;
    else run.events.push({ type: 'whizz', distance });
  }
  run.rockets = run.rockets.filter((rocket) => rocket.ahead > -60);
  return struck;
}

/** The rockets that are set on a place in the jet's path and have not reached it yet. */
export const comingAtJet = (run: Run): Rocket[] =>
  run.rockets.filter((rocket) => rocket.cross !== null && rocket.ahead > 0);
