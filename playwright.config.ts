import { defineConfig } from '@playwright/test';

/** The tests play the built game on the computer's own graphics card, one at a time. */
export default defineConfig({
  testDir: 'tests/e2e',
  workers: 1,
  timeout: 60_000,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4179',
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
    command: 'npx vite preview --host 127.0.0.1 --port 4179 --strictPort --bypass-lock',
    url: 'http://127.0.0.1:4179',
    reuseExistingServer: false,
  },
});
