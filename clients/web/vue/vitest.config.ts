import { fileURLToPath } from 'node:url';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

// A real Chromium, headless: a click, a key and a focus move are the browser's own.
export default defineConfig({
  // The core package is read from its sources, so the tests need no build of it.
  resolve: {
    alias: {
      '@nomercy-entertainment/rune': fileURLToPath(new URL('../core/src/index.ts', import.meta.url)),
    },
  },
  test: {
    include: ['test/**/*.test.ts'],
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: 'chromium' }],
    },
  },
});
