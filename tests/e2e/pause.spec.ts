/** The player's own pause: it holds everything still, is fair, and never blocks the booth. */
import { expect, test, type Page } from '@playwright/test';
import { openGame } from './helpers';

const state = (page: Page) =>
  page.evaluate(() => {
    const { game, input, sound } = window.lastSwerve as unknown as {
      game: { mode: string; isPaused: boolean; run: { seconds: number; jets: number } };
      input: { x: number; lastUsed: number };
      sound: { state: string };
    };
    const { seconds, jets } = game.run;
    return { mode: game.mode, held: game.isPaused, seconds, jets, x: input.x, sound: sound.state };
  });

async function fly(page: Page): Promise<void> {
  await openGame(page);
  await page.click('#play');
  await expect.poll(async () => (await state(page)).mode).toBe('flying');
  await page.evaluate(() => {
    const { game, Pilot } = window.lastSwerve;
    game.autopilot = new Pilot({ delay: 0.05, shake: 0 });
  });
  await page.waitForTimeout(300);
}

test('Escape stands the run still and silent, then counts down and carries on', async ({
  page,
}) => {
  await fly(page);
  await page.mouse.move(1000, 300);
  await page.waitForTimeout(100);
  const before = await state(page);
  await page.keyboard.press('Escape');
  await expect(page.locator('#paused')).toBeVisible();
  await expect(page.locator('#carry-on')).toBeFocused();
  await expect.poll(async () => (await state(page)).sound).toBe('suspended');
  const stopped = await state(page);
  await page.waitForTimeout(1000);
  expect(await state(page)).toMatchObject({ seconds: stopped.seconds, jets: before.jets });

  await page.keyboard.press('Escape');
  await expect(page.locator('#paused')).toBeHidden();
  await expect(page.locator('#paused-count')).toHaveText('2');
  expect((await state(page)).held).toBe(true);
  await expect(page.locator('#paused-count')).toBeHidden();
  const after = await state(page);
  expect(after).toMatchObject({ held: false, mode: 'flying', jets: before.jets });
  expect(after.x).toBeCloseTo(before.x, 5);
  await expect.poll(async () => (await state(page)).seconds).toBeGreaterThan(stopped.seconds);
});

test('a place chosen during the count is where the jet goes', async ({ page }) => {
  await fly(page);
  await page.keyboard.press('p');
  await page.click('#carry-on');
  await expect(page.locator('#paused-count')).toHaveText('2');
  const width = page.viewportSize()!.width;
  await page.mouse.move(width * 0.75, 300);
  await expect(page.locator('#paused-count')).toBeHidden();
  expect((await state(page)).x).toBeCloseTo(0.5, 1);
});

test('the words about pausing stay clear of the clock on every size of screen', async ({
  page,
}) => {
  await openGame(page);
  await fly(page);
  await page.mouse.move(500, 300);
  for (const [width, height] of [
    [1366, 768],
    [1920, 1080],
    [2560, 1440],
  ] as const) {
    await page.setViewportSize({ width, height });
    const scale = Math.min(1.5, height / 768, width / 900);
    const box = (await page.locator('#pause-hint').boundingBox())!;
    // the clock is 27 high around a line 34 down, with an outline
    expect(box.y, `${width} by ${height}`).toBeGreaterThan(51 * scale);
    expect(box.x + box.width).toBeLessThan(width);
  }
});

test('Space pauses while the mouse steers, and Space again carries on', async ({ page }) => {
  await openGame(page);
  await expect(page.locator('#pause-hint')).toBeHidden();
  await fly(page);
  await page.mouse.move(1000, 300);
  await expect(page.locator('#pause-hint')).toHaveText('Space to pause');
  await expect(page.locator('#pause-hint')).toBeVisible();
  // a mouse cannot steer and press a button, so it is not offered one
  await expect(page.locator('#pause')).toBeHidden();
  const before = await state(page);

  await page.keyboard.press('Space', { delay: 80 });
  await expect(page.locator('#paused')).toBeVisible();
  await page.waitForTimeout(700);
  await expect(page.locator('#paused')).toBeVisible();
  await expect(page.locator('#pause-hint')).toBeHidden();

  await page.keyboard.press('Space', { delay: 80 });
  await expect(page.locator('#paused')).toBeHidden();
  await expect(page.locator('#paused-count')).toHaveText('2');
  await expect(page.locator('#paused-count')).toBeHidden();
  const after = await state(page);
  expect(after).toMatchObject({ held: false, mode: 'flying', jets: before.jets });
  expect(after.x).toBeCloseTo(before.x, 5);
});

test('on the pause screen Space presses the button that is chosen', async ({ page }) => {
  await fly(page);
  await page.keyboard.press('Space');
  await expect(page.locator('#carry-on')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator('#leave')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.locator('#title')).toBeVisible();
  expect((await state(page)).held).toBe(false);
});

test('looking at another tab pauses, and the start is one press away', async ({ page }) => {
  await fly(page);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
  });
  await expect(page.locator('#paused')).toBeVisible();
  await page.click('#leave');
  await expect(page.locator('#title')).toBeVisible();
  expect(await state(page)).toMatchObject({ mode: 'title', held: false });
  await page.click('#play');
  await expect.poll(async () => (await state(page)).mode).toBe('flying');
});

test('a paused game nobody comes back to gives the booth to the next person', async ({ page }) => {
  await fly(page);
  await page.keyboard.press('Escape');
  await page.evaluate(() => {
    const { input } = window.lastSwerve as unknown as { input: { lastUsed: number } };
    input.lastUsed -= 121_000;
  });
  await expect(page.locator('#title')).toBeVisible();
  expect((await state(page)).held).toBe(false);
});

test('the pause works only in flight, and the booth controls do not undo it', async ({ page }) => {
  await openGame(page);
  await page.keyboard.press('Escape');
  await expect(page.locator('#paused')).toBeHidden();
  await fly(page);
  await page.keyboard.press('Escape');
  await page.keyboard.press('F2');
  await expect(page.locator('#staff')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#staff')).toBeHidden();
  await expect(page.locator('#paused')).toBeVisible();
  expect((await state(page)).held).toBe(true);
});

test('Start on a gamepad pauses and carries on', async ({ page }) => {
  await page.addInitScript(() => {
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false }));
    const pad = { connected: true, index: 0, id: 'test pad', axes: [0, 0], buttons };
    Object.assign(window, { pad });
    navigator.getGamepads = () => [pad as unknown as Gamepad];
  });
  const start = async () => {
    for (const pressed of [true, false]) {
      await page.evaluate((on) => {
        const { pad } = window as unknown as { pad: { buttons: { pressed: boolean }[] } };
        pad.buttons[9]!.pressed = on;
      }, pressed);
      await page.waitForTimeout(120);
    }
  };
  await fly(page);
  await start();
  await expect(page.locator('#paused')).toBeVisible();
  await start();
  await expect(page.locator('#paused')).toBeHidden();
  await expect.poll(async () => (await state(page)).held).toBe(false);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the pause button is there in flight and nowhere else', async ({ page }) => {
    await openGame(page);
    await expect(page.locator('#pause')).toBeHidden();
    await page.tap('#play');
    await page.tap('#pause');
    await expect(page.locator('#paused')).toBeVisible();
    await expect(page.locator('#pause')).toBeHidden();
    await page.tap('#carry-on');
    await expect(page.locator('#pause')).toBeVisible();
  });
});
