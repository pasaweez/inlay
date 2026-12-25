import { readFileSync } from 'node:fs';

export const OLD_APP_SOURCE = readFileSync(
  new URL('../../../../index.html', import.meta.url),
  'utf8',
);
