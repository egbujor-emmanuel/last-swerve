// Works out every number in the README again from the raw files, and fails if one does not match.
// Usage: npm run claims
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const text = (file) => readFileSync(file, 'utf8');
const json = (file) => JSON.parse(text(file));
const readme = text('README.md').replace(/\s+/g, ' ');
const { claims } = json('evidence/claims.json');
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

const { hand, results } = json('evidence/fairness.json');
const levels = [0, 1, 2].map((level) => {
  const days = results.filter((result) => result.level === level);
  const runs = days.flatMap((day) => day.runs.slice(0, 3));
  const wins = runs.filter((run) => run.lights === 9);
  return {
    days: days.length,
    won: days.filter((day) => day.runs.some((run) => run.lights === 9)).length,
    seconds: Math.round(mean(wins.map((run) => run.seconds))),
    rate: Math.round((wins.length / runs.length) * 100),
    flights: runs.length,
    longest: Math.max(...runs.map((run) => run.seconds)),
  };
});
const [one, two, three] = levels;
const flights = levels.reduce((sum, level) => sum + level.flights, 0);
const { log, problems } = json('evidence/soak.json');
const heap = log.slice(3).map((player) => player.heapMB);

/** Counted by the test tools themselves, not by searching the files. */
const run = (...args) => execFileSync('npx', args, { encoding: 'utf8', shell: true });
run('vitest', 'run', '--reporter=json');
const unit = json('.vitest/json/output.json').numPassedTests;
const browser = Number(run('playwright', 'test', '--list').match(/Total: (\d+) tests/)?.[1]);

const size = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .reduce((sum, entry) => sum + statSync(join(entry.parentPath, entry.name)).size, 0);

const found = {
  'days-won':
    levels.every(({ days, won }) => won === days) &&
    `All three levels, on ${one.won} of ${one.days} days in 2027`,
  'win-mean': `${one.seconds}, ${two.seconds} and ${three.seconds} seconds on average`,
  longest: `The longest of ${flights.toLocaleString('en')} flights took ${Math.round(Math.max(...levels.map((level) => level.longest)))} seconds`,
  'win-rate': `wins ${one.rate}%, ${two.rate}% and ${three.rate}% of its flights`,
  hand: hand.wanderMetres > 0 && `a ${hand.reactionSeconds} s reaction and an unsteady hand`,
  players: `${log.length} players in a row`,
  frames: `${Math.round(1000 / Math.max(...log.map((player) => player.frameMs)))} frames a second`,
  memory: problems.length === 0 && heap.at(-1) - heap[0] < 1 && 'steady memory',
  'unit-tests': `${unit} tests on the rules, scores and names`,
  'browser-tests': `${browser} tests that play the built game`,
  moments:
    (text('src/core/moments.ts').match(/when: '/g) ?? []).length === 24 && 'Eight true moments',
  size: size > 0.8e6 && size < 1.3e6 && 'about a megabyte',
};

const wrong = claims.filter(({ id, says }) => {
  const now = found[id];
  const expected = says
    .replace('{players}', log.length)
    .replace('{unit}', unit)
    .replace('{browser}', browser);
  const ok = now === expected && readme.includes(expected);
  console.log(
    ok ? 'ok   ' : 'WRONG',
    expected,
    ok ? '' : `(found: ${now}, in the README: ${readme.includes(expected)})`,
  );
  return !ok;
});
process.exitCode = wrong.length ? 1 : 0;
