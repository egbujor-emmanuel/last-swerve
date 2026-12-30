import { expect, type Page } from '@playwright/test';

export interface Handles {
  game: {
    mode: string;
    autopilot: unknown;
    run: {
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

export async function openGame(page: Page): Promise<string[]> {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  await page.goto('/#watch');
  await expect(page.locator('#title')).toBeVisible();
  return problems;
}

/** Ends the run at this point, the way the rules do it, without flying for a minute first. */
export async function endRun(page: Page, lights: number, seconds: number): Promise<void> {
  await page.evaluate(
    ([hits, time]) => {
      const { run } = window.lastSwerve.game;
      Object.assign(run, { lights: hits, lastHitAt: time });
      if (hits === 9) {
        Object.assign(run, { state: 'won', ship: null, missile: null });
        run.events.push({ type: 'won' });
      } else {
        // the last jet goes into the water
        Object.assign(run, { jets: 1, shield: 0, y: 1 });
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
