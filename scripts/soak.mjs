// A long day at the booth, sped up: many players one after another, on every level, some winning,
// some losing.
// Watches memory and frame time. Usage: npm run soak [players]
import { mkdirSync, writeFileSync } from 'node:fs';
import { openGame } from './browser.mjs';

const players = Number(process.argv[2] ?? 12);
const { page, problems, context, close } = await openGame({
  width: 1280,
  height: 720,
  allLevels: true,
});
const devtools = await context.newCDPSession(page);
const memory = async () => {
  await devtools.send('HeapProfiler.collectGarbage');
  const { usedSize } = await devtools.send('Runtime.getHeapUsage');
  const gpu = await page.evaluate(() => ({ ...window.lastSwerve.stage.renderer.info.memory }));
  return {
    heapMB: +(usedSize / 1048576).toFixed(1),
    geometries: gpu.geometries,
    textures: gpu.textures,
  };
};
const frames = (ms) =>
  page.evaluate(
    (length) =>
      new Promise((done) => {
        const times = [];
        let last = performance.now();
        const from = last;
        const tick = (now) => {
          times.push(now - last);
          last = now;
          if (now - from < length) requestAnimationFrame(tick);
          else done(+times.sort((a, b) => a - b)[Math.floor(times.length / 2)].toFixed(1));
        };
        requestAnimationFrame(tick);
      }),
    ms,
  );

const log = [];
for (let i = 0; i < players; i++) {
  const level = (i % 3) + 1;
  const wins = i % 4 < 2;
  if (i) await page.click('#choose');
  await page.click(`#levels label:nth-of-type(${level})`);
  await page.click('#play');
  await page.evaluate(() => {
    const { game, Pilot } = window.lastSwerve;
    game.run.untilShip = 0.3; // the busy part, at once
    game.autopilot = new Pilot({ delay: 0.1, shake: 3 });
  });
  const frameMs = await frames(4000);
  await page.evaluate((won) => {
    const { game } = window.lastSwerve;
    game.autopilot = null;
    const { run } = game;
    run.lastHitAt = 60 + Math.random() * 20;
    if (won) {
      Object.assign(run, {
        lights: 9,
        state: 'won',
        ship: null,
        missile: null,
        bandits: [],
        rockets: [],
      });
      run.events.push({ type: 'won' });
    } else Object.assign(run, { lights: 5, jets: 0, state: 'crashed', crashedFor: 0 });
  }, wins);
  if (wins) {
    await page.waitForTimeout(3600);
    await page.keyboard.press('Enter');
  }
  await page.waitForFunction(
    () => !document.querySelector('#naming').hidden || !document.querySelector('#result').hidden,
  );
  if (await page.isVisible('#naming')) {
    await page.keyboard.type(`Ace ${'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[i % 26]}`);
    await page.keyboard.press('Enter');
  }
  await page.waitForSelector('#result:not([hidden])');
  log.push({ player: i + 1, level, wins, frameMs, ...(await memory()) });
}
const settled = log.slice(3);
const growth = +(settled.at(-1).heapMB - settled[0].heapMB).toFixed(1);
const real = problems.filter((p) => !p.includes('Service Worker'));
mkdirSync('evidence', { recursive: true });
writeFileSync(
  'evidence/soak.json',
  JSON.stringify({ players, heapGrowthMB: growth, problems: real, log }, null, 1),
);
console.table(log);
console.log({ heapGrowthMB: growth, problems: real });
await close();
