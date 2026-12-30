/** Level two: packs of enemy jets, and the guns to bring them down with. */
import { ease } from './math';
import { fireVolley } from './rockets';
import type { Bandit, Run } from './state';

const PACK_AHEAD = 215;
/** They overtake the jet from behind, wide of it on both sides. */
const PACK_FROM = -210;
/** Shots needed to bring one down. */
export const ARMOUR = 42;
/** After this many it breaks away to the other side of the pack. */
const DODGE_AFTER = 6;
const SHOTS_EACH_SECOND = 14;
const SHOT_SPEED = 950;
const SHOT_RANGE = 380;
/** A shot that passes this close to a jet hits it. */
export const SHOT_HIT_RADIUS = 9.5;
/** A shot also bends a little towards what it was meant for, as far as this from the line. */
const SHOT_PULL = 12;
const ROCKET_SHOT_RADIUS = 5;
/** Rockets in one net, and the seconds to wait after each net, pack by pack. */
const NETS = [
  { rockets: 5, waits: [1.7] },
  { rockets: 6, waits: [1.8, 0.7] },
  { rockets: 7, waits: [1.5, 0.6] },
] as const;

/** Where each jet flies in a pack, from its middle. */
const SLOTS = [
  { u: -17, y: 3, ahead: 0 },
  { u: 17, y: -3, ahead: 10 },
  { u: 0, y: 15, ahead: 26 },
  { u: 0, y: -14, ahead: 38 },
] as const;

export function movePack(run: Run, dt: number): void {
  if (!run.bandits.length) {
    run.untilShip -= dt;
    if (run.untilShip > 0) return;
    sendPack(run);
  }
  const middle = run.seconds * 0.55;
  for (const bandit of run.bandits) moveBandit(bandit, middle, dt);
  fireNets(run, dt);
}

function sendPack(run: Run): void {
  const count = run.level.legs[run.leg]!.lights - (run.lights - run.legStart);
  run.bandits = Array.from({ length: count }, (_, slot) => ({
    id: ++run.made,
    slot,
    ahead: PACK_FROM - slot * 34,
    u: run.u + (slot % 2 ? 1 : -1) * (30 + slot * 5),
    y: run.y + 9 + slot * 4,
    phase: slot * 1.9 + run.random() * 2,
    armour: ARMOUR,
  }));
  run.untilVolley = 2.6;
  run.nets = 1;
  run.events.push({ type: 'pack', count });
}

function moveBandit(bandit: Bandit, middle: number, dt: number): void {
  const slot = SLOTS[bandit.slot]!;
  bandit.phase += dt;
  const want = PACK_AHEAD + slot.ahead;
  bandit.ahead += Math.min(290 * dt, (want - bandit.ahead) * ease(2.4, dt));
  // until it is well past the jet it keeps to its own side
  if (bandit.ahead < 70) return;
  // the pack swings from side to side, and each jet rolls around its place in it
  const wantU = Math.sin(middle) * 33 + slot.u + Math.sin(bandit.phase * 1.25) * 15;
  const wantY = 57 + Math.sin(middle * 0.8 + 1) * 13 + slot.y + Math.cos(bandit.phase * 1.05) * 6;
  bandit.u += (wantU - bandit.u) * ease(1.7, dt);
  bandit.y += (wantY - bandit.y) * ease(1.7, dt);
}

function fireNets(run: Run, dt: number): void {
  const ready = run.bandits.filter((bandit) => bandit.ahead > PACK_AHEAD - 40);
  run.untilVolley -= dt;
  if (run.untilVolley > 0 || !ready.length) return;
  const { rockets, waits } = NETS[Math.min(run.leg, NETS.length - 1)]!;
  // later packs fire twice: the way out of the first net must not end in the second
  run.untilVolley = waits[run.nets++ % waits.length]!;
  fireVolley(run, rockets, ready);
}

/** Rockets of later packs leave less time to find the gap. */
export const packLock = (run: Run): number => 122 - run.leg * 13;

// ---- the guns

export function fireGuns(run: Run, firing: boolean, dt: number): void {
  run.untilShot = Math.max(0, run.untilShot - dt);
  if (firing && run.untilShot === 0) {
    run.untilShot = 1 / SHOTS_EACH_SECOND;
    run.shots = [...run.shots, { id: ++run.made, ahead: 10, u: run.u, y: run.y }];
    run.events.push({ type: 'shot' });
  }
}

/** Moves the shots. Returns the enemy jet that has just been brought down, if there is one. */
export function moveShots(run: Run, dt: number): Bandit | null {
  let down: Bandit | null = null;
  const spent = new Set<number>();
  for (const shot of run.shots) {
    const before = shot.ahead;
    shot.ahead += SHOT_SPEED * dt;
    const rocket = run.rockets.find(
      ({ ahead, u, y, age }) =>
        age > 0 &&
        ahead > before - 8 &&
        ahead <= shot.ahead + 4 &&
        Math.hypot(u - shot.u, y - shot.y) < ROCKET_SHOT_RADIUS,
    );
    if (rocket) {
      spent.add(shot.id);
      run.rockets = run.rockets.filter((other) => other !== rocket);
      run.events.push({ type: 'burst', s: run.s + rocket.ahead, u: rocket.u, y: rocket.y });
      continue;
    }
    const target = nearestBandit(run, shot);
    if (!target) continue;
    const pull = ease(16, dt);
    shot.u += (target.u - shot.u) * pull;
    shot.y += (target.y - shot.y) * pull;
    if (before >= target.ahead || shot.ahead < target.ahead) continue;
    if (Math.hypot(target.u - shot.u, target.y - shot.y) > SHOT_HIT_RADIUS) continue;
    spent.add(shot.id);
    target.armour--;
    if (target.armour % DODGE_AFTER === 0) target.phase += Math.PI * 0.8;
    if (target.armour > 0) {
      run.events.push({ type: 'spark', s: run.s + target.ahead, u: shot.u, y: shot.y });
      continue;
    }
    run.bandits = run.bandits.filter((other) => other !== target);
    down = target;
    break;
  }
  run.shots = run.shots.filter((shot) => shot.ahead < SHOT_RANGE && !spent.has(shot.id));
  return down;
}

/** The enemy jet closest to the line of this shot, of those still in front of it. */
function nearestBandit(run: Run, shot: { ahead: number; u: number; y: number }): Bandit | null {
  let best: Bandit | null = null;
  let least = SHOT_PULL;
  for (const bandit of run.bandits) {
    if (bandit.ahead < shot.ahead - 12 || bandit.ahead < 40) continue;
    const off = Math.hypot(bandit.u - shot.u, bandit.y - shot.y);
    if (off >= least) continue;
    least = off;
    best = bandit;
  }
  return best;
}

/** Is a shot fired now going to bend onto this jet? */
export const isInSights = (run: Run, bandit: Bandit): boolean =>
  bandit.ahead > 60 && Math.hypot(bandit.u - run.u, bandit.y - run.y) < SHOT_PULL;
