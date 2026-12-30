/** The five ways a busy booth could get stuck or lose a run, each played through in a browser. */
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { flyAndName, openGame } from './helpers';

interface PadWindow {
  pad: { axes: number[]; buttons: { pressed: boolean }[] };
}

/** Reads one of the game's handles by its path, such as 'input.x'. */
const value = (page: Page, path: string): Promise<unknown> =>
  page.evaluate(
    (keys) =>
      keys
        .split('.')
        .reduce<unknown>(
          (at, key) => (at as Record<string, unknown>)[key],
          (window as unknown as { lastSwerve: unknown }).lastSwerve,
        ),
    path,
  );
const number = async (page: Page, path: string): Promise<number> => Number(await value(page, path));

/** As if this long had gone by with nobody touching anything. */
const ageInput = (page: Page, ms: number) =>
  page.evaluate((by) => {
    (
      window as unknown as { lastSwerve: { input: { lastUsed: number } } }
    ).lastSwerve.input.lastUsed -= by;
  }, ms);

/** A standard gamepad the test holds, lying at `axes` when the page first sees it. */
async function plugInPad(page: Page, axes: [number, number] = [0, 0]): Promise<void> {
  await page.addInitScript((rest) => {
    const pad = {
      connected: true,
      index: 0,
      id: 'test pad',
      mapping: 'standard',
      axes: [...rest],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false })),
    };
    Object.assign(window, { pad });
    navigator.getGamepads = () => [pad as unknown as Gamepad];
  }, axes);
}

const stick = (page: Page, x: number, y: number) =>
  page.evaluate(
    (axes) => {
      (window as unknown as PadWindow).pad.axes = axes;
    },
    [x, y],
  );

const hold = (page: Page, button: number, pressed: boolean) =>
  page.evaluate(
    ([i, on]) => {
      (window as unknown as PadWindow).pad.buttons[i]!.pressed = on;
    },
    [button, pressed] as const,
  );

async function press(page: Page, button: number): Promise<void> {
  await hold(page, button, true);
  await page.waitForTimeout(120);
  await hold(page, button, false);
  await page.waitForTimeout(120);
}

/** The run flies itself from here, so no jet is lost while a test looks at something else. */
const autopilot = (page: Page) =>
  page.evaluate(() => {
    const { game, Pilot } = window.lastSwerve;
    game.autopilot = new Pilot({ delay: 0.05, shake: 0 });
  });

async function startWithPad(page: Page): Promise<void> {
  await openGame(page);
  // a few frames, so the game has seen the pad lying still
  await page.waitForTimeout(400);
  await press(page, 0);
  await expect.poll(() => value(page, 'game.mode')).toBe('flying');
}

test.describe('1. the cross on a gamepad', () => {
  test('steers the jet like the stick, and lets go like it', async ({ page }) => {
    await plugInPad(page);
    await startWithPad(page);

    await hold(page, 15, true);
    await expect.poll(() => value(page, 'input.x')).toBeGreaterThan(0.9);
    await expect.poll(() => page.evaluate(() => window.lastSwerve.game.run.u)).toBeGreaterThan(8);
    await hold(page, 15, false);
    await expect.poll(() => value(page, 'input.x')).toBe(0);

    await hold(page, 12, true);
    await expect.poll(() => value(page, 'input.y')).toBeGreaterThan(0.9);
    await hold(page, 12, false);
    await expect.poll(() => value(page, 'input.y')).toBe(0);
  });
});

