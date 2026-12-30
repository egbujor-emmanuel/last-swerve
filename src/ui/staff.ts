/** Controls for the people running the booth. Press F2, or hold the game's name for two seconds. */
import { LEVELS } from '../core/levels';
import { dayOf, scoresOfDay, toCsv } from '../core/scores';
import type { ScoreStore } from '../core/store';
import type { Sound } from '../game/sound';
import { download } from '../share/picture';
import { find, make } from './dom';
import { describe } from './screens';

const HOLD_MS = 2000;
const CONFIRM_MS = 4000;
/** Left open with nobody using it, the controls give the booth back to the players. */
const IDLE_CLOSE_MS = 45_000;
const IDLE_CHECK_MS = 1000;
const MUTED = 'last-swerve.muted';
const ALL_LEVELS = 'last-swerve.all-levels';

interface ScreenDetails {
  readonly screens: readonly (Screen & { availLeft: number; availTop: number })[];
  readonly currentScreen: Screen;
}

/**
 * A button that does something lasting only on a second press within a few seconds. The first
 * press changes its words, and its spoken name when it has one, to say so.
 */
function pressTwice(
  button: HTMLButtonElement,
  waiting: string,
  act: () => void,
  waitingLabel?: string,
): void {
  const words = button.textContent ?? '';
  const label = button.getAttribute('aria-label');
  let timer = 0;
  const calmDown = () => {
    clearTimeout(timer);
    timer = 0;
    button.textContent = words;
    if (label === null) button.removeAttribute('aria-label');
    else button.setAttribute('aria-label', label);
  };
  button.addEventListener('click', () => {
    if (timer) {
      calmDown();
      act();
      return;
    }
    button.textContent = waiting;
    if (waitingLabel) button.setAttribute('aria-label', waitingLabel);
    timer = window.setTimeout(calmDown, CONFIRM_MS);
  });
}

export class Staff {
  private readonly dialog = find<HTMLDialogElement>('staff');
  private readonly note = find('staff-note');
  /** Told when the controls open and close, so the game can stand still meanwhile. */
  onChange: (open: boolean) => void = () => {};
  /** Told when the levels are opened for everyone, or go back to being won one by one. */
  onLevels: () => void = () => {};

  /** `lastUsed` says when anybody last touched a mouse, key, screen or gamepad. */
  constructor(
    private readonly store: ScoreStore,
    private readonly sound: Sound,
    private readonly lastUsed: () => number,
  ) {
    addEventListener('keydown', (event) => {
      if (event.key !== 'F2') return;
      event.preventDefault();
      if (this.dialog.open) this.dialog.close();
      else this.open();
    });
    this.openOnHold(document.querySelector<HTMLElement>('#title .brand')!);
    find('close-staff').addEventListener('click', () => this.dialog.close());
    find('open-board').addEventListener('click', () => void this.openBoard());
    find('full-screen').addEventListener('click', () => void this.toggleFullScreen());
    find('export').addEventListener('click', () => this.saveScores());
    this.setUpMute();
    this.setUpLevels();
    this.setUpClear();
    store.watchScores(() => this.showList());
    this.dialog.addEventListener('close', () => this.onChange(false));
    setInterval(() => this.closeWhenIdle(), IDLE_CHECK_MS);
  }

  /** Every level is open to everyone, for a demonstration or a short visit. */
  get allLevels(): boolean {
    return localStorage.getItem(ALL_LEVELS) === '1';
  }

  get isOpen(): boolean {
    return this.dialog.open;
  }

  private open(): void {
    if (this.dialog.open) return;
    this.showList();
    this.say(
      this.store.saving
        ? ''
        : 'This browser is not saving scores. They will be lost if the page reloads.',
    );
    this.dialog.showModal();
    this.onChange(true);
  }

  private closeWhenIdle(): void {
    if (this.dialog.open && performance.now() - this.lastUsed() > IDLE_CLOSE_MS)
      this.dialog.close();
  }

