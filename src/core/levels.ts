/**
 * The three levels. Each is a whole game of its own, with nine lights, its own thing to do and
 * its own ending. The player chooses one before flying.
 */
import { CLOUD9_GAMES, CLOUD9_STORY, JETBRAINS_STORY, type Moment } from './moments';

export type Task = 'ship' | 'pack' | 'gate' | 'flagship';
/** What the one button does: nothing, fire the guns, or stop time. */
export type Power = 'none' | 'guns' | 'stop';

/** A stretch of a level that asks for one thing. */
export interface Leg {
  readonly task: Task;
  /** How many lights it puts on. */
  readonly lights: number;
}

export interface Level {
  readonly name: string;
  /** What to do, in one line. */
  readonly goal: string;
  /** What the start screen says about it. */
  readonly pitch: string;
  readonly power: Power;
  readonly place: 'canyon' | 'sky';
  readonly legs: readonly Leg[];
  readonly moments: readonly Moment[];
  /** What a winner did, after their name. */
  readonly deed: string;
  /** Asks a winner for a name. */
  readonly whose: string;
  /** What is written on the picture a winner keeps. */
  readonly picture: { readonly line: string; readonly feat: string };
  /** What the list of moments is about. */
  readonly story: string;
  /** One light short of the end. */
  readonly nearly: string;
  /** For somebody who has not put on a single light. */
  readonly tip: string;
  /** For the big screen while nobody flies. */
  readonly motto: string;
}

export const LEVELS: readonly [Level, Level, Level] = [
  {
    name: 'The canyon',
    goal: 'Make their missile hit their ship',
    pitch:
      'You have no guns. Get in line behind an enemy ship, wait for the missile chasing you, then swerve so it hits them. Nine ships stand between you and Cloud 9.',
    power: 'none',
    place: 'canyon',
    legs: [{ task: 'ship', lights: 9 }],
    moments: CLOUD9_STORY,
    deed: 'brings down nine ships with no guns',
    whose: 'You made the ninth moment. Whose is it?',
    picture: {
      line: 'Eight moments made Cloud9. This is the ninth.',
      feat: 'Nine ships and no guns',
    },
    story: 'The moments that made Cloud9',
    nearly: 'One ship short of Cloud 9',
    tip: 'Wait for the red ring to close, then swerve.',
    motto: 'Nine ships. No guns.',
  },
  {
    name: 'The swarm',
    goal: 'Shoot down all nine jets',
    pitch:
      'Now you have guns, and nine fast jets have followed you above the clouds. Their missiles come in nets. Find the gap and fly through it, or shoot a hole.',
    power: 'guns',
    place: 'sky',
    legs: [
      { task: 'pack', lights: 2 },
      { task: 'pack', lights: 3 },
      { task: 'pack', lights: 4 },
    ],
    moments: CLOUD9_GAMES,
    deed: 'shoots down the whole swarm',
    whose: 'The sky is clear. Who cleared it?',
    picture: {
      line: 'Cloud9 won in eight more games. This is the ninth.',
      feat: 'Nine jets shot down',
    },
    story: 'Eight more games Cloud9 has won',
    nearly: 'One jet got away',
    tip: 'Hold the button, and keep out of the red circles.',
    motto: 'Nine jets. A net of missiles.',
  },
  {
    name: 'The flagship',
    goal: 'Turn its missiles on its engines',
    pitch:
      'No gun can hurt it. Only its own missiles can break its gates and its six engines. When too many come at once, stop time and step out of the way.',
    power: 'stop',
    place: 'canyon',
    legs: [
      { task: 'gate', lights: 3 },
      { task: 'flagship', lights: 6 },
    ],
    moments: JETBRAINS_STORY,
    deed: 'brings down the flagship with its own missiles',
    whose: 'The flagship is down. Who did that?',
    picture: {
      line: 'Eight moments made JetBrains. This is the ninth.',
      feat: 'Three gates and six engines',
    },
    story: 'The moments that made JetBrains',
    nearly: 'One engine short',
    tip: 'Line up with the lock and wait for the missile. Then swerve.',
    motto: 'Three gates. Six engines. Stop time.',
  },
];

export const isLevel = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) < LEVELS.length;

/** How many lights are on when each leg of a level is done, such as 2, 5 and 9. */
export const legEnds = (level: Level): number[] => {
  let total = 0;
  return level.legs.map(({ lights }) => (total += lights));
};
