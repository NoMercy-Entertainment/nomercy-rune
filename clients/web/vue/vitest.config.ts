import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

// A real Chromium, headless: a click, a key and a focus move are the browser's own.
export default defineConfig({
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
