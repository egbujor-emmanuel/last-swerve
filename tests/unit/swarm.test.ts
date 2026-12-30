import { describe, expect, test } from 'vitest';
import { LEVELS } from '../../src/core/levels';
import { ROCKET_HIT_RADIUS, comingAtJet } from '../../src/core/rockets';
import { JETS, createRun, hitAt, type Run } from '../../src/core/run';
import { atLeg, flyFor, still, types } from './flying';

/** The pack is in place, and nothing has been fired yet. */
const facing = (leg = 0): Run => {
  const run = Object.assign(atLeg(1, leg), { shield: 9 });
  flyFor(run, 2.4, still);
  return Object.assign(run, { shield: 0 });
};
const chase = (run: Run): [number, number, boolean] => {
  const [first] = run.bandits;
  return first ? [first.u, first.y, true] : [run.u, run.y, true];
};

test.each([
  [0, 2],
  [1, 3],
  [2, 4],
])('pack %i has %i jets, and they come from behind', (leg, count) => {
  const run = Object.assign(atLeg(1, leg), { shield: 9 });
  const events = flyFor(run, 0.2, still);
  expect(events).toContainEqual({ type: 'pack', count });
  expect(run.bandits).toHaveLength(count);
  expect(run.bandits.every(({ ahead }) => ahead < 0)).toBe(true);
  flyFor(run, 2.2, still);
  expect(run.bandits.every(({ ahead }) => ahead > 150)).toBe(true);
});

describe('the guns', () => {
  test('bring a jet down, and each jet is one light', () => {
    const run = Object.assign(facing(), { shield: 99 });
    const events = flyFor(run, 8, chase);
    expect(types(events)).toEqual(expect.arrayContaining(['shot', 'spark', 'hit']));
    expect(run.lights).toBeGreaterThan(0);
    expect(events.filter(({ type }) => type === 'hit')).toHaveLength(run.lights);
  });

  test('only fire while the button is down', () => {
    const run = Object.assign(facing(), { shield: 99 });
    expect(types(flyFor(run, 2, still))).not.toContain('shot');
  });

  test('do not hit a jet that is out of the sights', () => {
    const run = facing();
    const away = Math.max(...run.bandits.map(({ u }) => u)) + 60;
    Object.assign(run, { shield: 99, u: away, untilVolley: 99 });
    expect(types(flyFor(run, 0.5, () => [away, 55, true]))).not.toContain('spark');
  });

  test('shoot a hole in the net', () => {
    const run = Object.assign(facing(), { untilVolley: 0 });
    const events = flyFor(run, 1.6, (now) => [now.u, now.y, true]);
    expect(types(events)).toContain('burst');
  });

  test('stay silent in the other levels', () => {
    for (const level of [LEVELS[0], LEVELS[2]]) {
      const run = createRun(3, level);
      expect(types(flyFor(run, 1, () => [0, 55, true]))).not.toContain('shot');
    }
  });
});

describe('a net of missiles', () => {
  const locked = (leg = 0): Run => {
    const run = Object.assign(facing(leg), { untilVolley: 0 });
    flyFor(run, 0.01, still);
    // one net at a time
    run.untilVolley = 99;
    for (let i = 0; i < 400 && !comingAtJet(run).length; i++) flyFor(run, 0.008, still);
    return run;
  };

  test('locks all at once and then flies straight', () => {
    const run = locked(2);
    expect(run.rockets.length).toBe(7);
    expect(run.rockets.every(({ cross }) => cross !== null)).toBe(true);
    const crosses = run.rockets.map(({ cross }) => cross);
    flyFor(run, 0.2, () => [40, 80]);
    expect(run.rockets.map(({ cross }) => cross)).toEqual(crosses);
  });

  test.each([0, 1, 2])('costs a jet for staying put (pack %i)', (leg) => {
    const run = locked(leg);
    const events = flyFor(run, 0.8, still);
    expect(events).toContainEqual(expect.objectContaining({ type: 'crash', cause: 'missile' }));
    expect(run.jets).toBe(JETS - 1);
    expect(run.rockets).toEqual([]);
  });

  test.each([0, 1, 2])('always has a way out that a jet can reach in time (pack %i)', (leg) => {
    const run = locked(leg);
    const net = comingAtJet(run).map(({ cross }) => cross!);
    const ways = Array.from({ length: 24 }, (_, i) => {
      const angle = (i / 24) * Math.PI * 2;
      return [run.u + Math.cos(angle) * 24, run.y + Math.sin(angle) * 24] as const;
    });
    const out = ways.find(([u, y]) =>
      net.every((cross) => Math.hypot(cross.u - u, cross.y - y) > ROCKET_HIT_RADIUS + 3),
    );
    expect(out).toBeDefined();
    const events = types(flyFor(run, 0.7, () => [out![0], out![1]]));
    expect(events).toContain('whizz');
    expect(events).not.toContain('crash');
  });
});

test('above the clouds there is nothing to fly into', () => {
  const run = createRun(3, LEVELS[1]);
  expect(run.canyon.obstacles).toEqual([]);
  expect(hitAt(run, 700, 300, 50)).toBeNull();
  Object.assign(run, { shield: 0, untilShip: 99 });
  flyFor(run, 4, () => [0, -200]);
  expect(run.jets).toBe(JETS);
  expect(run.y).toBeGreaterThan(10);
});
