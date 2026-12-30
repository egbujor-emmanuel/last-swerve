import { LEVELS } from '../../src/core/levels';
import { STEP, createRun, stepRun, takeEvents, type Run, type RunEvent } from '../../src/core/run';
import { aimPoint } from '../../src/core/targets';

type Hands = (run: Run) => [u: number, y: number, pressing?: boolean];

/** Flies for this long, or until the run ends, and returns everything that happened. */
export const flyFor = (run: Run, seconds: number, hands: Hands): RunEvent[] => {
  const seen: RunEvent[] = [];
  for (let t = 0; t < seconds && run.state !== 'won' && run.state !== 'over'; t += STEP) {
    const [u, y, pressing] = hands(run);
    stepRun(run, u, y, STEP, pressing);
    seen.push(...takeEvents(run));
  }
  return seen;
};

export const types = (events: readonly RunEvent[]): string[] => events.map((event) => event.type);

/** A run that has just reached this leg of a level, with the quiet moment nearly over. */
export const atLeg = (level: 0 | 1 | 2, leg: number, seed = 3): Run => {
  const run = createRun(seed, LEVELS[level]);
  const lights = LEVELS[level].legs.slice(0, leg).reduce((sum, { lights }) => sum + lights, 0);
  return Object.assign(run, { leg, lights, legStart: lights, untilShip: 0.1, s: 3000, shield: 0 });
};

/** Flies in line with the target and never swerves. */
export const inLine: Hands = (run) => {
  const point = aimPoint(run);
  return point ? [point.u, point.y] : [0, 55];
};
export const still: Hands = (run) => [run.u, run.y];
