// Pictures of one level as it is flown. Usage: node scripts/levelshots.mjs <level 1-3> <folder>
import { openRecorder } from '../video/recorder.mjs';

const [, , level = '1', out = 'video/work', leg = '0'] = process.argv;
/** What to wait for, in seconds or as a test on the run, and what to call the picture. */
const MOMENTS = {
  '1.0': [
    [2, 'start'],
    ['run.missile?.locked && run.missile.ahead > -50', 'swerve'],
    ['run.lights === 1', 'hit'],
    [0.2, 'fire'],
  ],
  '2.0': [
    [1.2, 'card'],
    ['run.bandits.some((b) => b.ahead > 20)', 'past'],
    ['run.shots.length > 4', 'guns'],
    ['run.rockets.length && run.rockets.some((r) => r.cross)', 'net'],
    [0.5, 'gap'],
    ['run.lights === 1', 'hit'],
  ],
  2.2: [
    ['run.bandits.length === 4 && run.bandits.every((b) => b.ahead > 180)', 'four'],
    ['run.rockets.length > 6', 'nets'],
    [0.5, 'nets2'],
    ['run.lights === 9', 'last'],
  ],
  '3.0': [
    [1.2, 'card'],
    ['run.gate && run.gate.s - run.s < 700', 'gate'],
    ['run.lights === 1', 'open'],
  ],
  3.1: [
    ['run.ship && run.ship.ahead > -30', 'over'],
    ['run.missile?.locked && run.missile.ahead > -50', 'swerve'],
    ['run.rockets.length && run.rockets.some((r) => r.cross)', 'net'],
    ['run.stopped > 0 && run.stopped < 1.2', 'stopped'],
    ['run.lights === 7', 'burning'],
    ['run.lights === 9', 'last'],
    [0.5, 'down'],
  ],
};
const key = `${level}.${leg}`;
const film = await openRecorder({ width: 1100, height: 619, allLevels: true });
const shot = (name) =>
  film.page.screenshot({ path: `${out}/L${key}-${name}.jpg`, type: 'jpeg', quality: 80 });
await film.click(`#levels label:nth-of-type(${level})`, 0.1);
await film.wait(1);
if (leg === '0') await shot('title');
await film.click('#play', 0.1);
film.show(false);
await film.page.evaluate((index) => {
  const { run } = window.lastSwerve.game;
  if (!index) return;
  const lights = run.level.legs.slice(0, index).reduce((sum, { lights }) => sum + lights, 0);
  Object.assign(run, { leg: index, lights, legStart: lights, untilShip: 1.6, shield: 3 });
  if (!run.canyon.open) run.s = 5000;
  run.events.push({ type: 'leg', leg: index, jet: true });
}, +leg);
for (const [when, name] of MOMENTS[key]) {
  await film.fly(
    typeof when === 'number' ? { until: 'false', limit: when } : { until: when, limit: 14 },
  );
  await shot(name);
}
console.log(key, film.problems.join('\n') || 'no errors');
await film.stop();
