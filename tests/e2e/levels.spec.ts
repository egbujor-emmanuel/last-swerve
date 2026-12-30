/** Each level in the real game: how it is chosen, what is new in it, and how it is won. */
import { expect, test, type Page } from '@playwright/test';
import { autopilot, flyAndName, openGame, startLevel } from './helpers';

const lights = (page: Page) => page.evaluate(() => window.lastSwerve.game.run.lights);
const mode = (page: Page) => page.evaluate(() => window.lastSwerve.game.mode);
const shows = (page: Page, machine: 'gate' | 'lock' | 'flagship') =>
  page.evaluate((name) => {
    const { stage } = window.lastSwerve as unknown as {
      stage: Record<string, { model: { visible: boolean } }>;
    };
    return stage[name]!.model.visible;
  }, machine);

test('a win offers the next level, and that is the one that starts', async ({ page }) => {
  await openGame(page);
  await startLevel(page, 1);
  await flyAndName(page, 'Ada', 9, 61.23);
  await expect(page.locator('#onward')).toHaveText('Level 2: The swarm');
  await expect(page.locator('#onward')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(() => mode(page)).toBe('flying');
  await flyAndName(page, 'Ada', 9, 52.5);
  await expect(page.locator('#moments .yours')).toContainText('Ada shoots down the whole swarm');
  await expect(page.locator('#onward')).toHaveText('Level 3: The flagship');
  await page.click('#onward');
  await flyAndName(page, 'Ada', 9, 70);
  await expect(page.locator('#onward')).toBeHidden();
  await expect(page.locator('#again')).toBeFocused();
});

test('a loss flies the same level again, and the list of levels is one press away', async ({
  page,
}) => {
  await openGame(page, { allLevels: true });
  await startLevel(page, 3);
  await flyAndName(page, 'Bo', 4, 30);
  await expect(page.locator('#onward')).toBeHidden();
  await page.click('#choose');
  await expect(page.locator('#title')).toBeVisible();
  await expect(page.locator('#levels input:checked')).toHaveValue('2');
  await expect(page.locator('#leaders')).toContainText('Bo');
  await page.click('#levels label:nth-of-type(1)');
  await expect(page.locator('#leaders')).not.toContainText('Bo');
});

test('the arrow keys choose a level and Enter flies it', async ({ page }) => {
  await openGame(page, { allLevels: true });
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#levels input:checked')).toHaveValue('1');
  await expect(page.locator('#pitch')).toContainText('Now you have guns');
  await page.keyboard.press('Enter');
  await expect.poll(() => mode(page)).toBe('flying');
  await expect
    .poll(() => page.evaluate(() => window.lastSwerve.game.run.bandits.length))
    .toBeGreaterThan(0);
});

test('level 2: holding the mouse button fires, and letting go stops', async ({ page }) => {
  await openGame(page, { allLevels: true });
  await startLevel(page, 2);
  const shots = () =>
    page.evaluate(
      () => (window.lastSwerve.game.run as unknown as { shots: unknown[] }).shots.length,
    );
  await page.mouse.move(640, 330);
  await page.waitForTimeout(400);
  expect(await shots()).toBe(0);
  await page.mouse.down();
  await expect.poll(shots).toBeGreaterThan(1);
  await page.mouse.up();
  await expect.poll(shots).toBe(0);
});

test('level 2: a whole swarm is shot down through nets of missiles', async ({ page }) => {
  test.setTimeout(200_000);
  const problems = await openGame(page, { allLevels: true });
  await startLevel(page, 2);
  await autopilot(page);
  await expect
    .poll(() => page.evaluate(() => window.lastSwerve.game.run.rockets.length), { timeout: 30_000 })
    .toBeGreaterThan(3);
  await expect(page.locator('#naming')).toBeVisible({ timeout: 160_000 });
  expect(await lights(page)).toBe(9);
  expect(problems).toEqual([]);
});

test('level 3: a gate stands across the river until the missile breaks its lock', async ({
  page,
}) => {
  const problems = await openGame(page, { allLevels: true });
  await startLevel(page, 3);
  await autopilot(page);
  await expect.poll(() => shows(page, 'gate'), { timeout: 15_000 }).toBe(true);
  expect(await shows(page, 'lock')).toBe(true);
  expect(await shows(page, 'flagship')).toBe(false);
  await expect.poll(() => lights(page), { timeout: 40_000 }).toBe(1);
  expect(problems).toEqual([]);
});

test('level 3: a click stops time, and there are three of them', async ({ page }) => {
  await openGame(page, { allLevels: true });
  await startLevel(page, 3);
  const stops = () => page.evaluate(() => window.lastSwerve.game.run.stops);
  const stopped = () => page.evaluate(() => window.lastSwerve.game.run.stopped);
  await page.waitForTimeout(300);
  const before = await stops();
  expect(before).toBe(3);
  await page.mouse.move(640, 330);
  await page.mouse.down();
  await expect.poll(stopped).toBeGreaterThan(0);
  await page.mouse.up();
  expect(await stops()).toBe(before - 1);
  await expect.poll(stopped, { timeout: 8000 }).toBe(0);
});

test('level 3: the flagship loses its engines one by one, and then Cloud 9 opens', async ({
  page,
}) => {
  test.setTimeout(150_000);
  const problems = await openGame(page, { allLevels: true });
  await startLevel(page, 3);
  await page.evaluate(() => {
    const { run } = window.lastSwerve.game;
    // the last two engines
    Object.assign(run, { leg: 1, lights: 7, legStart: 3, untilShip: 1, s: 5000, shield: 60 });
    run.events.push({ type: 'leg', leg: 1, jet: false } as { type: string });
  });
  await autopilot(page);
  await expect.poll(() => shows(page, 'flagship'), { timeout: 15_000 }).toBe(true);
  await expect.poll(() => lights(page), { timeout: 40_000 }).toBe(8);
  expect(await shows(page, 'flagship')).toBe(true);
  await expect.poll(() => mode(page), { timeout: 60_000 }).toBe('ending');
  expect(await shows(page, 'flagship')).toBe(false);
  expect(problems).toEqual([]);
});

test('the big screen follows the level that is flown, and shows its list', async ({
  page,
  context,
}) => {
  await openGame(page, { allLevels: true });
  const board = await context.newPage();
  await board.goto('/board.html');
  await page.bringToFront();
  await startLevel(page, 2);
  await expect(board.locator('#now-line')).toHaveText('The swarm, 3 jets left');
  await flyAndName(page, 'Ada', 6, 40);
  await expect(board.locator('#best-level')).toHaveText('Level 2: The swarm');
  await expect(board.locator('#rows')).toContainText('Ada');
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the button for stopping time is on the screen in level 3 only', async ({ page }) => {
    await openGame(page, { allLevels: true });
    await expect(page.locator('#play')).toBeInViewport({ ratio: 1 });
    await page.tap('#levels label:nth-of-type(3)');
    await expect(page.locator('#play')).toBeInViewport({ ratio: 1 });
    await page.tap('#play');
    await page.touchscreen.tap(200, 420);
    await expect(page.locator('#stop-time')).toBeVisible();
    await page.waitForTimeout(400);
    await page.tap('#stop-time');
    await expect
      .poll(() => page.evaluate(() => window.lastSwerve.game.run.stopped))
      .toBeGreaterThan(0);
  });
});
