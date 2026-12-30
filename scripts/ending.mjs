// Pictures of the ending of one level. Usage: node scripts/ending.mjs <folder> [level] [width] [height]
import { openGame } from './browser.mjs';
const [, , out, level = '1', width = 1366, height = 768] = process.argv;
const { page, problems, close } = await openGame({
  width: +width,
  height: +height,
  allLevels: true,
});
const shot = (name) =>
  page.screenshot({ path: `${out}/E${level}-${name}.jpg`, type: 'jpeg', quality: 88 });
await page.click(`#levels label:nth-of-type(${level})`);
await page.click('#play');
await page.waitForTimeout(600);
await page.evaluate(() => {
  const { run } = window.lastSwerve.game;
  run.lights = 9;
  run.lastHitAt = 61.23;
  run.state = 'won';
  run.ship = run.missile = null;
  run.rockets = [];
  run.bandits = [];
  run.events.push({ type: 'won' });
});
await page.waitForTimeout(7600);
await shot('e1');
await page.waitForSelector('#naming:not([hidden])', { timeout: 20000 });
await page.keyboard.type('Ada');
await page.waitForTimeout(600);
await shot('e2');
await page.keyboard.press('Enter');
await page.waitForTimeout(1500);
await shot('e3');
const [file] = await Promise.all([page.waitForEvent('download'), page.click('#save')]);
await file.saveAs(`${out}/E${level}-kept.jpg`);
console.log(problems.filter((p) => !p.includes('Service Worker')).join('\n') || 'no errors');
await close();
