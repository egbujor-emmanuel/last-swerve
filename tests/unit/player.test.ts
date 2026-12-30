import { describe, expect, test } from 'vitest';
import { NEW_PLAYER, afterFlight, isNewPlayer, readPlayer } from '../../src/core/player';

describe('the levels a player may fly', () => {
  test('are only the first one to begin with', () => {
    expect(NEW_PLAYER.reach).toBe(0);
    expect(isNewPlayer(NEW_PLAYER)).toBe(true);
  });
  test('grow by one with a win, and not with a loss', () => {
    expect(afterFlight(NEW_PLAYER, 0, false)).toEqual(NEW_PLAYER);
    const second = afterFlight(NEW_PLAYER, 0, true);
    expect(second.reach).toBe(1);
    expect(afterFlight(second, 1, false).reach).toBe(1);
    expect(afterFlight(second, 1, true).reach).toBe(2);
  });
  test('never shrink when an earlier level is won again, and stop at the last', () => {
    const all = { name: 'Ada', reach: 2 };
    expect(afterFlight(all, 0, true)).toEqual(all);
    expect(afterFlight(all, 2, true)).toEqual(all);
  });
});

describe('a player read back after a reload', () => {
  test('is the same player', () => {
    const ada = { name: 'Ada', reach: 1 };
    expect(readPlayer(JSON.stringify(ada))).toEqual(ada);
  });
  test.each([
    [null],
    [''],
    ['{broken'],
    ['null'],
    ['[]'],
    ['{"name":7,"reach":9}'],
    ['{"name":"fuck","reach":-1}'],
  ])('is somebody new for %s', (text) => {
    expect(readPlayer(text)).toEqual(NEW_PLAYER);
  });
});
