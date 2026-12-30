/** Controls for the people running the booth. Press F2, or hold the game's name for two seconds. */
import { dayOf, scoresOfDay, toCsv } from '../core/scores';
import type { ScoreStore } from '../core/store';
import type { Sound } from '../game/sound';
import { download } from '../share/picture';
import { find, make } from './dom';
import { describe } from './screens';

const HOLD_MS = 2000;
const CONFIRM_MS = 4000;
const MUTED = 'last-swerve.muted';

interface ScreenDetails {
  readonly screens: readonly (Screen & { left: number; top: number })[];
  readonly currentScreen: Screen;
}

export class Staff {
  private readonly dialog = find<HTMLDialogElement>('staff');
  private readonly note = find('staff-note');

  constructor(
    private readonly store: ScoreStore,
    private readonly sound: Sound,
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
    this.setUpClear();
    store.watchScores(() => this.showList());
  }

  get isOpen(): boolean {
    return this.dialog.open;
  }

  private open(): void {
    this.showList();
    this.say(
      this.store.saving
        ? ''
        : 'This browser is not saving scores. They will be lost if the page reloads.',
    );
    this.dialog.showModal();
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
    const today = scoresOfDay(this.store.all(), Date.now());
    find('staff-list').replaceChildren(
      ...today.map((score) => {
        const row = make('li');
        const remove = make('button', 'Remove', 'plain');
        remove.type = 'button';
        remove.setAttribute('aria-label', `Remove ${score.name}`);
        remove.addEventListener('click', () => this.store.remove(score.id));
        row.append(make('span', score.name, 'who'), make('b', describe(score), 'number'), remove);
        return row;
      }),
    );
    if (!today.length) find('staff-list').append(make('li', 'No runs yet today.'));
  }

  /** Puts the list on the second monitor when the browser can tell us where that is. */
  private async openBoard(): Promise<void> {
    let place = 'width=1280,height=720';
    try {
      if ('getScreenDetails' in window) {
        const details = await (
          window as unknown as { getScreenDetails(): Promise<ScreenDetails> }
        ).getScreenDetails();
        const other = details.screens.find((screen) => screen !== details.currentScreen);
        if (other)
          place = `left=${other.left},top=${other.top},width=${other.availWidth},height=${other.availHeight}`;
      }
    } catch {
      this.say('Drag the new window to the second monitor, then press F11 there.');
    }
    if (!window.open('board.html', 'last-swerve-board', place))
      this.say('The browser blocked the new window. Allow pop-ups for this page and try again.');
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

  /** Clearing a day cannot be undone, so it takes a second press. */
  private setUpClear(): void {
    const button = find('clear-day');
    const words = button.textContent!;
    let timer = 0;
    const calmDown = () => {
      clearTimeout(timer);
      timer = 0;
      button.textContent = words;
    };
    button.addEventListener('click', () => {
      if (timer) {
        calmDown();
        this.store.clearDay(Date.now());
        this.say('Today’s list is empty.');
        return;
      }
      button.textContent = 'Press again to clear it';
      timer = window.setTimeout(calmDown, CONFIRM_MS);
    });
  }

  private saveScores(): void {
    // the mark at the start makes spreadsheet programs read accented names correctly
    const text = `\ufeff${toCsv(this.store.all())}`;
    download(new Blob([text], { type: 'text/csv' }), `last-swerve-${dayOf(Date.now())}.csv`);
  }
}
