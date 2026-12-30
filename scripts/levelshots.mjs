// Pictures of one level as it is flown. Usage: node scripts/levelshots.mjs <level 0-2> <folder>
import { openRecorder } from '../video/recorder.mjs';

const [, , level = '1', out = 'video/work'] = process.argv;
const MOMENTS = {
  0: [
    [2, 'a'],
    [3, 'b'],
  ],
  1: [
    [1.2, 'card'],
    [3.4, 'gate'],
    ['run.missile?.locked && run.missile.ahead > -50', 'swerve'],
    ['run.lights === 4', 'hit'],
    [0.22, 'open'],
    [0.3, 'through'],
    ['run.lights === 6', 'third'],
  ],
  2: [
    ['run.ship && run.ship.ahead > -30', 'over'],
    [0.7, 'past'],
    ['run.missile?.locked && run.missile.ahead > -50', 'swerve'],
    ['run.lights === 7', 'hit'],
    [1.6, 'burning'],
    ['run.lights === 9', 'last'],
    [0.5, 'down'],
  ],
};
const film = await openRecorder({ width: 1100, height: 619 });
await film.click('#play', 0.1);
film.show(false);
await film.page.evaluate((n) => {
  const { run } = window.lastSwerve.game;
  if (n) {
    Object.assign(run, { level: n - 1, lights: n * 3, levelStart: n * 3, untilShip: 1.6, s: 5000 });
    Object.assign(run, { level: n, shield: 3, seconds: 20 * n });
    run.events.push({ type: 'level', level: n, jet: true });
  }
}, +level);
for (const [when, name] of MOMENTS[level]) {
  await film.fly(
    typeof when === 'number' ? { until: 'false', limit: when } : { until: when, limit: 12 },
  );
  await film.page.screenshot({
    path: `${out}/L${+level + 1}-${name}.jpg`,
    type: 'jpeg',
    quality: 80,
  });
}
console.log(film.problems ?? '');
await film.stop();