  private say(text: string): void {
    this.note.textContent = text;
  }

  private openOnHold(target: HTMLElement): void {
    let timer = 0;
    target.addEventListener('pointerdown', () => {
      timer = window.setTimeout(() => this.open(), HOLD_MS);
    });
    for (const type of ['pointerup', 'pointerleave', 'pointercancel'])
      target.addEventListener(type, () => clearTimeout(timer));
    target.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  private showList(): void {
    const scores = this.store.all();
    const today = LEVELS.flatMap((_, level) => scoresOfDay(scores, Date.now(), level));
    find('staff-list').replaceChildren(
      ...today.map((score) => {
        const row = make('li');
        const remove = make('button', 'Remove', 'plain');
        remove.type = 'button';
        remove.setAttribute('aria-label', `Remove ${score.name}`);
        pressTwice(
          remove,
          'Press again to remove',
          () => this.store.remove(score.id),
          `Press again to remove ${score.name}`,
        );
        row.append(
          make('span', `Level ${score.level + 1}`, 'level'),
          make('span', score.name, 'who'),
          make('b', describe(score), 'number'),
          remove,
        );
        return row;
      }),
    );
    if (!today.length) find('staff-list').append(make('li', 'No runs yet today.'));
  }

  /**
   * Opens the list at once, while the browser still counts the click, and only then asks where
   * the second monitor is: that question can wait on a permission prompt for as long as it likes.
   */
  private async openBoard(): Promise<void> {
    const board = window.open('board.html', 'last-swerve-board', 'width=1280,height=720');
    if (!board) {
      this.say('The browser blocked the new window. Allow pop-ups for this page and try again.');
      return;
    }
    const drag = 'Drag the new window to the second monitor, then press F11 there.';
    if (!('getScreenDetails' in window)) return this.say(drag);
    try {
      const details = await (
        window as unknown as { getScreenDetails(): Promise<ScreenDetails> }
      ).getScreenDetails();
      const other = details.screens.find((screen) => screen !== details.currentScreen);
      if (!other || board.closed) return this.say(drag);
      board.moveTo(other.availLeft, other.availTop);
      board.resizeTo(other.availWidth, other.availHeight);
      this.say('The big screen is on the second monitor. Press F11 there to fill it.');
    } catch {
      this.say(drag);
    }
  }

  private async toggleFullScreen(): Promise<void> {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      this.say('This browser will not go full screen from here. Press F11 instead.');
    }
  }

  private setUpMute(): void {
    const button = find('mute');
    const apply = (muted: boolean) => {
      this.sound.setMuted(muted);
      button.textContent = muted ? 'Sound is off' : 'Sound is on';
      button.setAttribute('aria-pressed', String(muted));
    };
    apply(localStorage.getItem(MUTED) === '1');
    button.addEventListener('click', () => {
      const muted = button.getAttribute('aria-pressed') !== 'true';
      localStorage.setItem(MUTED, muted ? '1' : '0');
      apply(muted);
    });
  }

  private setUpLevels(): void {
    const button = find('all-levels');
    const show = () => {
      button.textContent = this.allLevels ? 'All levels are open' : 'Levels open one by one';
      button.setAttribute('aria-pressed', String(this.allLevels));
    };
    show();
    button.addEventListener('click', () => {
      localStorage.setItem(ALL_LEVELS, this.allLevels ? '0' : '1');
      show();
      this.onLevels();
    });
  }

  /** Clearing a day cannot be undone, so it takes a second press. */
  private setUpClear(): void {
    pressTwice(find<HTMLButtonElement>('clear-day'), 'Press again to clear it', () => {
      this.store.clearDay(Date.now());
      this.say('Today’s list is empty.');
    });
  }

  private saveScores(): void {
    // the mark at the start makes spreadsheet programs read accented names correctly
    const text = `\ufeff${toCsv(this.store.all())}`;
    download(new Blob([text], { type: 'text/csv' }), `last-swerve-${dayOf(Date.now())}.csv`);
  }
}
