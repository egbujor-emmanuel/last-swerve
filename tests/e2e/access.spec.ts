import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { flyAndName, openGame, startLevel } from './helpers';

const faults = async (page: Page) =>
  (await new AxeBuilder({ page }).analyze()).violations.map(
    ({ id, nodes }) => `${id}: ${nodes.map((node) => node.target).join(', ')}`,
  );

test('the start of every level passes the automatic accessibility check', async ({ page }) => {
  await openGame(page, { allLevels: true });
  for (const level of [2, 3] as const) {
    await page.click(`#levels label:nth-of-type(${level})`);
    await page.waitForTimeout(500);
    expect(await faults(page)).toEqual([]);
  }
  await startLevel(page, 2);
  await flyAndName(page, 'Ada', 9, 50);
  await page.waitForTimeout(1200);
  expect(await faults(page)).toEqual([]);
});

test('every screen passes the automatic accessibility check', async ({ page, context }) => {
  await openGame(page);
  await page.waitForTimeout(500);
  expect(await faults(page)).toEqual([]);
  await page.click('#play');
  await page.keyboard.press('Escape');
  await expect(page.locator('#paused')).toBeVisible();
  expect(await faults(page)).toEqual([]);
  await page.click('#carry-on');
  await expect(page.locator('#paused-count')).toBeHidden();
  await flyAndName(page, 'Ada', 7, 50);
  await page.waitForTimeout(1200);
  expect(await faults(page)).toEqual([]);
  await page.keyboard.press('F2');
  expect(await faults(page)).toEqual([]);
  const other = await context.newPage();
  await other.goto('/board.html');
  expect(await faults(other)).toEqual([]);
  await other.goto('/moment.html#n=Ada&t=61.23&d=2027-01-12');
  await expect(other.locator('#picture')).toBeVisible();
  expect(await faults(other)).toEqual([]);
});

for (const [width, height] of [
  [390, 844],
  [768, 1024],
  [1440, 900],
] as const)
  test(`nothing is cut off at ${width} by ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openGame(page);
    await expect(page.locator('#play')).toBeInViewport({ ratio: 1 });
    for (const path of ['/#watch', '/board.html', '/moment.html#n=Ada&t=61.23&d=2027-01-12']) {
      await page.goto(path);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(over, path).toBeLessThanOrEqual(0);
    }
  });
