// Downloads the files the old app loads from a CDN, so tests replay them and do not depend on the network.
// `--update` rewrites the checksum list from index.html.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CDN_CACHE_FOLDER,
  CDN_HOSTS,
  CDN_MANIFEST_PATH,
  PARITY_ROOT,
  cacheFileName,
  readManifest,
  sha256,
  type CdnFile,
} from '../harness/cdn.ts';

async function download(url: string): Promise<Buffer> {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
      return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      if (attempt === 4) throw error;
    }
  }
}

async function urlsFromApp(): Promise<string[]> {
  const html = readFileSync(join(PARITY_ROOT, '../../index.html'), 'utf8');
  const urls = [...html.matchAll(/(?:href|src)="(https:\/\/[^"]+)"/g)]
    .map((match) => match[1])
    .filter((url) => CDN_HOSTS.includes(new URL(url).host));
  for (const sheet of urls.filter((url) => url.endsWith('.css'))) {
    const css = (await download(sheet)).toString('utf8');
    for (const match of css.matchAll(/url\(([^)]+\.woff2)\)/g))
      urls.push(new URL(match[1], sheet).href);
  }
  return [...new Set(urls)];
}

async function cache(file: CdnFile) {
  const path = join(CDN_CACHE_FOLDER, cacheFileName(file.url));
  if (existsSync(path) && sha256(readFileSync(path)) === file.sha256) return;
  const bytes = await download(file.url);
  if (sha256(bytes) !== file.sha256)
    throw new Error(`Checksum changed: ${file.url}`);
  writeFileSync(path, bytes);
}

mkdirSync(CDN_CACHE_FOLDER, { recursive: true });
if (process.argv.includes('--update')) {
  const files: CdnFile[] = [];
  for (const url of await urlsFromApp())
    files.push({ url, sha256: sha256(await download(url)) });
  writeFileSync(CDN_MANIFEST_PATH, `${JSON.stringify(files, null, 2)}\n`);
}
const files = readManifest();
await Promise.all(files.map(cache));
console.log(`CDN files ready: ${files.length}`);
