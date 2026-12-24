import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

process.env.PLAYWRIGHT_BROWSERS_PATH ??= join(import.meta.dirname, 'browsers');

// Firefox on macOS cannot create a profile folder in every home folder.
const firefoxEnvironment =
  process.platform === 'darwin'
    ? {
        ...(process.env as Record<string, string>),
        CFFIXED_USER_HOME: join(import.meta.dirname, 'browser-home'),
      }
    : undefined;

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  workers: 4,
  retries: 0,
  forbidOnly: Boolean(process.env.CI),
  timeout: 180_000,
  expect: { timeout: 10_000 },
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report' }],
  ],
  use: { actionTimeout: 20_000 },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    {
      name: 'firefox',
      grep: /@cross-browser/,
      use: {
        browserName: 'firefox',
        launchOptions: { env: firefoxEnvironment },
      },
    },
    { name: 'webkit', grep: /@cross-browser/, use: { browserName: 'webkit' } },
  ],
});
