// Opens the built game in a real browser with the real graphics card. Shared by the scripts.
import { chromium } from '@playwright/test';
import { preview } from 'vite';

export async function openGame({
  width = 1366,
  height = 768,
  page: path = '#watch',
  clock = null,
  day = null,
  allLevels = false,
  ...context
} = {}) {
  const server = await preview({ preview: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
  const { port } = server.httpServer.address();
  const base = `http://127.0.0.1:${port}/`;
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_EXE || undefined,
    args: [
      '--use-gl=angle',
      '--ignore-gpu-blocklist',
      '--mute-audio',
      '--autoplay-policy=no-user-gesture-required',
      ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : []),
    ],
  });
  const ctx = await browser.newContext({
    viewport: { width, height },
    serviceWorkers: 'block',
    ...context,
  });
  const problems = [];
  const listen = (page) => {
    page.on('pageerror', (error) => problems.push(error.message));
    page.on(
      'console',
      (m) => ['error', 'warning'].includes(m.type()) && problems.push(m.text().slice(0, 300)),
    );
  };
  // a film moves time itself, and can choose the day, which chooses the canyon
  if (day) await ctx.clock.setFixedTime(new Date(day));
  if (clock) await ctx.addInitScript({ path: clock });
  if (allLevels) await ctx.addInitScript(() => localStorage.setItem('last-swerve.all-levels', '1'));
  const page = await ctx.newPage();
  listen(page);
  await page.goto(base + path);
  if (path.startsWith('#'))
    await page.waitForSelector('#title:not([hidden])', { state: clock ? 'attached' : 'visible' });
  return {
    page,
    base,
    problems,
    context: ctx,
    listen,
    close: async () => {
      await browser.close();
      await new Promise((done) => server.httpServer.close(done));
    },
  };
}