test.describe('2. a gamepad left lying on the table', () => {
  test('with a drifting stick and a button held down, neither steals the jet nor keeps the booth awake', async ({
    page,
  }) => {
    // worn sticks rest off centre, further than the 0.12 that counts as pushed
    await plugInPad(page, [0.2, -0.15]);
    await openGame(page);
    await page.waitForTimeout(400);
    await page.click('#play');
    await expect.poll(() => value(page, 'game.mode')).toBe('flying');
    await autopilot(page);

    await page.mouse.move(1100, 360);
    await page.waitForTimeout(500);
    expect(await value(page, 'input.device')).toBe('pointer');
    expect(await value(page, 'input.x')).toBeGreaterThan(0.6);

    // something leans on a button: the first moment is use, holding it there is not
    await hold(page, 3, true);
    await page.waitForTimeout(300);
    const pressedAt = await number(page, 'input.lastUsed');
    await page.waitForTimeout(1000);
    expect(await value(page, 'input.lastUsed')).toBe(pressedAt);
    await hold(page, 3, false);
    await expect.poll(() => value(page, 'input.lastUsed')).toBeGreaterThan(pressedAt);

    // a real push takes over, measured from where the stick rests, and letting go centres
    await stick(page, 0.9, -0.15);
    await expect.poll(() => value(page, 'input.device')).toBe('pad');
    await expect.poll(() => value(page, 'input.x')).toBeGreaterThan(0.8);
    await stick(page, 0.2, -0.15);
    await expect.poll(() => number(page, 'input.x').then(Math.abs)).toBeLessThan(0.05);
    expect(await number(page, 'input.y').then(Math.abs)).toBeLessThan(0.05);
  });

  test('a pad first seen while its stick is pushed does not learn that as its resting place', async ({
    page,
  }) => {
    await plugInPad(page, [0.8, 0]);
    await openGame(page);
    await page.waitForTimeout(300);
    await stick(page, 0, 0);
    await page.waitForTimeout(400);
    await press(page, 0);
    await expect.poll(() => value(page, 'game.mode')).toBe('flying');
    await page.waitForTimeout(300);
    expect(await value(page, 'input.x')).toBe(0);
    await stick(page, 0.8, 0);
    await expect.poll(() => value(page, 'input.x')).toBeGreaterThan(0.8);
  });

  test('a very gentle push still counts as someone playing', async ({ page }) => {
    await plugInPad(page);
    await openGame(page);
    await page.waitForTimeout(400);
    await page.click('#play');
    await expect.poll(() => value(page, 'game.mode')).toBe('flying');
    await autopilot(page);
    await page.mouse.move(300, 360);
    expect(await value(page, 'input.device')).toBe('pointer');
    // about one hundredth a frame, far less than one frame's worth of real change
    await page.evaluate(
      () =>
        new Promise<void>((done) => {
          let x = 0;
          const push = () => {
            x += 0.01;
            (window as unknown as PadWindow).pad.axes = [x, 0];
            if (x < 0.5) requestAnimationFrame(push);
            else done();
          };
          push();
        }),
    );
    await expect.poll(() => value(page, 'input.device')).toBe('pad');
    expect(await number(page, 'input.x')).toBeGreaterThan(0.4);
  });
});

test.describe('3. the booth controls in front of players', () => {
  test('Remove takes a second press, and the first press wears off', async ({ page }) => {
    await openGame(page);
    await page.click('#play');
    await flyAndName(page, 'Ada', 6, 40);
    await page.keyboard.press('F2');
    const remove = page.locator('#staff-list li', { hasText: 'Ada' }).getByRole('button');

    await remove.click();
    await expect(remove).toHaveText('Press again to remove');
    await expect(page.locator('#staff-list')).toContainText('Ada');
    await page.waitForTimeout(4500);
    await expect(remove).toHaveText('Remove');
    await remove.click();
    await expect(page.locator('#staff-list')).toContainText('Ada');

    await remove.click();
    await expect(page.locator('#staff-list')).toContainText('No runs yet today');
  });

  test('a gamepad moves around the controls and closes them', async ({ page }) => {
    await plugInPad(page);
    await openGame(page);
    await page.waitForTimeout(400);
    await page.keyboard.press('F2');
    await expect(page.locator('#staff')).toBeVisible();

    for (let i = 0; i < 8; i++) {
      if (
        await page.locator('#close-staff').evaluate((button) => button === document.activeElement)
      )
        break;
      await press(page, 13);
    }
    await expect(page.locator('#close-staff')).toBeFocused();
    await press(page, 0);
    await expect(page.locator('#staff')).toBeHidden();
    // the press closed the controls, and did not also start a run
    expect(await value(page, 'game.mode')).toBe('title');
  });

  test('left open with nobody using it, the controls close themselves', async ({ page }) => {
    await openGame(page);
    await page.keyboard.press('F2');
    await expect(page.locator('#staff')).toBeVisible();
    await page.waitForTimeout(1500);
    await expect(page.locator('#staff')).toBeVisible();
    // as if 46 seconds had gone by without a mouse, key, finger or gamepad
    await ageInput(page, 46_000);
    await expect(page.locator('#staff')).toBeHidden({ timeout: 3000 });
    await expect.poll(() => value(page, 'game.isPaused')).toBe(false);
  });
});

