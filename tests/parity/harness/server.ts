import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { PARITY_ROOT } from './cdn.ts';

const OLD_APP_PATH = join(PARITY_ROOT, '../../index.html');

// INLAY_CANDIDATE_HTML lets the mutation check serve a broken copy without touching the reference.
export async function startAppServer() {
  const pages: Record<string, string> = {
    '/reference/index.html': OLD_APP_PATH,
    '/candidate/index.html': process.env.INLAY_CANDIDATE_HTML ?? OLD_APP_PATH,
  };
  const server = createServer((request, response) => {
    const file =
      pages[new URL(request.url ?? '/', 'http://localhost').pathname];
    if (!file) return void response.writeHead(404).end();
    response
      .writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      .end(readFileSync(file));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string')
    throw new Error('The test server has no port');
  return {
    origin: `http://127.0.0.1:${address.port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
