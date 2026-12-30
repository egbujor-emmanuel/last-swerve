/** The three levels of one flight. Each asks for something else from the same missile. */

export type Task = 'ship' | 'gate' | 'flagship';

export interface Level {
  readonly task: Task;
  /** How many lights this level puts on. */
  readonly lights: number;
  readonly name: string;
  readonly goal: string;
}

export const LEVELS: readonly Level[] = [
  { task: 'ship', lights: 3, name: 'The canyon', goal: 'Make their missile hit their ship' },
  { task: 'gate', lights: 3, name: 'The gates', goal: 'Make the missile break the lock' },
  { task: 'flagship', lights: 3, name: 'The flagship', goal: 'Break its three engines' },
];

/** The level being flown when this many lights are on. */
export function levelAt(lights: number): number {
  let end = 0;
  const index = LEVELS.findIndex((level) => lights < (end += level.lights));
  return index < 0 ? LEVELS.length - 1 : index;
}

/** The version that was approved by playing it: nine lights and nothing else. Used by the tests. */
export const SHIPS_ONLY: readonly Level[] = [{ ...LEVELS[0]!, lights: 9 }];
