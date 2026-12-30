/** The words over the picture: title, name, and result. Each is an ordinary page element. */
import gsap from 'gsap';
import qrcode from 'qrcode-generator';
import { keepsakeLink, keepsakeOf } from '../core/keepsake';
import { MOMENTS } from '../core/moments';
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
const NAME_HELP = `Up to ${NAME_LENGTH} letters. It goes on the big screen for today.`;

export const calm = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;

export class Screens {
  private readonly input = find<HTMLInputElement>('name');
  private readonly help = find('name-help');
  private readonly letters = find('letters');
  private onNamed: (name: string) => void = () => {};

  constructor(private readonly key: () => void) {
    this.input.maxLength = NAME_LENGTH * 2;
    this.input.addEventListener('input', () => {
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
  }

  /** The name as it is typed, so it can appear beside the jet straight away. */
  onTyped: (name: string) => void = () => {};

  show(name: ScreenName | null): void {
    for (const id of SCREENS) find(id).hidden = id !== name;
    if (!name || calm()) return;
    // opacity only: a hidden element cannot take the focus, and the name box needs it at once
    gsap.fromTo(find(name), { opacity: 0 }, { opacity: 1, duration: 0.35, clearProps: 'opacity' });
  }

  // ---- title

  showLeaders(scores: readonly Score[], now: number): void {
    const best = scoresOfDay(scores, now).slice(0, TITLE_LIST);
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

  askName(result: RunResult, place: number, device: Device, done: (name: string) => void): void {
    const pad = device === 'pad';
    const touch = pad || device === 'touch';
    find('naming-title').textContent = result.won
      ? 'You made the ninth moment. Whose is it?'
      : `${result.lights} of ${LIGHTS} is ${ordinal(place)} today. Put your name on it.`;
    this.input.value = '';
    this.input.inputMode = touch ? 'none' : 'text';
    this.letters.hidden = !touch;
    this.tell(NAME_HELP, false);
    this.onNamed = done;
    this.show('naming');
    const first = pad ? this.letters.querySelector('button') : null;
    (first ?? this.input).focus({ preventScroll: true });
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
        this.input.value = cleanName(change(this.input.value));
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
  ): void {
    const { won, skill } = result;
    document.body.classList.toggle('reached', won);
    find('headline').textContent = headline(result, placeToday(scores, score));
    find('next').textContent = nextTarget(score, scores);
    this.countUp(result);
    this.showSkill(skill.reactionMs, skill.closest);
    this.showMoments(result, score);
    find('keep').hidden = !won;
    if (won) this.showCode(score, publicUrl);
    this.show('result');
    find('again').focus({ preventScroll: true });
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

  private showSkill(reactionMs: number | null, closest: number | null): void {
    const lines: [string, string][] = [];
    if (reactionMs !== null) lines.push(['Fastest swerve', `${(reactionMs / 1000).toFixed(2)} s`]);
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
    const mine = won
      ? `${score.name} brings down the flagship with no guns`
      : 'This one is still yours';
    find('moments').replaceChildren(
      ...MOMENTS.map(({ when, text }, i) => row(when, text, i < lights ? 'won' : '')),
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

export const describe = (score: Score): string =>
  score.lights === LIGHTS ? `${score.seconds.toFixed(2)} s` : `${score.lights} of ${LIGHTS}`;

function headline({ won, lights }: RunResult, place: number): string {
  if (won) return `${ordinal(place)} today, at Cloud 9`;
  if (lights === LIGHTS - 1) return 'One engine short of Cloud 9';
  if (lights === 0) return 'They got you first';
  return place <= LIST_LENGTH ? `${ordinal(place)} today` : 'Not far now';
}

/** One clear reason to press the button again. */
function nextTarget(score: Score, scores: readonly Score[]): string {
  const ahead = scoresOfDay(scores, score.at)
    .filter((other) => other.id !== score.id && compareScores(other, score) < 0)
    .at(-1);
  if (!ahead)
    return score.lights
      ? 'Nobody has done better today.'
      : 'Wait for the red ring to close, then swerve.';
  return `${ahead.name} is next, with ${describe(ahead)}.`;
}
