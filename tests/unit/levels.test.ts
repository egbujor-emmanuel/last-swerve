import { describe, expect, test } from 'vitest';
import { LEVELS } from '../../src/core/levels';
import { seededRandom } from '../../src/core/math';
import { Pilot } from '../../src/core/pilot';
import {
  JETS,
  LIGHTS,
  STEP,
  createRun,
  forwardSpeed,
  stepRun,
  takeEvents,
  type Run,
  type RunEvent,
} from '../../src/core/run';
import { ENGINES, aimPoint } from '../../src/core/targets';

const flyFor = (run: Run, seconds: number, aim: (run: Run) => [number, number]): RunEvent[] => {
  const seen: RunEvent[] = [];
  for (let t = 0; t < seconds && run.state !== 'won' && run.state !== 'over'; t += STEP) {
    stepRun(run, ...aim(run), STEP);
    seen.push(...takeEvents(run));
  }
  return seen;
};
const types = (events: readonly RunEvent[]) => events.map((event) => event.type);

/** A run that has just reached this level, with the quiet moment nearly over. */
const atLevel = (level: number, seed = 3): Run => {
  const run = createRun(seed);
  const lights = LEVELS.slice(0, level).reduce((sum, { lights }) => sum + lights, 0);
  return Object.assign(run, { level, lights, levelStart: lights, untilShip: 0.1, s: 3000 });
};
/** Flies in line with the target and never swerves, with a shield so that it lives to tell. */
const inLine = (run: Run): [number, number] => {
  const point = aimPoint(run);
  return point ? [point.u, point.y] : [0, 55];
};

test('three levels put on nine lights between them', () => {
  expect(LEVELS.reduce((sum, { lights }) => sum + lights, 0)).toBe(LIGHTS);
  expect(new Set(LEVELS.map(({ task }) => task)).size).toBe(3);
});

test('a whole run goes through the lights, the gates and the engines, in that order', () => {
  const run = createRun(3);
  const pilot = new Pilot({ delay: 0.05, shake: 0 }, seededRandom(5));
  const events = flyFor(run, 200, (now) => pilot.aim(now));
  const hits = events.filter((event) => event.type === 'hit');
  expect(run.state).toBe('won');
  expect(hits.map((hit) => hit.type === 'hit' && hit.task)).toEqual([
    ...['ship', 'ship', 'ship'],
    ...['gate', 'gate', 'gate'],
    ...['flagship', 'flagship', 'flagship'],
  ]);
  expect(events.filter((event) => event.type === 'level').length).toBe(2);
});

describe('a new level', () => {
  const lastHit = (jets: number) => {
    const run = Object.assign(createRun(3), { lights: 2, jets, shield: 0, s: 200, y: 55 });
    run.missile = { ahead: 170, u: 0, y: 55, locked: true, speed: 165 };
    run.ship = { ahead: 178, u: 0, y: 55, phase: 0, index: 0 };
    return { run, events: flyFor(run, 0.1, () => [0, 55]) };
  };

  test('gives a lost jet back', () => {
    const { run, events } = lastHit(1);
    expect(events).toContainEqual({ type: 'level', level: 1, jet: true });
    expect([run.level, run.levelStart, run.jets]).toEqual([1, 3, 2]);
  });

  test('never gives more than a player starts with', () => {
    const { run, events } = lastHit(JETS);
    expect(events).toContainEqual({ type: 'level', level: 1, jet: false });
    expect(run.jets).toBe(JETS);
  });
});

