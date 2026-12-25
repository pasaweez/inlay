import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BrowserContext } from '@playwright/test';
import {
  CDN_CACHE_FOLDER,
  CDN_HOSTS,
  cacheFileName,
  contentTypeOf,
  readManifest,
} from './cdn.ts';

// Ids come from Math.random. The load counter keeps a reload from making the same ids again.
function seedRandom() {
  let loads = 0;
  try {
    loads = Number(sessionStorage.getItem('parity.loads') ?? 0) + 1;
    sessionStorage.setItem('parity.loads', String(loads));
  } catch {
    // about:blank has no storage.
  }
  let seed = 1234 + loads * 7919;
  Math.random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** Serves CDN files from disk and blocks every other address, so no test depends on the network. */
export async function isolateContext(
  context: BrowserContext,
  appOrigin: string,
  blockedUrls: string[],
) {
  const cdnFiles = new Set(readManifest().map((file) => file.url));
  await context.route(
    (url) => url.protocol.startsWith('http') && url.origin !== appOrigin,
    async (route) => {
      const url = route.request().url();
      if (CDN_HOSTS.includes(new URL(url).host) && cdnFiles.has(url))
        return route.fulfill({
          body: readFileSync(join(CDN_CACHE_FOLDER, cacheFileName(url))),
          headers: {
            'content-type': contentTypeOf(url),
            'access-control-allow-origin': '*',
          },
        });
      blockedUrls.push(url);
      return route.abort();
    },
  );
  await context.addInitScript(seedRandom);
}
