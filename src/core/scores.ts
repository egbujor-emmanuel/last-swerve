/** The day's lists, one for each level. Pure functions over plain data: where it is stored is someone else's job. */
import { isLevel } from './levels';
import { NO_NAME, cleanName, isFriendlyName } from './names';
import { LIGHTS } from './run';

export interface Score {
  readonly id: string;
  readonly name: string;
  /** 0, 1 or 2: its place in LEVELS. */
  readonly level: number;
  readonly lights: number;
  /** Flying time when the last target was hit. */
  readonly seconds: number;
  readonly reactionMs: number | null;
  /** When it was flown, in milliseconds since 1970. */
  readonly at: number;
}

export const LIST_LENGTH = 10;
/** Old runs are dropped past this, so a booth can run for weeks. */
export const MOST_KEPT = 2000;

/** More lights first, then the faster run, then whoever got there first. */
export const compareScores = (a: Score, b: Score): number =>
  b.lights - a.lights || a.seconds - b.seconds || a.at - b.at;

/** The local calendar day, such as 2027-01-12. */
export function dayOf(time: number): string {
  const date = new Date(time);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** Everyone flies the same canyon on the same day, so the day's list is fair. */
export function canyonOfTheDay(time: number): number {
  const [year, month, day] = dayOf(time).split('-').map(Number) as [number, number, number];
  return Math.round(Date.UTC(year, month - 1, day) / 86_400_000) % 10_000;
}

export const scoresOfDay = (scores: readonly Score[], time: number, level: number): Score[] => {
  const day = dayOf(time);
  return scores
    .filter((score) => score.level === level && dayOf(score.at) === day)
    .sort(compareScores);
};

/** The place a run would take today, counting from 1. */
export const placeToday = (scores: readonly Score[], score: Score): number =>
  1 +
  scoresOfDay(scores, score.at, score.level).filter(
    (other) => other.id !== score.id && compareScores(other, score) < 0,
  ).length;

export const addScore = (scores: readonly Score[], score: Score): Score[] =>
  [...scores.filter((s) => s.id !== score.id), score].slice(-MOST_KEPT);

export const removeScore = (scores: readonly Score[], id: string): Score[] =>
  scores.filter((score) => score.id !== id);

export const withoutDay = (scores: readonly Score[], time: number): Score[] => {
  const day = dayOf(time);
  return scores.filter((score) => dayOf(score.at) !== day);
};

const isNumber = (value: unknown, low: number, high: number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= low && value <= high;

function readScore(value: unknown): Score | null {
  if (typeof value !== 'object' || value === null) return null;
  const { id, name, level = 0, lights, seconds, reactionMs, at } = value as Record<string, unknown>;
  if (typeof id !== 'string' || !id || id.length > 64 || typeof name !== 'string') return null;
  if (!isLevel(level)) return null;
  if (!isNumber(lights, 0, LIGHTS) || !Number.isInteger(lights)) return null;
  if (!isNumber(seconds, 0, 3600) || !isNumber(at, 0, 8.64e15)) return null;
  const clean = cleanName(name).trim();
  return {
    id,
    name: clean && isFriendlyName(clean) ? clean : NO_NAME,
    level,
    lights,
    seconds,
    reactionMs: isNumber(reactionMs, 0, 60_000) ? reactionMs : null,
    at,
  };
}

/** Reads a stored list. Anything damaged is left out; good entries always survive. */
export function parseScores(text: string | null): Score[] {
  if (!text) return [];
  try {
    const data: unknown = JSON.parse(text);
    if (!Array.isArray(data)) return [];
    return data.map(readScore).filter((score): score is Score => score !== null);
  } catch {
    return [];
  }
}

const cell = (value: string): string => {
  // a leading = + - @ would run as a formula when staff open the file in a spreadsheet
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
};

export const toCsv = (scores: readonly Score[]): string =>
  [
    'day,level,name,lights,seconds,fastest reaction ms,time',
    ...scores.map((s) =>
      [
        dayOf(s.at),
        s.level + 1,
        cell(s.name),
        s.lights,
        s.seconds.toFixed(2),
        s.reactionMs === null ? '' : Math.round(s.reactionMs),
        new Date(s.at).toISOString(),
      ].join(','),
    ),
  ].join('\r\n');
