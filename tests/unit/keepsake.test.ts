import { describe, expect, test } from 'vitest';
import { keepsakeLink, keepsakeOf, longDay, readKeepsake } from '../../src/core/keepsake';

const score = {
  id: 'a',
  name: 'Zoë Bo',
  level: 1,
  lights: 9,
  seconds: 61.234,
  reactionMs: 213,
  at: new Date(2027, 0, 12, 15).getTime(),
};

describe('the link in a winner’s code', () => {
  test('brings the name, time and day to the phone', () => {
    const link = new URL(keepsakeLink('https://example.com/game/', keepsakeOf(score)));
    expect(link.pathname).toBe('/game/moment.html');
    expect(link.search).toBe('');
    expect(readKeepsake(link.hash)).toEqual({
      name: 'Zoë Bo',
      level: 1,
      seconds: 61.23,
      day: '2027-01-12',
    });
  });

  test.each([
    '',
    '#',
    '#t=0&d=2027-01-12',
    '#t=x&d=2027-01-12',
    '#t=1e9&d=2027-01-12',
    '#t=60',
    '#t=60&d=2027-13-45',
    '#t=60&d=2027-01-12&l=4',
  ])('a damaged link %j is refused', (hash) => expect(readKeepsake(hash)).toBeNull());

  test('a link written by hand cannot put a rude word or code in the picture', () => {
    expect(readKeepsake('#n=f+u+c+k&t=60&d=2027-01-12')?.name).toBe('Pilot');
    expect(readKeepsake('#n=%3Cimg%20src%3Dx%3E&t=60&d=2027-01-12')?.name).not.toMatch(/[<>]/);
  });

  test('the date is written out in full', () =>
    expect(longDay('2027-01-12')).toBe('12 January 2027'));
});
