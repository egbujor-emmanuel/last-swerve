import { describe, expect, test } from 'vitest';
import { cleanName, isFriendlyName, NAME_LENGTH } from '../../src/core/names';
import {
  MOST_KEPT,
  addScore,
  canyonOfTheDay,
  dayOf,
  parseScores,
  placeToday,
  removeScore,
  scoresOfDay,
  toCsv,
  withoutDay,
  type Score,
} from '../../src/core/scores';
import { SkillMeter } from '../../src/core/skill';

const noon = new Date(2027, 0, 12, 12).getTime();
const score = (id: string, lights: number, seconds: number, more: Partial<Score> = {}): Score => ({
  id,
  name: id,
  level: 0,
  lights,
  seconds,
  reactionMs: null,
  at: noon,
  ...more,
});

describe('the list', () => {
  test('puts more lights first, then the faster run, then the earlier one', () => {
    const list = [
      score('late', 9, 60, { at: noon + 5 }),
      score('slow', 9, 70),
      score('few', 3, 10),
      score('first', 9, 60),
    ];
    expect(scoresOfDay(list, noon, 0).map((s) => s.id)).toEqual(['first', 'late', 'slow', 'few']);
  });

  test('starts again each day', () => {
    const yesterday = score('old', 9, 50, { at: noon - 86_400_000 });
    const list = [yesterday, score('new', 1, 20)];
    expect(scoresOfDay(list, noon, 0).map((s) => s.id)).toEqual(['new']);
    expect(withoutDay(list, noon)).toEqual([yesterday]);
  });

  test('tells a player their place', () => {
    const list = [score('a', 9, 60), score('b', 5, 40)];
    expect(placeToday(list, score('me', 7, 40))).toBe(2);
    expect(placeToday(addScore(list, score('me', 7, 40)), score('me', 7, 40))).toBe(2);
  });

  test('is kept for each level on its own', () => {
    const list = [
      score('a', 9, 60),
      score('b', 9, 40, { level: 1 }),
      score('c', 2, 9, { level: 1 }),
    ];
    expect(scoresOfDay(list, noon, 1).map((s) => s.id)).toEqual(['b', 'c']);
    expect(scoresOfDay(list, noon, 2)).toEqual([]);
    expect(placeToday(list, score('me', 5, 40, { level: 1 }))).toBe(2);
    expect(placeToday(list, score('me', 5, 40, { level: 2 }))).toBe(1);
  });

  test('adding twice keeps one, removing removes, and it never grows without end', () => {
    const list = addScore([score('a', 1, 1)], score('a', 2, 2));
    expect(list).toHaveLength(1);
    expect(removeScore(list, 'a')).toEqual([]);
    const full = Array.from({ length: MOST_KEPT }, (_, i) => score(`s${i}`, 1, 1));
    expect(addScore(full, score('last', 1, 1))).toHaveLength(MOST_KEPT);
  });

  test('gives everyone the same canyon all day and a new one tomorrow', () => {
    const morning = new Date(2027, 0, 12, 0, 1).getTime();
    const night = new Date(2027, 0, 12, 23, 59).getTime();
    expect(canyonOfTheDay(morning)).toBe(canyonOfTheDay(night));
    expect(canyonOfTheDay(night + 120_000)).toBe(canyonOfTheDay(night) + 1);
    expect(dayOf(night)).toBe('2027-01-12');
  });
});

describe('reading a stored list', () => {
  test('keeps good entries and drops damaged ones', () => {
    const good = score('ok', 4, 33);
    const stored = JSON.stringify([
      good,
      null,
      7,
      { ...good, id: '' },
      { ...good, lights: 99 },
      { ...good, lights: 1.5 },
      { ...good, seconds: 'fast' },
      { ...good, name: 4 },
      { ...good, at: -1 },
      { ...good, level: 3 },
    ]);
    expect(parseScores(stored)).toEqual([good]);
  });
  test('counts a run from before there were levels as level one', () => {
    const { level: _, ...old } = score('old', 6, 50);
    expect(parseScores(JSON.stringify([old]))[0]!.level).toBe(0);
  });
  test.each([[null], [''], ['{broken'], ['{"a":1}']])('gives an empty list for %s', (text) => {
    expect(parseScores(text)).toEqual([]);
  });
  test('ignores an impossible reaction time', () => {
    expect(
      parseScores(JSON.stringify([score('a', 1, 1, { reactionMs: -5 })]))[0]!.reactionMs,
    ).toBeNull();
  });
});

describe('names', () => {
  test('keep any language and lose anything that is not a name', () => {
    expect(cleanName('  Zoë   <b>99</b>')).toBe('Zoë b99b');
    expect(cleanName('名前')).toBe('名前');
    expect(Array.from(cleanName('a'.repeat(50)))).toHaveLength(NAME_LENGTH);
  });
  test('ordinary names pass, including awkward ones', () => {
    for (const name of [
      'Jack',
      'Paullie',
      'Dickson',
      'Scunthorpe',
      'Hancock',
      'Cassie',
      'n0ne',
      'Blaber',
    ])
      expect([name, isFriendlyName(name)]).toEqual([name, true]);
  });
  test('swear words do not reach the big screen, even spaced out', () => {
    for (const name of ['fuck', 'F U C K', 'f.u.c.k', 'sh1t', 'fuuuck'])
      expect([name, isFriendlyName(name)]).toEqual([name, false]);
  });
  test('a stored name that slipped through is replaced', () => {
    expect(parseScores(JSON.stringify([score('x', 1, 1, { name: 'fuck' })]))[0]!.name).toBe(
      'Pilot',
    );
  });
});

test('a spreadsheet cannot be made to run a name as a formula', () => {
  const csv = toCsv([score('a', 9, 61.234, { name: '-1+1', reactionMs: 212.6 })]);
  expect(csv.split('\r\n')[1]).toMatch(/^2027-01-12,1,"'-1\+1",9,61\.23,213,/);
});

describe('skill', () => {
  test('times the swerve from the moment the missile commits', () => {
    const meter = new SkillMeter();
    meter.lock(1000, 0, 50);
    meter.point(1150, 3, 50);
    meter.point(1240, 20, 50);
    meter.pass(8.4);
    meter.lock(5000, 0, 50);
    meter.point(5400, 0, 80);
    meter.pass(12);
    expect(meter.report()).toEqual({
      reactionMs: 240,
      typicalMs: 400,
      closest: 8.4,
      accuracy: null,
    });
  });
  test('counts the shots that hit', () => {
    const meter = new SkillMeter();
    for (let i = 0; i < 8; i++) meter.shot();
    for (let i = 0; i < 2; i++) meter.onTarget();
    meter.near(6);
    expect(meter.report()).toMatchObject({ accuracy: 0.25, closest: 6 });
  });
  test('does not count a guess, or a swerve that never came', () => {
    const meter = new SkillMeter();
    meter.lock(1000, 0, 50);
    meter.point(1040, 40, 50);
    meter.lock(2000, 0, 50);
    meter.forget();
    meter.point(2300, 40, 50);
    expect(meter.report()).toEqual({
      reactionMs: null,
      typicalMs: null,
      closest: null,
      accuracy: null,
    });
  });
});
