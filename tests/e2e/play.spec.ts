import { expect, test } from '@playwright/test';
import { endRun, flyAndName, openGame } from './helpers';

test('a stand-in player flies a whole run, from the first press to the name', async ({ page }) => {
  test.setTimeout(240_000);
  const problems = await openGame(page);
  await page.click('#play');
  await page.evaluate(() => {
    const { game, Pilot } = window.lastSwerve;
    game.autopilot = new Pilot({ delay: 0.05, shake: 0 });
  });
  await expect(page.locator('#naming')).toBeVisible({ timeout: 220_000 });
  const run = await page.evaluate(() => {
    const { lights, state } = window.lastSwerve.game.run;
    return { lights, state };
  });
  expect(run).toEqual({ lights: 9, state: 'won' });
  await expect(page.locator('#naming-title')).toHaveText('You made the ninth moment. Whose is it?');
  await page.keyboard.type('Ada');
  await page.keyboard.press('Enter');
  await expect(page.locator('#moments .yours')).toContainText(
    'Ada brings down nine ships with no guns',
  );
  expect(problems).toEqual([]);
});

test('something is on the screen while the game gets ready', async ({ page }) => {
  // the program itself never arrives, as on a very slow line
  await page.route(/\/assets\/game-.*\.js$/, () => {});
  await page.goto('/', { waitUntil: 'commit' });
  await expect(page.locator('#loading')).toContainText('Getting your jet ready');
  await page.unroute(/\/assets\/game-.*\.js$/);
  await page.goto('/#watch');
  await expect(page.locator('#title')).toBeVisible();
  await expect(page.locator('#loading')).toBeHidden();
});

test('without 3D graphics the game says what to do', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto('/');
  await expect(page.locator('#problem')).toContainText('hardware acceleration');
  await expect(page.locator('#loading')).toBeHidden();
});

test('the jet goes where the mouse, the keys and a finger point', async ({ page }) => {
  await openGame(page);
  await page.click('#play');
  const side = () => page.evaluate(() => window.lastSwerve.game.run.u);
  await page.mouse.move(1000, 330);
  await expect.poll(side).toBeGreaterThan(8);
  await page.mouse.move(280, 330);
  await expect.poll(side).toBeLessThan(-8);
  await page.keyboard.down('ArrowRight');
  await expect.poll(side).toBeGreaterThan(8);
  await page.keyboard.up('ArrowRight');
});

test('one player leaves nothing behind for the next', async ({ page }) => {
  await openGame(page);
  await page.click('#play');
  await flyAndName(page, 'Ada', 9, 61.23);
  await expect(page.locator('#score')).toHaveText('61.23 s');
  await page.click('#again');
  await page.waitForTimeout(300);
  const fresh = await page.evaluate(() => {
    const { run } = window.lastSwerve.game;
    return { lights: run.lights, jets: run.jets, state: run.state };
  });
  expect(fresh).toEqual({ lights: 0, jets: 3, state: 'flying' });
  await expect(page.locator('body')).not.toHaveClass(/reached/);
  await flyAndName(page, 'Bo', 7, 48);
  await expect(page.locator('#headline')).toHaveText('2nd today');
  await expect(page.locator('#next')).toHaveText('Ada is next, with 61.23 s.');
  await expect(page.locator('#keep')).toBeHidden();
});

test('a rude or empty name is refused with the way to fix it', async ({ page }) => {
  await openGame(page);
  await page.click('#play');
  await page.waitForTimeout(300);
  await endRun(page, 5, 40);
  await expect(page.locator('#naming')).toBeVisible({ timeout: 20_000 });
  await page.keyboard.press('Enter');
  await expect(page.locator('#name-help')).toHaveText('Type a name first.');
  await page.keyboard.type('f u c k');
  await page.keyboard.press('Enter');
  await expect(page.locator('#name-help')).toContainText('Try another');
  await page.fill('#name', 'Kim');
  await page.keyboard.press('Enter');
  await expect(page.locator('#result')).toBeVisible();
});

test('a player who walks away does not block the booth', async ({ page }) => {
  test.setTimeout(100_000);
  await openGame(page);
  await page.click('#play');
  await page.waitForTimeout(300);
  await endRun(page, 4, 30);
  await expect(page.locator('#naming')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('#result')).toBeVisible({ timeout: 34_000 });
  await expect(page.locator('#title')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('#leaders')).toContainText('Pilot');
});
