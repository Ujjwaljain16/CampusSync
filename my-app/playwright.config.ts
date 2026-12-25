import { defineConfig } from '@playwright/test';

/** Drives the real app on the demo backend (scripts/demo), in the Chrome that is already installed. */
export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  expect: { timeout: 20_000 },
  // the tests share one in-memory backend
  workers: 1,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: 'http://localhost:3100', channel: 'chrome', actionTimeout: 15_000, trace: 'retain-on-failure' },
  webServer: { command: 'npm run demo', url: 'http://127.0.0.1:54399/demo/ready', reuseExistingServer: !process.env.CI, timeout: 180_000 },
});
