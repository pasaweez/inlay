import type { AppAdapter } from './app-adapter.ts';
import { candidateMode } from './candidate-mode.ts';
import { newAdapter } from './new/new-adapter.ts';
import { oldAdapter } from './old/old-adapter.ts';

export type Role = 'reference' | 'candidate';

export interface Target {
  adapter: AppAdapter;
  url: string;
}

/** The reference is always the old app. INLAY_CANDIDATE says which app the candidate is. */
export function targetFor(role: Role, serverOrigin: string): Target {
  if (role === 'candidate' && candidateMode() === 'new') {
    const url = new URL(process.env.INLAY_NEW_URL!);
    url.searchParams.set('test', '');
    return { adapter: newAdapter, url: url.href };
  }
  return {
    adapter: oldAdapter,
    url: `${serverOrigin}/${role}/index.html?test`,
  };
}
