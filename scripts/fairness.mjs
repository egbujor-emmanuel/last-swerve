// Is every day's canyon winnable by a person? A stand-in player with a human reaction time and an
// unsteady hand flies each day of the year. Usage: npm run fairness [days] [first day]
import { availableParallelism } from 'node:os';
import { mkdirSync, writeFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';

const HAND = { delay: 0.25, shake: 6 };
/** Every day is flown this often, for the win rate; a day not won yet gets more tries. */
const TRIES = 3;
const MOST_TRIES = 15;

if (isMainThread) {
  const [, , days = '365', from = '2027-01-01'] = process.argv;
  const first = new Date(`${from}T12:00:00`);
  const all = Array.from({ length: +days }, (_, i) =>
    new Date(first.getFullYear(), first.getMonth(), first.getDate() + i, 12).getTime(),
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
  const results = parts.flat().sort((a, b) => a.day.localeCompare(b.day));
  const runs = results.flatMap((r) => r.runs.slice(0, TRIES));
  const wins = runs.filter((r) => r.lights === 9);
  const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
  const summary = {
    hand: { reactionSeconds: HAND.delay, wanderMetres: HAND.shake },
    days: results.length,
    from,
    runs: runs.length,
    daysWon: results.filter((r) => r.runs.some((run) => run.lights === 9)).length,
    neverWon: results.filter((r) => !r.runs.some((run) => run.lights === 9)).map((r) => r.day),
    winRate: +(wins.length / runs.length).toFixed(3),
    meanLights: +mean(runs.map((r) => r.lights)).toFixed(2),
    longestRunSeconds: +Math.max(...runs.map((r) => r.seconds)).toFixed(1),
    meanWinSeconds: +mean(wins.map((r) => r.seconds)).toFixed(1),
  };
  mkdirSync('evidence', { recursive: true });
  writeFileSync('evidence/fairness.json', JSON.stringify({ ...summary, results }, null, 1));
  console.log(summary);
} else {
  const { runnerImport } = await import('vite');
  const load = async (file) => (await runnerImport(file)).module;
  const { createRun, stepRun, takeEvents, STEP } = await load('./src/core/run.ts');
  const { Pilot } = await load('./src/core/pilot.ts');
  const { seededRandom } = await load('./src/core/math.ts');
  const { canyonOfTheDay, dayOf } = await load('./src/core/scores.ts');
  parentPort.postMessage(
    workerData.map((time) => {
      const seed = canyonOfTheDay(time);
      const fly = (k) => {
        const run = createRun(seed);
        const pilot = new Pilot(HAND, seededRandom(k * 7919 + 1));
        while (run.state === 'flying' || run.state === 'crashed') {
          stepRun(run, ...pilot.aim(run), STEP);
          takeEvents(run);
        }
        return { lights: run.lights, jetsLeft: run.jets, seconds: +run.seconds.toFixed(2) };
      };
      const runs = Array.from({ length: TRIES }, (_, k) => fly(k));
      while (!runs.some((run) => run.lights === 9) && runs.length < MOST_TRIES)
        runs.push(fly(runs.length));
      return { day: dayOf(time), seed, runs };
    }),
  );
}
