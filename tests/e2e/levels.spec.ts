/** Each level in the real game: its own target on the screen, and its own way to win it. */
import { expect, test, type Page } from '@playwright/test';
import { openGame } from './helpers';

/** Starts the flight at this level, with a steady hand on the jet. */
async function flyLevel(page: Page, level: number): Promise<string[]> {
  const problems = await openGame(page);
  await page.click('#play');
  await page.evaluate((n) => {
    const { game, Pilot } = window.lastSwerve;
    Object.assign(game.run, { level: n, levelStart: n * 3, lights: n * 3, untilShip: 1, s: 4000 });
    game.run.events.push({ type: 'level', level: n, jet: false } as { type: string });
    game.autopilot = new Pilot({ delay: 0.05, shake: 0 });
  }, level);
  return problems;
}
const lights = (page: Page) => page.evaluate(() => window.lastSwerve.game.run.lights);
const shows = (page: Page, machine: 'gate' | 'lock' | 'flagship') =>
  page.evaluate((name) => {
    const { stage } = window.lastSwerve as unknown as {
      stage: Record<string, { model: { visible: boolean } }>;
    };
    return stage[name]!.model.visible;
  }, machine);

test('a gate stands across the river until the missile breaks its lock', async ({ page }) => {
  const problems = await flyLevel(page, 1);
  await expect.poll(() => shows(page, 'gate'), { timeout: 15_000 }).toBe(true);
  expect(await shows(page, 'lock')).toBe(true);
  expect(await shows(page, 'flagship')).toBe(false);
  await expect.poll(() => lights(page), { timeout: 40_000 }).toBe(4);
  expect(problems).toEqual([]);
});

test('the flagship loses its engines one by one, and then Cloud 9 opens', async ({ page }) => {
  test.setTimeout(120_000);
  const problems = await flyLevel(page, 2);
  await expect.poll(() => shows(page, 'flagship'), { timeout: 15_000 }).toBe(true);
  for (const count of [7, 8]) {
    await expect.poll(() => lights(page), { timeout: 40_000 }).toBe(count);
    expect(await shows(page, 'flagship')).toBe(true);
  }
  await expect
    .poll(() => page.evaluate(() => window.lastSwerve.game.mode), { timeout: 40_000 })
    .toBe('ending');
  expect(await shows(page, 'flagship')).toBe(false);
  expect(problems).toEqual([]);
});

test('the big screen names the level that is being flown', async ({ page, context }) => {
  await flyLevel(page, 1);
  const board = await context.newPage();
  await board.goto('/board.html');
  await expect(board.locator('#now-line')).toHaveText('The gates, 3 jets left');
});
