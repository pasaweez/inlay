import {
  test as base,
  expect,
  type Browser,
  type BrowserContext,
  type Page,
} from '@playwright/test';
import { isolateContext } from './browser-setup.ts';
import { InlayApp } from './inlay-app.ts';
import { watchKnownDifferences } from './known-differences.ts';
import { LANDSCAPE } from './photos.ts';
import { startAppServer } from './server.ts';
import { targetFor, type Role } from './targets.ts';

export const DESKTOP = { width: 1440, height: 900 };
export const PHONE = { width: 390, height: 844 };

export interface OpenOptions {
  viewport?: { width: number; height: number };
  colorScheme?: 'light' | 'dark';
  hasTouch?: boolean;
  deviceScaleFactor?: number;
  /** Tests run with reduced motion unless the animation is part of what they check. */
  motion?: 'reduce' | 'no-preference';
  /** Only for a bug test whose bug makes the page throw. */
  allowPageErrors?: boolean;
  /** Runs before the app loads, for stubs and stored data. */
  prepare?: (page: Page) => Promise<unknown>;
}

interface OpenedApp {
  app: InlayApp;
  context: BrowserContext;
  pageErrors: string[];
  allowPageErrors: boolean;
  blockedUrls: string[];
}

async function openInlay(
  browser: Browser,
  serverOrigin: string,
  role: Role,
  options: OpenOptions,
): Promise<OpenedApp> {
  const target = targetFor(role, serverOrigin);
  const context = await browser.newContext({
    viewport: options.viewport ?? DESKTOP,
    colorScheme: options.colorScheme ?? 'light',
    hasTouch: options.hasTouch ?? false,
    deviceScaleFactor: options.deviceScaleFactor ?? 1,
    reducedMotion: options.motion ?? 'reduce',
    timezoneId: 'UTC',
    locale: 'en-US',
    serviceWorkers: 'block',
    acceptDownloads: true,
  });
  const blockedUrls: string[] = [];
  const pageErrors: string[] = [];
  await isolateContext(context, new URL(target.url).origin, blockedUrls);
  const page = await context.newPage();
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await target.adapter.prepare(page);
  await options.prepare?.(page);
  const app = new InlayApp(page, target);
  await app.load();
  return {
    app,
    context,
    pageErrors,
    blockedUrls,
    allowPageErrors: options.allowPageErrors ?? false,
  };
}

interface TestFixtures {
  openApp: (role?: Role, options?: OpenOptions) => Promise<InlayApp>;
  knownDifferences: void;
}

interface WorkerFixtures {
  serverOrigin: string;
  warmedUp: void;
}

export const test = base.extend<TestFixtures, WorkerFixtures>({
  serverOrigin: [
    // Playwright requires the destructuring pattern, even with nothing to take.
    // oxlint-disable-next-line no-empty-pattern
    async ({}, use) => {
      const server = await startAppServer();
      await use(server.origin);
      await server.close();
    },
    { scope: 'worker' },
  ],
  // WebKit draws slightly different pixels in the first context of a process that exports.
  warmedUp: [
    async ({ browser, browserName, serverOrigin }, use) => {
      if (browserName === 'webkit') {
        const { app, context } = await openInlay(
          browser,
          serverOrigin,
          'reference',
          {},
        );
        await app.addPhotos([LANDSCAPE]);
        await app.exportImage();
        await context.close();
      }
      await use();
    },
    { scope: 'worker', auto: true },
  ],
  knownDifferences: [
    // oxlint-disable-next-line no-empty-pattern
    async ({}, use) => {
      const check = watchKnownDifferences();
      await use();
      check();
    },
    { auto: true },
  ],
  openApp: async ({ browser, serverOrigin }, use) => {
    const opened: OpenedApp[] = [];
    await use(async (role = 'candidate', options = {}) => {
      const next = await openInlay(browser, serverOrigin, role, options);
      opened.push(next);
      return next.app;
    });
    for (const {
      context,
      pageErrors,
      blockedUrls,
      allowPageErrors,
    } of opened) {
      await context.close();
      if (!allowPageErrors)
        expect.soft(pageErrors, 'errors thrown by the page').toEqual([]);
      expect.soft(blockedUrls, 'requests to other sites').toEqual([]);
    }
  },
});

export { expect };
