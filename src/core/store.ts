/**
 * Keeps the scores on this computer and tells the other window at once.
 * No server and no internet: both windows share the browser's storage and one local channel.
 */
import { addScore, parseScores, removeScore, withoutDay, type Score } from './scores';

const KEY = 'last-swerve.scores';
const CHANNEL = 'last-swerve';

/** What the big screen shows while someone is flying. */
export interface LiveRun {
  readonly mode: 'waiting' | 'flying' | 'ended';
  /** The level being flown, or the one chosen on the start screen. */
  readonly level: number;
  readonly lights: number;
  readonly jets: number;
  readonly seconds: number;
}

type Message = { type: 'scores' } | { type: 'live'; run: LiveRun } | { type: 'hello' };

export interface TextStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export class ScoreStore {
  private readonly channel: BroadcastChannel | null;
  private readonly onScores = new Set<(scores: Score[]) => void>();
  private readonly onLive = new Set<(run: LiveRun) => void>();
  private readonly onHello = new Set<() => void>();
  /** Used only when the browser refuses to store anything, so the booth still works until a reload. */
  private memory: Score[] | null = null;

  constructor(private readonly storage: TextStorage) {
    this.channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL);
    this.channel?.addEventListener('message', (event: MessageEvent<Message>) => {
      const message = event.data;
      if (message.type === 'scores') this.announce();
      else if (message.type === 'live') this.onLive.forEach((listener) => listener(message.run));
      else if (message.type === 'hello') this.onHello.forEach((listener) => listener());
    });
  }

  all(): Score[] {
    return this.memory ?? parseScores(this.storage.getItem(KEY));
  }

  /** False while scores are only in memory and would be lost on a reload. */
  get saving(): boolean {
    return this.memory === null;
  }

  add(score: Score): void {
    this.write(addScore(this.all(), score));
  }

  remove(id: string): void {
    this.write(removeScore(this.all(), id));
  }

  clearDay(time: number): void {
    this.write(withoutDay(this.all(), time));
  }

  watchScores(listener: (scores: Score[]) => void): void {
    this.onScores.add(listener);
  }

  watchLive(listener: (run: LiveRun) => void): void {
    this.onLive.add(listener);
    this.channel?.postMessage({ type: 'hello' } satisfies Message);
  }

  /** The big screen just opened and wants to know what is going on. */
  watchHello(listener: () => void): void {
    this.onHello.add(listener);
  }

  sendLive(run: LiveRun): void {
    this.channel?.postMessage({ type: 'live', run } satisfies Message);
  }

  close(): void {
    this.channel?.close();
  }

  private write(scores: Score[]): void {
    try {
      this.storage.setItem(KEY, JSON.stringify(scores));
      this.memory = null;
    } catch {
      this.memory = scores;
    }
    this.announce();
    this.channel?.postMessage({ type: 'scores' } satisfies Message);
  }

  private announce(): void {
    const scores = this.all();
    this.onScores.forEach((listener) => listener(scores));
  }
}
