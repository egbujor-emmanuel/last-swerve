// Pictures of every screen, for looking at. Usage: node scripts/shots.mjs <folder> [width] [height]
import { openGame } from './browser.mjs';
const [, , out = 'shots', width = 1366, height = 768] = process.argv;
const { page, problems, close } = await openGame({ width: +width, height: +height });
const shot = (name) => page.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 88 });
await page.waitForTimeout(2500);
await shot('1-title');
await page.click('#play');
await page.evaluate(() => {
  const { game, Pilot } = window.lastSwerve;
  game.autopilot = new Pilot({ delay: 0.1, shake: 3 });
});
await page.waitForFunction(() => window.lastSwerve.game.run.missile?.locked, null, {
  timeout: 20000,
});
await page.waitForTimeout(150);
await shot('2-swerve');
await page.waitForFunction(() => window.lastSwerve.game.run.lights >= 1, null, { timeout: 20000 });
await page.waitForTimeout(350);
await shot('3-moment');
await page.evaluate(() => {
  const { run } = window.lastSwerve.game;
  run.lights = 9;
  run.lastHitAt = 61.23;
  run.state = 'won';
  run.ship = run.missile = null;
  run.events.push({ type: 'won' });
});
await page.waitForTimeout(6800);
await shot('4-joining');
await page.waitForSelector('#naming:not([hidden])', { timeout: 20000 });
await page.keyboard.type('Ada');
await page.waitForTimeout(500);
await shot('5-name');
await page.keyboard.press('Enter');
await page.waitForTimeout(1500);
await shot('6-won');
await page.click('#again');
await page.evaluate(() => {
  const { game } = window.lastSwerve;
  game.autopilot = null;
  game.run.lights = 7;
  game.run.lastHitAt = 48;
  Object.assign(game.run, { jets: 0, state: 'crashed', crashedFor: 0 });
});
await page.waitForSelector('#naming:not([hidden])', { timeout: 20000 });
await page.keyboard.type('Bo');
await page.keyboard.press('Enter');
await page.waitForTimeout(1300);
await shot('7-lost');
console.log(
  problems.join('\n') || 'no errors',
  await page.evaluate(() => window.lastSwerve.game.quality.ratio),
);
await close();