/** Two monitors, and a browser that takes its time to say where they are. */
async function twoMonitors(context: BrowserContext): Promise<void> {
  await context.addInitScript(() => {
    let release = () => {};
    const ready = new Promise<void>((resolve) => (release = resolve));
    const primary = { left: 0, top: 0, availLeft: 0, availTop: 0 };
    const second = {
      left: 1920,
      top: 0,
      availLeft: 1920,
      availTop: 0,
      availWidth: 1920,
      availHeight: 1040,
    };
    Object.assign(window, {
      releaseScreens: () => release(),
      getScreenDetails: () =>
        ready.then(() => ({ screens: [primary, second], currentScreen: primary })),
      // every window, the big screen's too, writes down where it is asked to go
      moves: [] as unknown[],
      moveTo: (x: number, y: number) =>
        (window as unknown as { moves: unknown[] }).moves.push(['move', x, y]),
      resizeTo: (w: number, h: number) =>
        (window as unknown as { moves: unknown[] }).moves.push(['size', w, h]),
    });
  });
}

test.describe('4. the big screen', () => {
  test('opens on the click, before the browser has said where the monitors are, then moves', async ({
    page,
    context,
  }) => {
    await twoMonitors(context);
    await openGame(page);
    await page.keyboard.press('F2');
    const [board] = await Promise.all([
      context.waitForEvent('page', { timeout: 3000 }),
      page.click('#open-board'),
    ]);
    await board.waitForLoadState();
    await expect(board.locator('#empty')).toBeVisible();

    await page.evaluate(() => (window as unknown as { releaseScreens(): void }).releaseScreens());
    await expect
      .poll(() => board.evaluate(() => (window as unknown as { moves: unknown[] }).moves))
      .toEqual([
        ['move', 1920, 0],
        ['size', 1920, 1040],
      ]);
    await expect(page.locator('#staff-note')).toContainText('second monitor');
  });
});

test.describe('5. opening the controls during a run', () => {
  test('stands the game still and silent, and it carries on after, where it was', async ({
    page,
  }) => {
    await openGame(page);
    await page.click('#play');
    await expect.poll(() => value(page, 'game.mode')).toBe('flying');
    await autopilot(page);
    await page.mouse.move(1100, 360);
    await page.waitForTimeout(300);
    await expect.poll(() => value(page, 'sound.state')).toBe('running');
    const aimed = await number(page, 'input.x');
    const jets = await value(page, 'game.run.jets');

    await page.keyboard.press('F2');
    await expect.poll(() => value(page, 'game.isPaused')).toBe(true);
    await expect.poll(() => value(page, 'sound.state')).toBe('suspended');
    const stoppedAt = await number(page, 'game.run.seconds');
    // the staff member's mouse wanders over the controls while the run waits
    await page.mouse.move(150, 650);
    await page.mouse.move(640, 100);
    await page.waitForTimeout(1200);
    expect(await value(page, 'game.run.seconds')).toBe(stoppedAt);
    expect(await value(page, 'game.run.jets')).toBe(jets);
    expect(await value(page, 'game.mode')).toBe('flying');

    await page.click('#close-staff');
    await expect.poll(() => value(page, 'game.isPaused')).toBe(false);
    expect(await number(page, 'input.x')).toBeCloseTo(aimed, 5);
    await expect.poll(() => value(page, 'sound.state')).toBe('running');
    await expect.poll(() => value(page, 'game.run.seconds')).toBeGreaterThan(stoppedAt);
  });
});
