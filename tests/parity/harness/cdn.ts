import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const PARITY_ROOT = join(import.meta.dirname, '..');
export const CDN_CACHE_FOLDER = join(PARITY_ROOT, 'cdn-cache');
export const CDN_MANIFEST_PATH = join(PARITY_ROOT, 'cdn-files.json');
export const CDN_HOSTS = [
  'cdn.jsdelivr.net',
  'unpkg.com',
  'cdnjs.cloudflare.com',
];

export interface CdnFile {
  url: string;
  sha256: string;
}

export const sha256 = (bytes: Buffer) =>
  createHash('sha256').update(bytes).digest('hex');
export const cacheFileName = (url: string) => sha256(Buffer.from(url));

export function readManifest(): CdnFile[] {
  return JSON.parse(readFileSync(CDN_MANIFEST_PATH, 'utf8')) as CdnFile[];
}

export function contentTypeOf(url: string) {
  if (url.endsWith('.css')) return 'text/css; charset=utf-8';
  if (url.endsWith('.woff2')) return 'font/woff2';
  return 'text/javascript; charset=utf-8';
}