describe('the gates', () => {
  test('a missile through the lock opens the gate, in time for the jet', () => {
    const run = atLevel(1);
    const pilot = new Pilot({ delay: 0.05, shake: 0 }, seededRandom(5));
    const events = flyFor(run, 9, (now) => pilot.aim(now));
    expect(types(events)).toContain('gate');
    const open = events.find((event) => event.type === 'open');
    expect(open).toMatchObject({ byJet: false });
    expect(run.lights).toBeGreaterThan(3);
    expect(run.jets).toBe(JETS);
  });

  test('a shut gate costs a jet', () => {
    const run = Object.assign(atLevel(1), { shield: 0 });
    run.gate = { s: run.s + 60, middle: 0, u: 0, y: 55, swing: 0, phase: 0 };
    const events = flyFor(run, 0.6, () => [0, 60]);
    expect(events).toContainEqual(expect.objectContaining({ type: 'crash', cause: 'gate' }));
    expect(events).toContainEqual(expect.objectContaining({ type: 'open', byJet: true }));
    expect(run.jets).toBe(JETS - 1);
    expect(run.lights).toBe(3);
  });

  test('a missile that misses the lock leaves the gate shut', () => {
    const run = Object.assign(atLevel(1), { shield: 0 });
    run.gate = { s: run.s + 200, middle: 40, u: 40, y: 55, swing: 0, phase: 2 };
    run.missile = { ahead: 10, u: -10, y: 55, locked: true, speed: 165 };
    const events = types(flyFor(run, 0.4, () => [0, 60]));
    expect(events).toContain('armour');
    expect(events).not.toContain('open');
    expect(run.gate).not.toBeNull();
  });

  test('a new jet is never sent into a gate that no missile can open in time', () => {
    const run = Object.assign(atLevel(1), { shield: 0, state: 'crashed', jets: 2 });
    run.gate = { s: run.s + 560, middle: 0, u: 0, y: 55, swing: 0, phase: 0 };
    flyFor(run, 1.5, () => [0, 55]);
    expect(run.shield * forwardSpeed(run)).toBeGreaterThan(run.gate.s - run.s);
  });

  test('every gate stands clear of the rocks around it', () => {
    for (let seed = 0; seed < 40; seed++) {
      const run = atLevel(1, seed);
      flyFor(run, 0.2, inLine);
      const { s } = run.gate!;
      const near = run.canyon.obstacles.filter((rock) => Math.abs(rock.s - s) < 22);
      expect(near).toEqual([]);
    }
  });
});

describe('the flagship', () => {
  const arrived = (): Run => {
    const run = Object.assign(atLevel(2), { shield: 99 });
    flyFor(run, 5, inLine);
    return run;
  };

  test('comes from behind and breaks the rocks in its way', () => {
    const run = Object.assign(atLevel(2), { shield: 99 });
    flyFor(run, 0.2, inLine);
    expect(run.ship!.ahead).toBeLessThan(0);
    const events = types(flyFor(run, 5, inLine));
    expect(run.ship!.ahead).toBeGreaterThan(150);
    expect(events).toContain('fall');
  });

  test('its engines break one by one, and only the open one counts', () => {
    const run = arrived();
    const at = (engine: number) => ({
      ahead: run.ship!.ahead - 10,
      u: run.ship!.u + ENGINES[engine]!.u,
      y: run.ship!.y + ENGINES[engine]!.y,
      locked: true,
      speed: 165,
    });
    run.missile = at(1);
    expect(types(flyFor(run, 0.05, inLine))).toContain('armour');
    expect(run.lights).toBe(6);
    for (const engine of [0, 1]) {
      run.missile = at(engine);
      expect(types(flyFor(run, 0.05, inLine))).toContain('hit');
      expect(run.ship).not.toBeNull();
    }
    run.missile = at(2);
    expect(types(flyFor(run, 0.05, inLine))).toEqual(expect.arrayContaining(['hit', 'won']));
    expect(run.ship).toBeNull();
    expect(run.mines).toEqual([]);
  });

  test('drops mines beside the line to the engine, and one costs a jet', () => {
    const run = arrived();
    expect(run.mines.length).toBeGreaterThan(0);
    Object.assign(run, { shield: 0, missile: null });
    run.mines = [{ id: 1, s: run.s + 20, u: run.u, y: run.y }];
    const events = flyFor(run, 0.3, () => [run.u, run.y]);
    expect(events).toContainEqual(expect.objectContaining({ type: 'crash', cause: 'mine' }));
  });
});
