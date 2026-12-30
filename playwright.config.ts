import { defineConfig } from '@playwright/test';

// two halves of the tests can run side by side, each on a port of its own
const port = process.env.E2E_PORT ?? '4179';
const address = `http://127.0.0.1:${port}`;

/** The tests play the built game on the computer's own graphics card, one at a time. */
export default defineConfig({
  testDir: 'tests/e2e',
  workers: 1,
  timeout: 60_000,
  reporter: [['list']],
  use: {
    baseURL: address,
    viewport: { width: 1280, height: 720 },
    launchOptions: {
      executablePath: process.env.CHROME_EXE || undefined,
      args: [
        '--use-gl=angle',
        '--ignore-gpu-blocklist',
        '--mute-audio',
        ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : []),
      ],
    },
  },
  // its own address, so the tests can run while the booth is open on this computer
  webServer: {
    command: `npx vite preview --host 127.0.0.1 --port ${port} --strictPort --bypass-lock`,
    url: address,
    reuseExistingServer: false,
  },
});
