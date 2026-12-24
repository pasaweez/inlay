import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import type { AppAdapter, HookAnswer, TestHook } from '../app-adapter.ts';

declare global {
  interface Window {
    __inlay?: TestHook;
  }
}

export const newAdapter: AppAdapter = {
  name: 'new',
  async prepare() {},
  async call<Method extends keyof TestHook>(
    page: Page,
    method: Method,
  ): Promise<HookAnswer<Method>> {
    const result = await page.evaluate(
      async (name) => (await window.__inlay?.[name]()) as unknown,
      method,
    );
    return result as HookAnswer<Method>;
  },
  // A normal browser download is the only way the new app may save.
  async captureSavedFile(page, action) {
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      action(),
    ]);
    return {
      fileName: download.suggestedFilename(),
      bytes: await readFile(await download.path()),
    };
  },
};
