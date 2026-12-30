import { describe, expect, test } from 'vitest';
import { LEVELS } from '../../src/core/levels';
import { seededRandom } from '../../src/core/math';
import { Pilot } from '../../src/core/pilot';
import { JETS, STOPS, STOP_SECONDS, createRun, forwardSpeed, type Run } from '../../src/core/run';
import { ENGINES } from '../../src/core/targets';
import { atLeg, flyFor, inLine, still, types } from './flying';

describe('the gates', () => {
  test('a missile through the lock opens the gate, in time for the jet', () => {
    const run = atLeg(2, 0);
    const pilot = new Pilot({ delay: 0.05, shake: 0 }, seededRandom(5));
    const events = flyFor(run, 9, (now) => pilot.aim(now));
    expect(types(events)).toContain('gate');
    expect(events.find(({ type }) => type === 'open')).toMatchObject({ byJet: false });
    expect(run.lights).toBeGreaterThan(0);
    expect(run.jets).toBe(JETS);
  });

  test('a shut gate costs a jet', () => {
    const run = atLeg(2, 0);
    run.gate = { s: run.s + 60, middle: 0, u: 0, y: 55, swing: 0, phase: 0 };
    const events = flyFor(run, 0.6, () => [0, 60]);
    expect(events).toContainEqual(expect.objectContaining({ type: 'crash', cause: 'gate' }));
    expect(events).toContainEqual(expect.objectContaining({ type: 'open', byJet: true }));
    expect([run.jets, run.lights]).toEqual([JETS - 1, 0]);
  });

  test('a missile that misses the lock leaves the gate shut', () => {
    const run = atLeg(2, 0);
    run.gate = { s: run.s + 200, middle: 40, u: 40, y: 55, swing: 0, phase: 2 };
    run.missile = { ahead: 10, u: -10, y: 55, locked: true, speed: 165 };
    const events = types(flyFor(run, 0.4, () => [0, 60]));
    expect(events).toContain('armour');
    expect(events).not.toContain('open');
    expect(run.gate).not.toBeNull();
  });

  test('a new jet is never sent into a gate that no missile can open in time', () => {
    const run = Object.assign(atLeg(2, 0), { state: 'crashed', jets: 2 });
    run.gate = { s: run.s + 560, middle: 0, u: 0, y: 55, swing: 0, phase: 0 };
    flyFor(run, 1.5, () => [0, 55]);
    expect(run.shield * forwardSpeed(run)).toBeGreaterThan(run.gate.s - run.s);
  });

  test('every gate stands clear of the rocks around it', () => {
    for (let seed = 0; seed < 40; seed++) {
      const run = Object.assign(atLeg(2, 0, seed), { shield: 9 });
      flyFor(run, 0.2, inLine);
      const { s } = run.gate!;
      const near = run.canyon.obstacles.filter((rock) => Math.abs(rock.s - s) < 22);
      expect(near).toEqual([]);
    }
  });
});

describe('the flagship', () => {
  const arrived = (): Run => {
    const run = Object.assign(atLeg(2, 1), { shield: 99 });
    flyFor(run, 5, inLine);
    return run;
  };
  const missileAt = (run: Run, engine: number) => ({
    ahead: run.ship!.ahead - 10,
    u: run.ship!.u + ENGINES[engine]!.u,
    y: run.ship!.y + ENGINES[engine]!.y,
    locked: true,
    speed: 165,
  });

  test('comes from behind and breaks the rocks in its way', () => {
    const run = Object.assign(atLeg(2, 1), { shield: 99 });
    flyFor(run, 0.2, inLine);
    expect(run.ship!.ahead).toBeLessThan(0);
    const events = types(flyFor(run, 5, inLine));
    expect(run.ship!.ahead).toBeGreaterThan(150);
    expect(events).toContain('fall');
  });

  test('its six engines break one by one, and only the open one counts', () => {
    const run = arrived();
    run.missile = missileAt(run, 1);
    expect(types(flyFor(run, 0.05, inLine))).toContain('armour');
    expect(run.lights).toBe(3);
    for (let engine = 0; engine < 6; engine++) {
      expect(run.ship).not.toBeNull();
      run.missile = missileAt(run, engine);
      expect(types(flyFor(run, 0.05, inLine))).toContain('hit');
    }
    expect(run.state).toBe('won');
    expect([run.ship, run.mines, run.rockets]).toEqual([null, [], []]);
  });

  test('answers a broken engine with a net of missiles', () => {
    const run = arrived();
    run.missile = missileAt(run, 0);
    const events = flyFor(run, 1, inLine);
    expect(events).toContainEqual(expect.objectContaining({ type: 'volley', count: 5 }));
  });

  test('drops mines on both sides of the line, and one costs a jet', () => {
    // the fifth engine is in the middle
    const run = Object.assign(atLeg(2, 1), { shield: 99, lights: 7 });
    const sides = new Set<number>();
    for (let i = 0; i < 80; i++) {
      flyFor(run, 0.1, still);
      run.mines.forEach(({ u }) => sides.add(Math.sign(u - run.ship!.u)));
    }
    expect(sides.size).toBe(2);
    Object.assign(run, { shield: 0, missile: null });
    run.mines = [{ id: 1, s: run.s + 20, u: run.u, y: run.y }];
    const events = flyFor(run, 0.3, still);
    expect(events).toContainEqual(expect.objectContaining({ type: 'crash', cause: 'mine' }));
  });
});

describe('stopping time', () => {
  const ready = (level: 0 | 1 | 2 = 2): Run => {
    const run = Object.assign(createRun(3, LEVELS[level]), { s: 500, untilShip: 99 });
    flyFor(run, 0.1, still);
    return run;
  };
  const press =
    (u = 0, y = 55) =>
    () =>
      [u, y, true] as [number, number, boolean];

  test('holds the world still while the jet keeps moving', () => {
    const run = ready();
    const free = ready();
    flyFor(free, 1, () => [30, 70]);
    const { s } = run;
    const events = types(flyFor(run, 1, press(30, 70)));
    expect(events).toContain('stop');
    expect(run.s - s).toBeLessThan((free.s - 500) * 0.1);
    expect(run.u).toBeCloseTo(free.u, 3);
  });

  test('ends by itself, and a held button does not stop it again', () => {
    const run = ready();
    const events = types(flyFor(run, STOP_SECONDS * 3, press()));
    expect(events.filter((type) => type === 'stop')).toHaveLength(1);
    expect(events).toContain('go');
    expect(run.stops).toBe(STOPS - 1);
  });

  test('works a few times, and a light gives one back', () => {
    const run = ready();
    for (let i = 0; i < STOPS + 2; i++) {
      flyFor(run, STOP_SECONDS + 0.1, press());
      flyFor(run, 0.1, still);
    }
    expect(run.stops).toBe(0);
    run.gate = { s: run.s + 180, middle: 0, u: 0, y: 55, swing: 0, phase: 0 };
    run.missile = { ahead: 176, u: 0, y: 55, locked: true, speed: 165 };
    flyFor(run, 0.1, still);
    expect([run.lights, run.stops]).toEqual([1, 1]);
  });

  test('is only for level three', () => {
    for (const level of [0, 1] as const)
      expect(types(flyFor(ready(level), 0.5, press()))).not.toContain('stop');
  });
});
