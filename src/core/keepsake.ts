/**
 * The link behind a winner's code. Everything the picture needs is in the link itself, so the
 * booth can be offline and nothing about the player is ever sent to a server.
 */
import { cleanName, isFriendlyName, NO_NAME } from './names';
import { dayOf, type Score } from './scores';

export interface Keepsake {
  readonly name: string;
  readonly seconds: number;
  readonly day: string;
}

export const keepsakeOf = (score: Score): Keepsake => ({
  name: score.name,
  seconds: score.seconds,
  day: dayOf(score.at),
});

export function keepsakeLink(base: string, keepsake: Keepsake): string {
  const values = new URLSearchParams({
    n: keepsake.name,
    t: keepsake.seconds.toFixed(2),
    d: keepsake.day,
  });
  return `${new URL('moment.html', base).href}#${values}`;
}

/** Anyone can write a link by hand, so nothing in it is trusted. */
export function readKeepsake(hash: string): Keepsake | null {
  const values = new URLSearchParams(hash.replace(/^#/, ''));
  const seconds = Number(values.get('t'));
  const day = values.get('d') ?? '';
  if (!(seconds > 0 && seconds < 3600) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  if (Number.isNaN(Date.parse(day))) return null;
  const name = cleanName(values.get('n') ?? '').trim();
  return { name: name && isFriendlyName(name) ? name : NO_NAME, seconds, day };
}

/** Such as "30 December 2026". */
export const longDay = (day: string): string =>
  new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' }).format(
    new Date(`${day}T12:00:00Z`),
  );
