/** The words over the picture: title, name, and result. Each is an ordinary page element. */
import gsap from 'gsap';
import qrcode from 'qrcode-generator';
import { keepsakeLink, keepsakeOf } from '../core/keepsake';
import { LEVELS } from '../core/levels';
import { NAME_LENGTH, cleanName, isFriendlyName } from '../core/names';
import { LIGHTS } from '../core/run';
import { LIST_LENGTH, compareScores, placeToday, scoresOfDay, type Score } from '../core/scores';
import type { RunResult } from '../game/game';
import type { Device } from '../game/input';
import { find, make, ordinal } from './dom';

export type ScreenName = 'title' | 'naming' | 'result';
const SCREENS: readonly ScreenName[] = ['title', 'naming', 'result'];
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const TITLE_LIST = 5;
const NAME_HELP = `Up to ${NAME_LENGTH} letters. It goes on today’s list with your time.`;

export const calm = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;

export class Screens {
  private readonly input = find<HTMLInputElement>('name');
  private readonly help = find('name-help');
  private readonly letters = find('letters');
  private onNamed: (name: string) => void = () => {};
  /** The box still holds the name from last time, so the first letter starts a new one. */
  private untouched = false;

  constructor(private readonly key: () => void) {
    this.input.maxLength = NAME_LENGTH * 2;
    this.input.addEventListener('input', () => {
      this.untouched = false;
      const clean = cleanName(this.input.value);
      if (clean !== this.input.value) this.input.value = clean;
      this.tell(NAME_HELP, false);
      this.onTyped(clean);
    });
    find('name-form').addEventListener('submit', (event) => {
      event.preventDefault();
      this.submit();
    });
    this.buildLetters();
    this.buildLevels();
  }

  /** The name as it is typed, so it can appear beside the jet straight away. */
  onTyped: (name: string) => void = () => {};
  /** Another level was chosen on the start screen. */
  onLevel: (level: number) => void = () => {};

  show(name: ScreenName | null): void {
    for (const id of SCREENS) find(id).hidden = id !== name;
    if (!name || calm()) return;
    // opacity only: a hidden element cannot take the focus, and the name box needs it at once
    gsap.fromTo(find(name), { opacity: 0 }, { opacity: 1, duration: 0.35, clearProps: 'opacity' });
  }

  // ---- title

  private buildLevels(): void {
    find('levels').append(
      ...LEVELS.map(({ name }, i) => {
        const label = make('label');
        const choice = make('input');
        Object.assign(choice, { type: 'radio', name: 'level', value: String(i) });
        choice.addEventListener('change', () => {
          this.key();
          this.onLevel(i);
        });
        label.append(choice, make('b', `Level ${i + 1}`), make('span', name));
        return label;
      }),
    );
  }

  /** Levels past `reach` stay shut, and say what opens them. */
  showLevel(level: number, reach: number): void {
    find('levels')
      .querySelectorAll('label')
      .forEach((label, i) => {
        const choice = label.querySelector('input')!;
        const shut = i > reach;
        choice.checked = i === level;
        choice.disabled = shut;
        label.classList.toggle('shut', shut);
        label.querySelector('span')!.textContent = shut ? `Win level ${i} first` : LEVELS[i]!.name;
      });
    find('pitch').textContent = LEVELS[level]!.pitch;
    find('leaders-title').textContent = `Today’s best, level ${level + 1}`;
  }

  showLeaders(scores: readonly Score[], now: number, level: number): void {
    const best = scoresOfDay(scores, now, level).slice(0, TITLE_LIST);
    find('leaders-empty').hidden = best.length > 0;
    find('leaders').replaceChildren(
      ...best.map((score, i) => {
        const row = make('li');
        row.append(
          make('span', String(i + 1), 'place number'),
          make('span', score.name, 'who'),
          make('b', describe(score), 'number'),
        );
        return row;
      }),
    );
  }

  // ---- name

  /** Asked after every flight, won or lost. `known` is the name this player gave last time. */
  askName(
    score: Score,
    place: number,
    device: Device,
    known: string,
    done: (name: string) => void,
  ): void {
    const pad = device === 'pad';
    const touch = pad || device === 'touch';
    find('naming-title').textContent = question(score, place);
    this.input.value = known;
    this.untouched = known !== '';
    this.onTyped(known);
    this.input.inputMode = touch ? 'none' : 'text';
    this.letters.hidden = !touch;
    this.tell(NAME_HELP, false);
    this.onNamed = done;
    this.show('naming');
    const first = pad
      ? known
        ? find('put-up')
        : this.letters.querySelector('button')
      : this.input;
    first?.focus({ preventScroll: true });
    // the name from last time is one press away, and typing replaces it
    if (first === this.input) this.input.select();
  }

  get typed(): string {
    const name = cleanName(this.input.value).trim();
    return name && isFriendlyName(name) ? name : '';
  }

  private submit(): void {
    const name = cleanName(this.input.value).trim();
    if (!name) return this.tell('Type a name first.', true);
    if (!isFriendlyName(name))
      return this.tell('That one cannot go on the big screen. Try another.', true);
    this.input.blur();
    this.onNamed(name);
  }

  private tell(text: string, wrong: boolean): void {
    if (this.help.textContent !== text) this.help.textContent = text;
    this.help.classList.toggle('wrong', wrong);
  }

