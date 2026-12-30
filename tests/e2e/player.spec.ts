/** One player's turn: levels are won one by one, and every flight ends with a name and a time. */
import { expect, test, type Page } from '@playwright/test';
import { endRun, flyAndName, openGame, startLevel } from './helpers';

const mode = (page: Page) => page.evaluate(() => window.lastSwerve.game.mode);
const level = (page: Page, number: number) =>
  page.locator(`#levels label:nth-of-type(${number}) input`);
const ageInput = (page: Page, ms: number) =>
  page.evaluate((by) => {
    (
      window as unknown as { lastSwerve: { input: { lastUsed: number } } }
    ).lastSwerve.input.lastUsed -= by;
  }, ms);

test('levels 2 and 3 are shut to a new player, however they are asked for', async ({ page }) => {
  await openGame(page);
  await expect(level(page, 1)).toBeEnabled();
  await expect(level(page, 2)).toBeDisabled();
  await expect(level(page, 3)).toBeDisabled();
  await expect(page.locator('#levels')).toContainText('Win level 1 first');
  await expect(page.locator('#levels')).toContainText('Win level 2 first');
  await page.click('#levels label:nth-of-type(2)', { force: true });
  await expect(level(page, 1)).toBeChecked();
  for (const key of ['ArrowRight', 'ArrowRight', 'ArrowLeft']) await page.keyboard.press(key);
  await expect(level(page, 1)).toBeChecked();
});

test('a loss opens nothing, and a win opens the next level only', async ({ page }) => {
  await openGame(page);
  await startLevel(page, 1);
  await flyAndName(page, 'Ada', 5, 40.23);
  await expect(page.locator('#next')).toContainText('Win this level to open level 2.');
  await page.click('#choose');
  await expect(level(page, 2)).toBeDisabled();

  await startLevel(page, 1);
  await flyAndName(page, 'Ada', 9, 61.23);
  await page.click('#choose');
  await expect(level(page, 2)).toBeChecked();
  await expect(level(page, 3)).toBeDisabled();
  // going round with the arrows visits the open levels only
  await page.keyboard.press('ArrowRight');
  await expect(level(page, 1)).toBeChecked();
  await page.keyboard.press('ArrowRight');
  await expect(level(page, 2)).toBeChecked();
  // the graphics card may reset and reload the page, and the level is still theirs
  await page.reload();
  await expect(level(page, 2)).toBeEnabled();
});

test('a failed flight asks for a name and keeps the time', async ({ page }) => {
  await openGame(page);
  await page.click('#play');
  await flyAndName(page, 'Ada', 5, 40.23);
  await expect(page.locator('#score')).toHaveText('5 of 9');
  await expect(page.locator('#skill')).toContainText('Your time40.23 s');
  await page.click('#choose');
  await expect(page.locator('#leaders')).toContainText('5 of 9 in 40.23 s');
});

test('a flight with nothing hit still asks who was flying', async ({ page }) => {
  await openGame(page);
  await page.click('#play');
  await page.waitForTimeout(300);
  await endRun(page, 0, 0);
  await expect(page.locator('#naming-title')).toHaveText('They got you first. Who was flying?', {
    timeout: 20_000,
  });
  await page.keyboard.type('Ada');
  await page.keyboard.press('Enter');
  await page.click('#choose');
  await expect(page.locator('#leaders')).toContainText('Ada');
});

test('the same player only confirms the name, and typing replaces it', async ({ page }) => {
  await openGame(page);
  await page.click('#play');
  await flyAndName(page, 'Ada', 5, 40);
  await page.click('#again');
  await page.waitForTimeout(300);
  await endRun(page, 6, 45);
  await expect(page.locator('#naming')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('#name')).toHaveValue('Ada');
  await page.keyboard.press('Enter');
  await expect(page.locator('#result')).toBeVisible();
  await page.click('#again');
  await flyAndName(page, 'Bo', 7, 50);
  await page.click('#choose');
  await expect(page.locator('#leaders li').first()).toContainText('Bo');
  await expect(page.locator('#leaders li')).toHaveCount(3);
});

test('a key held down since the flight does not put the name up', async ({ page }) => {
  await openGame(page);
  await page.click('#play');
  await flyAndName(page, 'Ada', 5, 40);
  await page.click('#again');
  await page.waitForTimeout(300);
  await page.keyboard.down('Enter');
  await endRun(page, 6, 45);
  await expect(page.locator('#naming')).toBeVisible({ timeout: 20_000 });
  // pressing a key that is already down is how a held key repeats
  for (let i = 0; i < 3; i++) await page.keyboard.down('Enter');
  await expect(page.locator('#naming')).toBeVisible();
  await page.keyboard.up('Enter');
  await page.keyboard.press('Enter');
  await expect(page.locator('#result')).toBeVisible();
});

test('the next player starts at level 1 with an empty name', async ({ page }) => {
  await openGame(page);
  await expect(page.locator('#new-player')).toBeHidden();
  await page.click('#play');
  await flyAndName(page, 'Ada', 9, 61.23);
  await page.click('#choose');
  await page.click('#new-player');
  await expect(level(page, 1)).toBeChecked();
  await expect(level(page, 2)).toBeDisabled();
  await expect(page.locator('#new-player')).toBeHidden();
  await expect(page.locator('#leaders')).toContainText('Ada');
  await page.click('#play');
  await page.waitForTimeout(300);
  await endRun(page, 3, 20);
  await expect(page.locator('#naming')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('#name')).toHaveValue('');
});

test('a player who has gone is forgotten without anybody pressing a button', async ({ page }) => {
  await openGame(page);
  await page.click('#play');
  await flyAndName(page, 'Ada', 9, 61.23);
  await page.click('#choose');
  await ageInput(page, 45_000);
  await page.waitForTimeout(1200);
  await expect(level(page, 2)).toBeEnabled();
  await ageInput(page, 16_000);
  await expect(level(page, 2)).toBeDisabled();
  await expect(level(page, 1)).toBeChecked();
  expect(await mode(page)).toBe('title');
});

test('the code a winner scans covers none of the nine jets', async ({ page }) => {
  await openGame(page);
  await page.click('#play');
  await flyAndName(page, 'Ada', 9, 61.23);
  // it only shows on a public address, and the tests run on this computer
  await page.evaluate(() => {
    document.getElementById('keep-code')!.hidden = false;
    document.getElementById('code')!.innerHTML = '<svg></svg>';
  });
  for (const [width, height] of [
    [1280, 720],
    [1366, 768],
    [1920, 1080],
  ] as const) {
    await page.setViewportSize({ width, height });
    const code = await page.locator('#keep-code').boundingBox();
    expect(code!.x + code!.width).toBeLessThanOrEqual(width);
    // the highest jet flies a little above the middle of the picture
    expect(code!.y + code!.height).toBeLessThan(height * 0.42);
  }
});

test('staff can open every level, and shut them again', async ({ page }) => {
  await openGame(page);
  await page.keyboard.press('F2');
  await page.click('#all-levels');
  await expect(page.locator('#all-levels')).toHaveText('All levels are open');
  await page.click('#close-staff');
  await startLevel(page, 3);
  await page.keyboard.press('Escape');
  await page.click('#leave');
  await expect(level(page, 3)).toBeChecked();
  await page.keyboard.press('F2');
  await page.click('#all-levels');
  await page.click('#close-staff');
  await expect(level(page, 1)).toBeChecked();
  await expect(level(page, 3)).toBeDisabled();
});
