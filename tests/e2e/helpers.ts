import { expect, type Page } from '@playwright/test';

export interface Handles {
  game: {
    mode: string;
    autopilot: unknown;
    run: {
      s: number;
      stops: number;
      stopped: number;
      bandits: unknown[];
      rockets: unknown[];
      lights: number;
      jets: number;
      shield: number;
      y: number;
      u: number;
      state: string;
      lastHitAt: number;
      ship: unknown;
      missile: unknown;
      events: { type: string }[];
    };
    quality: { ratio: number };
  };
  Pilot: new (skill: { delay: number; shake: number }) => unknown;
}
declare global {
  interface Window {
    lastSwerve: Handles;
  }
}

/** `allLevels` is the switch in the booth controls that opens every level to everyone. */
export async function openGame(page: Page, { allLevels = false } = {}): Promise<string[]> {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  if (allLevels)
    await page.addInitScript(() => localStorage.setItem('last-swerve.all-levels', '1'));
  await page.goto('/#watch');
  await expect(page.locator('#title')).toBeVisible();
  return problems;
}

/** Picks a level on the start screen and flies it. */
export async function startLevel(page: Page, level: 1 | 2 | 3): Promise<void> {
  await page.click(`#levels label:nth-of-type(${level})`);
  await page.click('#play');
  await expect.poll(() => page.evaluate(() => window.lastSwerve.game.mode)).toBe('flying');
}

/** Hands the jet to a stand-in player with a steady hand. */
export const autopilot = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const { game, Pilot } = window.lastSwerve;
    game.autopilot = new Pilot({ delay: 0.05, shake: 0 });
  });

/** Ends the run at this point, the way the rules do it, without flying for a minute first. */
export async function endRun(page: Page, lights: number, seconds: number): Promise<void> {
  await page.evaluate(
    ([hits, time]) => {
      const { run } = window.lastSwerve.game;
      Object.assign(run, { lights: hits, lastHitAt: time });
      if (hits === 9) {
        Object.assign(run, { state: 'won', ship: null, missile: null, bandits: [], rockets: [] });
        run.events.push({ type: 'won' });
      } else {
        // the last jet is lost
        Object.assign(run, { jets: 0, state: 'crashed', crashedFor: 0 });
      }
    },
    [lights, seconds] as const,
  );
}

export async function flyAndName(
  page: Page,
  name: string,
  lights: number,
  seconds: number,
): Promise<void> {
  await expect.poll(() => page.evaluate(() => window.lastSwerve.game.mode)).toBe('flying');
  await page.waitForTimeout(200);
  await endRun(page, lights, seconds);
  await expect(page.locator('#naming')).toBeVisible({ timeout: 25_000 });
  await page.keyboard.type(name);
  await page.keyboard.press('Enter');
  await expect(page.locator('#result')).toBeVisible();
}
