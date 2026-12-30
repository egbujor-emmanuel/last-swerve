import { describe, expect, test } from 'vitest';
import { LEVELS, isLevel, legEnds } from '../../src/core/levels';
import { seededRandom } from '../../src/core/math';
import { Pilot } from '../../src/core/pilot';
import { JETS, LIGHTS, createRun } from '../../src/core/run';
import { atLeg, flyFor } from './flying';

test('every level is a whole game: nine lights, and a true moment for each of the first eight', () => {
  for (const level of LEVELS) {
    expect(legEnds(level).at(-1)).toBe(LIGHTS);
    expect(level.moments).toHaveLength(LIGHTS - 1);
    for (const { source } of level.moments) expect(source).toMatch(/^https:\/\//);
  }
  expect(new Set(LEVELS.map(({ power }) => power)).size).toBe(3);
});

test('only 0, 1 and 2 are levels', () => {
  expect([0, 1, 2].every(isLevel)).toBe(true);
  expect([-1, 3, 1.5, '1', null, undefined].some(isLevel)).toBe(false);
});

test.each([
  [0, Array(9).fill('ship')],
  [1, Array(9).fill('pack')],
  [2, [...Array(3).fill('gate'), ...Array(6).fill('flagship')]],
])('level %i can be won, light by light', (index, tasks) => {
  const run = createRun(3, LEVELS[index]);
  const pilot = new Pilot({ delay: 0.05, shake: 0 }, seededRandom(5));
  const events = flyFor(run, 200, (now) => [...pilot.aim(now), pilot.press(now)]);
  const hits = events.filter((event) => event.type === 'hit');
  expect(run.state).toBe('won');
  expect(hits.map(({ task }) => task)).toEqual(tasks);
  expect(events.filter(({ type }) => type === 'leg')).toHaveLength(LEVELS[index]!.legs.length - 1);
});

describe('between the gates and the flagship', () => {
  const lastGate = (jets: number) => {
    const run = Object.assign(atLeg(2, 0), { lights: 2, jets });
    run.gate = { s: run.s + 180, middle: 0, u: 0, y: 55, swing: 0, phase: 0 };
    run.missile = { ahead: 176, u: 0, y: 55, locked: true, speed: 165 };
    return { run, events: flyFor(run, 0.1, () => [0, 55]) };
  };

  test('a lost jet comes back', () => {
    const { run, events } = lastGate(1);
    expect(events).toContainEqual({ type: 'leg', leg: 1, jet: true });
    expect([run.leg, run.legStart, run.jets]).toEqual([1, 3, 2]);
  });

  test('nobody gets more jets than they started with', () => {
    const { run, events } = lastGate(JETS);
    expect(events).toContainEqual({ type: 'leg', leg: 1, jet: false });
    expect(run.jets).toBe(JETS);
  });
});
