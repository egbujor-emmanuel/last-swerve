// The pictures in the README, taken from the built game. Needs ffmpeg for the moving one.
// Usage: node scripts/pictures.mjs preview | flight | swarm | flagship | ending | booth
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { openRecorder } from '../video/recorder.mjs';
import { openGame } from './browser.mjs';

const OUT = 'docs/images';
const TEMP = 'video/work';
mkdirSync(OUT, { recursive: true });
mkdirSync(TEMP, { recursive: true });
const jpeg = (target, name) =>
  target.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 84 });

/** One whole swerve: the missile closes in, misses, and hits the ship. */
async function preview() {
  const film = await openRecorder({ width: 960, height: 540, fps: 30, every: 2 });
  await film.click('#play', 0.1);
  film.show(false);
  await film.fly({ until: 'run.lights === 1 && run.missile && run.missile.ahead > -150' });
  await film.record(`${TEMP}/preview.mp4`);
  await film.fly({ until: 'run.lights === 2', limit: 8 });
  await film.fly({ until: 'false', limit: 2.4 });
  console.log('preview seconds', film.seconds);
  await film.stop();
  const webp = ['-c:v', 'libwebp_anim', '-loop', '0', '-q:v', '52', '-compression_level', '4'];
  execFileSync('ffmpeg', [
    '-y',
    '-loglevel',
    'error',
    '-i',
    `${TEMP}/preview.mp4`,
    ...webp,
    `${OUT}/play.webp`,
  ]);
}

async function flight() {
  const film = await openRecorder({ width: 1366, height: 768 });
  await film.wait(2.5);
  film.show(false);
  await film.wait(0.1);
  await jpeg(film.page, 'title');
  await film.click('#play', 0.1);
  await film.fly({ until: 'run.missile?.locked && run.missile.ahead > -45' });
  await film.fly({ until: 'false', limit: 0.12 });
  await jpeg(film.page, 'swerve');
  await film.stop();
}

/** Levels 2 and 3, a few seconds in, without flying the ones before them. */
async function later(level, leg, until, name) {
  const film = await openRecorder({ width: 1366, height: 768, allLevels: true });
  await film.click(`#levels label:nth-of-type(${level})`, 0.1);
  await film.click('#play', 0.1);
  film.show(false);
  await film.page.evaluate((index) => {
    const { run } = window.lastSwerve.game;
    if (!index) return;
    const lights = run.level.legs.slice(0, index).reduce((sum, { lights }) => sum + lights, 0);
    Object.assign(run, { leg: index, lights, legStart: lights, untilShip: 1.6, shield: 3 });
    run.s = 5000;
    run.events.push({ type: 'leg', leg: index, jet: true });
  }, leg);
  if (!(await film.fly({ until, limit: 30 }))) throw new Error(`${name} never happened`);
  await film.fly({ until: 'false', limit: 0.4 });
  await jpeg(film.page, name);
  await film.stop();
}
const swarm = () =>
  later(2, 0, 'run.rockets.some((r) => r.cross) && run.shots.length > 2', 'swarm');
const flagship = () => later(3, 1, 'run.missile?.locked && run.missile.ahead > -60', 'flagship');

/** Nine jets, with the last ship already down so that nobody waits a minute for the picture. */
async function ending() {
  const film = await openRecorder({ width: 1366, height: 768 });
  await film.click('#play', 0.1);
  film.show(false);
  await film.wait(0.6);
  await film.page.evaluate(() => {
    const { run } = window.lastSwerve.game;
    Object.assign(run, { lights: 9, lastHitAt: 61.23, state: 'won', ship: null, missile: null });
    run.events.push({ type: 'won' });
  });
  while (await film.page.locator('#naming').isHidden()) await film.wait(0.5);
  await film.wait(4);
  await film.type('Ada');
  await film.wait(0.5);
  await jpeg(film.page, 'cloud9');
  await film.stop();
}

/** The second monitor and the picture a winner keeps. The names are made up. */
async function booth() {
  const { page, base, context, close } = await openGame({ width: 1600, height: 900 });
  await page.evaluate(() => {
    const names = ['Ada', 'Marguerite', 'Bo', 'Zoë', 'Kwame', 'Li', 'Tomasz', 'Priya'];
    const scores = names.map((name, i) => ({
      id: `s${i}`,
      name,
      level: 0,
      lights: i < 4 ? 9 : 12 - i,
      seconds: 58.31 + i * 4.37,
      reactionMs: 190 + i * 21,
      at: Date.now() - i * 1000,
    }));
    localStorage.setItem('last-swerve.scores', JSON.stringify(scores));
  });
  const board = await context.newPage();
  await board.goto(`${base}board.html`);
  await page.evaluate(() =>
    window.lastSwerve.game.events.onProgress({ level: 0, lights: 5, jets: 2, seconds: 41 }),
  );
  await board.waitForTimeout(2500);
  await jpeg(board, 'big-screen');
  const phone = await context.newPage();
  await phone.goto(`${base}moment.html#n=Ada&t=61.23&d=2027-01-12`);
  await phone.waitForSelector('#picture:not([hidden])');
  await phone.waitForTimeout(500);
  await jpeg(phone, 'moment');
  await close();
}

const parts = { preview, flight, swarm, flagship, ending, booth };
const wanted = process.argv[2];
if (!parts[wanted]) throw new Error(`Say which picture: ${Object.keys(parts).join(', ')}`);
await parts[wanted]();
if (wanted === 'preview') rmSync(`${TEMP}/preview.pcm`, { force: true });
