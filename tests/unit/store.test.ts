import { afterEach, describe, expect, test, vi } from 'vitest';
import type { Score } from '../../src/core/scores';
import { ScoreStore, type LiveRun, type TextStorage } from '../../src/core/store';

const memory = (): TextStorage => {
  const data = new Map<string, string>();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
};
const score: Score = {
  id: 'a',
  name: 'Ada',
  level: 0,
  lights: 9,
  seconds: 60,
  reactionMs: 200,
  at: Date.now(),
};
const open: ScoreStore[] = [];
const store = (storage: TextStorage) => {
  const made = new ScoreStore(storage);
  open.push(made);
  return made;
};
afterEach(() => open.splice(0).forEach((s) => s.close()));

describe('two windows on one computer', () => {
  test('a score saved in the game appears on the big screen', async () => {
    const shared = memory();
    const board = store(shared);
    const heard = vi.fn();
    board.watchScores(heard);
    store(shared).add(score);
    await vi.waitFor(() => expect(heard).toHaveBeenCalledWith([score]));
  });

  test('the big screen follows a run, and asks for news when it opens', async () => {
    const shared = memory();
    const game = store(shared);
    const run: LiveRun = { mode: 'flying', level: 1, lights: 4, jets: 2, seconds: 31 };
    game.watchHello(() => game.sendLive(run));
    const heard = vi.fn();
    store(shared).watchLive(heard);
    await vi.waitFor(() => expect(heard).toHaveBeenCalledWith(run));
  });

  test('staff can remove one name or clear the day', () => {
    const game = store(memory());
    game.add(score);
    game.add({ ...score, id: 'b' });
    game.remove('a');
    expect(game.all().map((s) => s.id)).toEqual(['b']);
    game.clearDay(score.at);
    expect(game.all()).toEqual([]);
  });

  test('keeps going, and says so, when the browser will not store anything', () => {
    const full: TextStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
    };
    const game = store(full);
    game.add(score);
    expect(game.all()).toEqual([score]);
    expect(game.saving).toBe(false);
  });
});