  private buildLetters(): void {
    const press = (label: string, change: (name: string) => string, wide = false) => {
      const button = make('button', label, wide ? 'wide' : '');
      button.type = 'button';
      button.addEventListener('click', () => {
        this.input.value = cleanName(change(this.untouched ? '' : this.input.value));
        this.input.dispatchEvent(new Event('input'));
        this.key();
      });
      return button;
    };
    this.letters.append(
      ...[...LETTERS].map((letter) => press(letter, (name) => name + letter)),
      press('Space', (name) => `${name} `, true),
      press('Delete', (name) => Array.from(name).slice(0, -1).join(''), true),
    );
  }

  // ---- result

  showResult(
    result: RunResult,
    score: Score,
    scores: readonly Score[],
    publicUrl: string | null,
    reach: number,
  ): void {
    const { won } = result;
    document.body.classList.toggle('reached', won);
    find('headline').textContent = headline(result, score.level, placeToday(scores, score));
    find('next').textContent = nextTarget(score, scores, reach);
    this.countUp(result);
    this.showSkill(result);
    this.showMoments(result, score);
    find('keep').hidden = !won;
    if (won) this.showCode(score, publicUrl);
    const next = LEVELS[score.level + 1];
    const onward = find('onward');
    onward.hidden = !won || !next;
    if (next) onward.textContent = `Level ${score.level + 2}: ${next.name}`;
    find('again').className = onward.hidden ? 'go' : 'plain';
    this.show('result');
    find(onward.hidden ? 'again' : 'onward').focus({ preventScroll: true });
  }

  private countUp({ won, lights, seconds }: RunResult): void {
    const line = find('score');
    const write = (value: number) => {
      line.textContent = won ? `${value.toFixed(2)} s` : `${Math.round(value)} of ${LIGHTS}`;
    };
    const end = won ? seconds : lights;
    if (calm()) return write(end);
    const counter = { value: 0 };
    write(0);
    gsap.to(counter, {
      value: end,
      duration: 0.8,
      ease: 'power3.out',
      onUpdate: () => write(counter.value),
      onComplete: () => write(end),
    });
  }

  private showSkill({ won, lights, seconds, skill }: RunResult): void {
    const { reactionMs, closest, accuracy } = skill;
    const lines: [string, string][] = [];
    if (!won && lights) lines.push(['Your time', `${seconds.toFixed(2)} s`]);
    if (reactionMs !== null) lines.push(['Fastest swerve', `${(reactionMs / 1000).toFixed(2)} s`]);
    if (accuracy !== null) lines.push(['Shots on target', `${Math.round(accuracy * 100)}%`]);
    if (closest !== null) lines.push(['Closest missile', `${closest.toFixed(1)} m`]);
    find('skill').replaceChildren(
      ...lines.flatMap(([label, value]) => [make('dt', label), make('dd', value, 'number')]),
    );
  }

  private showMoments({ won, lights }: RunResult, score: Score): void {
    const row = (when: string, text: string, className: string) => {
      const item = make('li', '', className);
      item.append(make('b', when), make('span', text));
      return item;
    };
    const { moments, deed } = LEVELS[score.level]!;
    const mine = won ? `${score.name} ${deed}` : 'This one is still yours';
    find('moments').replaceChildren(
      ...moments.map(({ when, text }, i) => row(when, text, i < lights ? 'won' : '')),
      row('Today', mine, won ? 'yours won' : 'yours'),
    );
  }

  /** A code to a page on this computer would be useless on a phone, so it is only shown when public. */
  private showCode(score: Score, publicUrl: string | null): void {
    find('keep-code').hidden = !publicUrl;
    if (!publicUrl) return;
    const code = qrcode(0, 'M');
    code.addData(keepsakeLink(publicUrl, keepsakeOf(score)));
    code.make();
    find('code').innerHTML = code.createSvgTag({ cellSize: 4, margin: 12, scalable: true });
  }
}

/** A win is its time. A loss is how far it got, and the time it took to get there. */
export function describe({ lights, seconds }: Score): string {
  const time = `${seconds.toFixed(2)} s`;
  if (lights === LIGHTS) return time;
  return lights ? `${lights} of ${LIGHTS} in ${time}` : `0 of ${LIGHTS}`;
}

function question(score: Score, place: number): string {
  if (score.lights === LIGHTS) return LEVELS[score.level]!.whose;
  if (score.lights === 0) return 'They got you first. Who was flying?';
  return `${describe(score)} is ${ordinal(place)} today. Put your name on it.`;
}

function headline({ won, lights }: RunResult, level: number, place: number): string {
  if (won) return `${ordinal(place)} today, at Cloud 9`;
  if (lights === LIGHTS - 1) return LEVELS[level]!.nearly;
  if (lights === 0) return 'They got you first';
  return place <= LIST_LENGTH ? `${ordinal(place)} today` : 'Not far now';
}

/** One clear reason to press the button again. */
function nextTarget(score: Score, scores: readonly Score[], reach: number): string {
  const ahead = scoresOfDay(scores, score.at, score.level)
    .filter((other) => other.id !== score.id && compareScores(other, score) < 0)
    .at(-1);
  if (!score.lights) return LEVELS[score.level]!.tip;
  const target = ahead
    ? `${ahead.name} is next, with ${describe(ahead)}.`
    : 'Nobody has done better today.';
  const locked = score.level === reach && reach < LEVELS.length - 1;
  return locked ? `${target} Win this level to open level ${reach + 2}.` : target;
}
