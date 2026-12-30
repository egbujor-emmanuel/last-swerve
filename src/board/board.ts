/**
 * The second monitor. It listens to the game window directly, on the same computer, so it
 * needs no internet. Rows overtake each other when a new run goes in: that idea is from
 * "Leaderboard" by Yash Bavadiya (21st.dev, MIT), rebuilt here with GSAP.
 */
import gsap from 'gsap';
import '../ui/theme.css';
import './board.css';
import { LEVELS } from '../core/levels';
import { LIGHTS } from '../core/run';
import { LIST_LENGTH, scoresOfDay, type Score } from '../core/scores';
import { ScoreStore, type LiveRun } from '../core/store';
import { find, make } from '../ui/dom';
import { calm, describe } from '../ui/screens';

const NEW_FOR_MS = 9000;
/** While nobody flies, the lists of the three levels take turns. */
const TURN_MS = 12_000;
const store = new ScoreStore(localStorage);
const rows = new Map<string, HTMLLIElement>();
let level = 0;
let live: LiveRun = { mode: 'waiting', level: 0, lights: 0, jets: 0, seconds: 0 };
const JET =
  'M32 2l4 16 1 10 23 18v6l-22-4v8l9 8v4l-13-4-2 4-2-4-13 4v-4l9-8v-8L4 52v-6l23-18 1-10z';
const wedge = Array.from({ length: LIGHTS }, (_, i) => createJet(i));
find('lights').append(...wedge);

/** One jet for each ship, in the formation a winner sees. The ninth is the one at the front. */
function createJet(index: number): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const jet = document.createElementNS(ns, 'svg');
  jet.setAttribute('viewBox', '0 0 64 72');
  const shape = document.createElementNS(ns, 'path');
  shape.setAttribute('d', JET);
  jet.append(shape);
  const back = index === LIGHTS - 1 ? 0 : Math.floor(index / 2) + 1;
  const side = index % 2 === 0 ? -1 : 1;
  jet.style.left = `${50 + side * back * 10.8}%`;
  jet.style.top = `${back * 17.5}%`;
  return jet;
}

function createRow(score: Score): HTMLLIElement {
  const row = make('li');
  row.append(
    make('span', '', 'place number'),
    make('span', score.name, 'who'),
    make('b', describe(score), 'number'),
  );
  return row;
}

function showScores(scores: readonly Score[], first = false): void {
  const today = scoresOfDay(scores, Date.now(), level);
  find('best-level').textContent = `Level ${level + 1}: ${LEVELS[level]!.name}`;
  const best = today.slice(0, LIST_LENGTH);
  find('empty').hidden = best.length > 0;
  const kept = new Set(best.map((score) => score.id));
  for (const [id, row] of rows)
    if (!kept.has(id)) {
      row.remove();
      rows.delete(id);
    }
  const still = first || calm();
  best.forEach((score, i) => {
    const existing = rows.get(score.id);
    const row = existing ?? createRow(score);
    if (!existing) {
      rows.set(score.id, row);
      if (!first) announceNew(row);
    }
    row.dataset.place = String(i + 1);
    row.querySelector('.place')!.textContent = String(i + 1);
    // the page order follows the ranking, for screen readers; the eye follows the movement
    find('rows').append(row);
    if (still || !existing) gsap.set(row, { yPercent: i * 100 });
    else gsap.to(row, { yPercent: i * 100, duration: 0.6, ease: 'power3.inOut' });
    if (!existing && !still) gsap.from(row, { xPercent: -104, duration: 0.7, ease: 'power3.out' });
  });
  showFastest(today);
}

function announceNew(row: HTMLLIElement): void {
  row.classList.add('new');
  setTimeout(() => row.classList.remove('new'), NEW_FOR_MS);
}

function showFastest(today: readonly Score[]): void {
  const timed = today.filter((score) => score.reactionMs !== null);
  const best = timed.sort((a, b) => a.reactionMs! - b.reactionMs!)[0];
  find('fastest').hidden = !best;
  if (!best) return;
  find('fastest-time').textContent = `${(best.reactionMs! / 1000).toFixed(2)} s`;
  find('fastest-name').textContent = best.name;
}

function showLevel(next: number): void {
  if (next === level) return;
  level = next;
  rows.forEach((row) => row.remove());
  rows.clear();
  showScores(store.all(), true);
  if (!calm()) gsap.from('.best', { opacity: 0, duration: 0.5 });
}

function showLive(run: LiveRun): void {
  live = run;
  const { mode, lights, jets } = run;
  showLevel(run.level);

  const flying = mode === 'flying';
  find('now-title').textContent = flying ? 'Flying now' : 'The next jet is yours';
  wedge.forEach((light, i) => {
    const on = mode !== 'waiting' && i < lights;
    if (on && !light.classList.contains('on') && !calm())
      gsap.fromTo(light, { yPercent: 160 }, { yPercent: 0, duration: 0.9, ease: 'power3.out' });
    light.classList.toggle('on', on);
  });
  find('lights').setAttribute(
    'aria-label',
    `${mode === 'waiting' ? 0 : lights} of ${LIGHTS} lights`,
  );
  find('now-line').textContent = flying
    ? `${LEVELS[level]!.name}, ${jets} ${jets === 1 ? 'jet' : 'jets'} left`
    : mode === 'ended' && lights === LIGHTS
      ? 'All nine. That is a new moment for Cloud 9.'
      : LEVELS[level]!.motto;
}

function takeTurns(): void {
  if (live.mode !== 'waiting') return;
  showLevel((level + 1) % LEVELS.length);
  find('now-line').textContent = LEVELS[level]!.motto;
}

showScores(store.all(), true);
store.watchScores((scores) => showScores(scores));
store.watchLive(showLive);
// a new day starts a new list, even if nobody is playing at midnight
setInterval(() => showScores(store.all(), true), 60_000);
setInterval(takeTurns, TURN_MS);
