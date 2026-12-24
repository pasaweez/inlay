import type { AppAdapter } from './app-adapter.ts';
import { newAdapter } from './new/new-adapter.ts';
import { oldAdapter } from './old/old-adapter.ts';

export type Role = 'reference' | 'candidate';

export interface Target {
  adapter: AppAdapter;
  url: string;
}

/** The reference is always the old app. The candidate is the new app when INLAY_NEW_URL is set. */
export function targetFor(role: Role, serverOrigin: string): Target {
  const newUrl = process.env.INLAY_NEW_URL;
  if (role === 'candidate' && newUrl) {
    const url = new URL(newUrl);
    url.searchParams.set('test', '');
    return { adapter: newAdapter, url: url.href };
  }
  return {
    adapter: oldAdapter,
    url: `${serverOrigin}/${role}/index.html?test`,
  };
}
