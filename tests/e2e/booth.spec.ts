import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { flyAndName, openGame } from './helpers';

test('the second screen follows the game with the network cut', async ({ page, context }) => {
  await openGame(page);
  // the first visit stores a full copy of the game on this computer
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#title')).toBeVisible();

  await page.keyboard.press('F2');
  const [board] = await Promise.all([context.waitForEvent('page'), page.click('#open-board')]);
  await expect(board.locator('#empty')).toBeVisible();
  await page.click('#close-staff');
  await page.click('#play');
  await expect(board.locator('#now-title')).toHaveText('Flying now');
  await flyAndName(page, 'Ada', 9, 61.23);
  await expect(board.locator('#rows li')).toHaveCount(1);
  await expect(board.locator('#rows')).toContainText('Ada');
  await expect(board.locator('#lights .on')).toHaveCount(9);

  await page.click('#again');
  await flyAndName(page, 'Bo', 9, 55.5);
  await expect(board.locator('#rows li').first()).toContainText('Bo');
  await expect(board.locator('#rows li').nth(1)).toContainText('Ada');
});

test('staff can remove a name, save a spreadsheet and clear the day', async ({ page }) => {
  await openGame(page);
  await page.click('#play');
  await flyAndName(page, 'Ada', 6, 40);
  await page.click('#again');
  await flyAndName(page, 'Bo', 7, 50);
  await page.keyboard.press('F2');
  await expect(page.locator('#staff-list li')).toHaveCount(2);
  const removeAda = page.locator('#staff-list li', { hasText: 'Ada' }).getByRole('button');
  await removeAda.click();
  await expect(page.locator('#staff-list li')).toHaveCount(2);
  await removeAda.click();
  await expect(page.locator('#staff-list li')).toHaveCount(1);

  const [file] = await Promise.all([page.waitForEvent('download'), page.click('#export')]);
  const sheet = readFileSync(await file.path(), 'utf8');
  expect(sheet).toContain('"Bo"');
  expect(sheet).not.toContain('Ada');

  await page.click('#clear-day');
  await expect(page.locator('#staff-list')).toContainText('Bo');
  await page.click('#clear-day');
  await expect(page.locator('#staff-list')).toContainText('No runs yet today');
  await page.click('#mute');
  await expect(page.locator('#mute')).toHaveText('Sound is off');
});

test('a winner keeps a picture, on the booth and on their phone', async ({ page, context }) => {
  await openGame(page);
  await page.click('#play');
  await flyAndName(page, 'Ada', 9, 61.23);
  const [file] = await Promise.all([page.waitForEvent('download'), page.click('#save')]);
  expect(file.suggestedFilename()).toMatch(/^last-swerve-\d{4}-\d\d-\d\d\.jpg$/);
  expect(readFileSync(await file.path()).length).toBeGreaterThan(60_000);

  const phone = await context.newPage();
  await phone.setViewportSize({ width: 390, height: 844 });
  await phone.goto('/moment.html#n=Ada&t=61.23&d=2027-01-12');
  await expect(phone.locator('#heading')).toHaveText('Ada made the ninth moment');
  await expect(phone.locator('#picture')).toBeVisible();
  await phone.goto('about:blank');
  await phone.goto('/moment.html');
  await expect(phone.locator('#words')).toContainText('missing its details');
});
