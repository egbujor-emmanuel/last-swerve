// Is every level winnable by a person, on every day of the year? A stand-in player with a human
// reaction time and an unsteady hand flies them all. Usage: npm run fairness [days] [first day] [level]
import { availableParallelism } from 'node:os';
import { mkdirSync, writeFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';

const HAND = { delay: 0.25, shake: 6 };
/** Every day is flown this often, for the win rate; a day not won yet gets more tries. */
const TRIES = 3;
const MOST_TRIES = 60;
const NAMES = ['The canyon', 'The swarm', 'The flagship'];

const mean = (list) => list.reduce((a, b) => a + b, 0) / (list.length || 1);
const countBy = (list) =>
  list.reduce((all, name) => ({ ...all, [name]: (all[name] ?? 0) + 1 }), {});

function summaryOf(level, results) {
  const runs = results.flatMap((r) => r.runs.slice(0, TRIES));
  const wins = runs.filter((r) => r.lights === 9);
  return {
    level: NAMES[level],
    runs: runs.length,
    daysWon: results.filter((r) => r.runs.some((run) => run.lights === 9)).length,
    neverWon: results.filter((r) => !r.runs.some((run) => run.lights === 9)).map((r) => r.day),
    winRate: +(wins.length / runs.length).toFixed(3),
    meanLights: +mean(runs.map((r) => r.lights)).toFixed(2),
    longestRunSeconds: +Math.max(...runs.map((r) => r.seconds)).toFixed(1),
    meanWinSeconds: +mean(wins.map((r) => r.seconds)).toFixed(1),
    jetsLost: countBy(runs.flatMap((r) => r.lost)),
    timeStopsUsed: +mean(runs.map((r) => r.stops)).toFixed(1),
  };
}

if (isMainThread) {
  const [, , days = '365', from = '2027-01-01', only] = process.argv;
  const flown = only ? [+only - 1] : NAMES.map((_, level) => level);
  const first = new Date(`${from}T12:00:00`);
  const all = flown.flatMap((level) =>
    Array.from({ length: +days }, (_, i) => ({
      level,
      time: new Date(first.getFullYear(), first.getMonth(), first.getDate() + i, 12).getTime(),
    })),
  );
  const count = Math.max(1, Math.min(3, availableParallelism() - 1));
  const parts = await Promise.all(
    Array.from(
      { length: count },
      (_, k) =>
        new Promise((resolve, reject) => {
          const worker = new Worker(fileURLToPath(import.meta.url), {
            workerData: all.filter((_, i) => i % count === k),
          });
          worker.once('message', resolve);
          worker.once('error', reject);
        }),
    ),
  );
  const results = parts.flat().sort((a, b) => a.level - b.level || a.day.localeCompare(b.day));
  const levels = flown.map((level) =>
    summaryOf(
      level,
      results.filter((r) => r.level === level),
    ),
  );
  const summary = {
    hand: { reactionSeconds: HAND.delay, wanderMetres: HAND.shake },
    days: +days,
    from,
    levels,
  };
  mkdirSync('evidence', { recursive: true });
  // a short try-out never replaces the record of the whole year
  if (+days >= 365 && !only)
    writeFileSync('evidence/fairness.json', JSON.stringify({ ...summary, results }, null, 1));
  console.dir(summary, { depth: 5 });
} else {
  const { runnerImport } = await import('vite');
  const load = async (file) => (await runnerImport(file)).module;
  const { createRun, stepRun, takeEvents, STEP } = await load('./src/core/run.ts');
  const { LEVELS } = await load('./src/core/levels.ts');
  const { Pilot } = await load('./src/core/pilot.ts');
  const { seededRandom } = await load('./src/core/math.ts');
  const { canyonOfTheDay, dayOf } = await load('./src/core/scores.ts');
  const fly = (level, seed, k) => {
    const run = createRun(seed, LEVELS[level]);
    const pilot = new Pilot(HAND, seededRandom(k * 7919 + 1));
    const lost = [];
    let stops = 0;
    while (run.state === 'flying' || run.state === 'crashed') {
      stepRun(run, ...pilot.aim(run), STEP, pilot.press(run));
      for (const event of takeEvents(run)) {
        if (event.type === 'crash') lost.push(event.cause);
        if (event.type === 'stop') stops++;
      }
    }
    const { lights, jets, seconds } = run;
    return { lights, jetsLeft: jets, seconds: +seconds.toFixed(2), stops, lost };
  };
  parentPort.postMessage(
    workerData.map(({ level, time }) => {
      const seed = canyonOfTheDay(time);
      const runs = Array.from({ length: TRIES }, (_, k) => fly(level, seed, k));
      while (!runs.some((run) => run.lights === 9) && runs.length < MOST_TRIES)
        runs.push(fly(level, seed, runs.length));
      return { level, day: dayOf(time), seed, runs };
    }),
  );
}
