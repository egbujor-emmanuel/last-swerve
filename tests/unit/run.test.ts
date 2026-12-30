import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { seededRandom } from '../../src/core/math';
import { Pilot } from '../../src/core/pilot';
import { LEVELS, SHIPS_ONLY } from '../../src/core/levels';
import { JETS, STEP, createRun, hitAt, stepRun, takeEvents, type Run } from '../../src/core/run';
import { CANYON_LENGTH, rimHeight, wallDistance } from '../../src/core/canyon';

interface Flight {
  seed: number;
  delay: number;
  shake: number;
  seconds: number;
  ships: number;
  jets: number;
  events: number;
  samples: number[][];
}
const flights: Flight[] = JSON.parse(readFileSync('tests/fixtures/approved-flights.json', 'utf8'));

const flyFor = (run: Run, seconds: number, u = 0, y = 55) => {
  const seen: string[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    stepRun(run, u, y, STEP);
    seen.push(...takeEvents(run).map((event) => event.type));
  }
  return seen;
};

describe('the rules match the version that was approved by playing it', () => {
  test.each(flights)('canyon $seed flown with $delay s delay', (flight) => {
    const run = createRun(flight.seed, SHIPS_ONLY);
    const pilot = new Pilot(flight, seededRandom(flight.seed * 31));
    let events = 0;
    const samples: number[][] = [];
    for (let i = 0; i < 120 * 120 && (run.state === 'flying' || run.state === 'crashed'); i++) {
      const [u, y] = pilot.aim(run);
      stepRun(run, u, y, STEP);
      events += takeEvents(run).length;
      if (i % 60 === 0)
        samples.push([run.s, run.u, run.y, run.lights, run.jets].map((v) => +v.toFixed(6)));
    }
    expect(samples).toEqual(flight.samples);
    expect({ seconds: run.seconds, lights: run.lights, jets: run.jets, events }).toEqual({
      seconds: flight.seconds,
      lights: flight.ships,
      jets: flight.jets,
      events: flight.events,
    });
  });
});

describe('crashes', () => {
  test('water, rock and open air are told apart', () => {
    const run = createRun(3);
    expect(hitAt(run, 700, 0, 1)).toBe('water');
    expect(hitAt(run, 700, 200, 50)).toBe('wall');
    expect(hitAt(run, 700, 200, rimHeight(1, 700, run.canyon.shape) + 5)).toBeNull();
    expect(hitAt(run, 700, 0, 50)).toBeNull();
  });

  test('touching a wall is a crash exactly where the wall is drawn', () => {
    const run = createRun(3);
    const wall = wallDistance(1, 900, 50, run.canyon.shape);
    expect(hitAt(run, 900, wall - 0.01, 50)).toBeNull();
    expect(hitAt(run, 900, wall + 0.01, 50)).toBe('wall');
  });

  test('a new jet cannot be lost while its shield is on', () => {
    const run = createRun(3);
    flyFor(run, 2, 0, -50);
    expect(run.jets).toBe(JETS);
  });

  test('flying into the water costs a jet, and the third one ends the run', () => {
    const run = createRun(3);
    const seen = flyFor(run, 20, 0, -50);
    expect(seen.filter((type) => type === 'crash')).toHaveLength(3);
    expect(seen.filter((type) => type === 'respawn')).toHaveLength(2);
    expect(seen.at(-1)).toBe('over');
    expect(run.state).toBe('over');
  });

  test('nothing moves after the end', () => {
    const run = createRun(3);
    flyFor(run, 20, 0, -50);
    const { s, seconds } = run;
    flyFor(run, 1);
    expect([run.s, run.seconds]).toEqual([s, seconds]);
  });

  test('a run that reaches the end of the canyon ends', () => {
    const run = createRun(3);
    run.s = CANYON_LENGTH - 610;
    run.shield = 5;
    expect(flyFor(run, 0.5)).toContain('over');
  });
});

describe('the missile', () => {
  const lockedRun = (levels = LEVELS) => {
    const run = createRun(3, levels);
    run.shield = 0;
    run.s = 200;
    run.y = 55;
    run.missile = { ahead: -20, u: 0, y: 55, locked: true, speed: 165 };
    run.ship = { ahead: 178, u: 0, y: 55, phase: 0, index: 0 };
    return run;
  };

  test('hits a jet that stays in its way', () => {
    const run = lockedRun();
    stepRun(run, 0, 55, STEP);
    const seen = flyFor(run, 0.3);
    expect(seen).toContain('crash');
    expect(run.jets).toBe(JETS - 1);
  });

  test('hits the ship when the jet swerves', () => {
    const run = lockedRun();
    const seen = flyFor(run, 1, 34, 60);
    expect(seen).toContain('pass');
    expect(seen).toContain('hit');
    expect(run.lights).toBe(1);
    expect(run.lastHitAt).toBeGreaterThan(0);
  });

  test('misses a ship that is not behind the jet', () => {
    const run = lockedRun();
    run.ship!.u = 60;
    const seen = flyFor(run, 1, -34, 60);
    expect(seen).not.toContain('hit');
    expect(run.lights).toBe(0);
  });

  test('knocks down the rock it hits', () => {
    const run = createRun(3);
    const pillar = run.canyon.obstacles.find((rock) => rock.kind === 'pillar')!;
    if (pillar.kind !== 'pillar') throw new Error('expected a pillar');
    run.shield = 9;
    run.s = pillar.s - 150;
    run.missile = { ahead: 5, u: pillar.u, y: 50, locked: true, speed: 460 };
    const seen = flyFor(run, 0.4);
    expect(seen).toContain('fall');
    expect(run.fallen.has(pillar.id)).toBe(true);
    expect(hitAt(run, pillar.s, pillar.u, 50)).toBeNull();
  });

  test('the ninth ship wins the run', () => {
    const run = lockedRun(SHIPS_ONLY);
    run.lights = 8;
    expect(flyFor(run, 1, 34, 60)).toContain('won');
    expect(run.state).toBe('won');
  });
});
