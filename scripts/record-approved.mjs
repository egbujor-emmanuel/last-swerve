// Records the approved concept's flights, so the rewritten rules can be compared with them.
// Usage: node scripts/record-approved.mjs <path to the concept's sim.js>
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const { game, step, bot, rng } = await import(pathToFileURL(process.argv[2]).href);
const flights = [];
for (const [seed, delay, shake] of [
  [3, 0.1, 3],
  [10, 0.24, 9],
  [17, 0.34, 14],
  [24, 0.45, 18],
  [131, 0.24, 9],
  [977, 0.45, 18],
]) {
  const g = game(seed);
  const random = rng(seed * 31);
  const samples = [];
  let events = 0;
  for (let i = 0; i < 120 * 120 && (g.state === 'fly' || g.state === 'dead'); i++) {
    const [u, y] = bot(g, delay, shake, random);
    step(g, u, y, 1 / 120);
    events += g.ev.length;
    g.ev = [];
    if (i % 60 === 0) samples.push([g.s, g.u, g.y, g.got, g.jets].map((v) => +v.toFixed(6)));
  }
  flights.push({ seed, delay, shake, seconds: g.t, ships: g.got, jets: g.jets, events, samples });
}
fs.writeFileSync('tests/fixtures/approved-flights.json', JSON.stringify(flights));
console.log(
  flights.map((f) => `${f.seed}: ${f.ships} ships, ${f.seconds.toFixed(1)} s`).join('\n'),
);
