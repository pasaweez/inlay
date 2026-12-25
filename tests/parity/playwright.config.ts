import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import { candidateMode } from './harness/candidate-mode.ts';

process.env.PLAYWRIGHT_BROWSERS_PATH ??= join(import.meta.dirname, 'browsers');

const mode = candidateMode();

// Firefox on macOS cannot create a profile folder in every home folder, and does not start when this one
// is missing.
const browserHome = join(import.meta.dirname, 'browser-home');
if (process.platform === 'darwin') mkdirSync(browserHome, { recursive: true });
const firefoxEnvironment =
  process.platform === 'darwin'
    ? {
        ...(process.env as Record<string, string>),
        CFFIXED_USER_HOME: browserHome,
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
  tag: `@candidate-${mode}`,
  reporter: [
    ['list'],
    [
      'html',
      {
        open: 'never',
        outputFolder: 'playwright-report',
        title: `Inlay parity, candidate: ${mode} app`,
      },
    ],
  ],
  use: { actionTimeout: 20_000 },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        // Chromium on Linux picks color or grey text edges for each layer, and picked differently for
        // the title of the two apps. Grey for both, so that the shapes of the letters are compared.
        launchOptions: { args: ['--disable-lcd-text'] },
      },
    },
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
