import { expect, test } from '@playwright/test';
import { endRun, openGame } from './helpers';

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('a finger flies the jet and types the name', async ({ page }) => {
    await openGame(page);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(wide).toBeLessThanOrEqual(390);
    await page.tap('#play');
    await page.waitForTimeout(300);
    await page.touchscreen.tap(330, 420);
    await expect.poll(() => page.evaluate(() => window.lastSwerve.game.run.u)).toBeGreaterThan(5);
    await endRun(page, 6, 40);
    await expect(page.locator('#letters')).toBeVisible({ timeout: 20_000 });
    for (const letter of ['K', 'I', 'M'])
      await page.locator('#letters').getByText(letter, { exact: true }).tap();
    await expect(page.locator('#name')).toHaveValue('KIM');
    await page.tap('#name-form .go');
    await expect(page.locator('#result')).toBeVisible();
    await expect(page.locator('#again')).toBeInViewport();
  });
});

test('a gamepad flies the jet, picks the letters and starts again', async ({ page }) => {
  await page.addInitScript(() => {
    const pad = {
      connected: true,
      axes: [0, 0],
      buttons: Array.from({ length: 16 }, () => ({ pressed: false })),
    };
    Object.assign(window, { pad });
    navigator.getGamepads = () => [pad as unknown as Gamepad];
  });
  const press = async (button: number) => {
    for (const pressed of [true, false]) {
      await page.evaluate(
        ([i, on]) => {
          (window as unknown as { pad: { buttons: { pressed: boolean }[] } }).pad.buttons[
            i
          ]!.pressed = on;
        },
        [button, pressed] as const,
      );
      await page.waitForTimeout(120);
    }
  };
  const stick = (x: number, y: number) =>
    page.evaluate(
      (axes) => {
        (window as unknown as { pad: { axes: number[] } }).pad.axes = axes;
      },
      [x, y],
    );
  await openGame(page);
  await press(0);
  await stick(0.8, 0);
  await expect.poll(() => page.evaluate(() => window.lastSwerve.game.run.u)).toBeGreaterThan(8);
  await stick(0, 0);
  await endRun(page, 6, 40);
  await expect(page.locator('#letters')).toBeVisible({ timeout: 20_000 });
  await press(0);
  await press(15);
  await press(0);
  await expect(page.locator('#name')).toHaveValue('AB');
  await press(12);
  await expect(page.locator('#name-form .go')).toBeFocused();
  await press(0);
  await expect(page.locator('#result')).toBeVisible();
  await press(0);
  await expect.poll(() => page.evaluate(() => window.lastSwerve.game.mode)).toBe('flying');
});

test('with reduced motion the game still works and the words do not slide', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const problems = await openGame(page);
  await page.click('#play');
  await page.waitForTimeout(300);
  await endRun(page, 8, 55);
  await expect(page.locator('#naming')).toBeVisible({ timeout: 20_000 });
  await page.keyboard.type('Ada');
  await page.keyboard.press('Enter');
  await expect(page.locator('#headline')).toHaveText('One engine short of Cloud 9');
  await expect(page.locator('#score')).toHaveText('8 of 9');
  expect(problems).toEqual([]);
});
