import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    coverage: {
      include: ['src/core/**'],
      reporter: ['text-summary', 'text'],
      thresholds: { lines: 90, functions: 90 },
    },
  },
});
