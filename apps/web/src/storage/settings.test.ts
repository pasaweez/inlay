import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BUILT_IN_TEMPLATES,
  STANDARD_EDGE_ALLOWANCE,
} from '../domain/catalog.ts';
import { createMemoryStorage } from './oldApp.testing.ts';
import {
  claimDragHint,
  loadEdgeAllowance,
  loadEditedBuiltInTemplates,
  loadIsToolbarCollapsed,
  loadUserTemplates,
  saveEdgeAllowance,
  saveEditedBuiltInTemplates,
  saveIsToolbarCollapsed,
  saveUserTemplates,
} from './settings.ts';

afterEach(() => vi.unstubAllGlobals());

function useStorage(items?: Record<string, string>) {
  const storage = createMemoryStorage(items);
  vi.stubGlobal('localStorage', storage);
  return storage;
}

describe('settings', () => {
  it('keeps the Edge Allowance', () => {
    const storage = useStorage();
    expect(loadEdgeAllowance()).toStrictEqual(STANDARD_EDGE_ALLOWANCE);
    const measured = {
      sidesMm: { top: 1, right: 2, bottom: 3, left: 4 },
      isMeasured: true,
    };
    expect(saveEdgeAllowance(measured)).toBe(true);
    expect(storage.map.has('collage.printfit.v1')).toBe(true);
    expect(loadEdgeAllowance()).toStrictEqual(measured);
  });

  it('keeps the collapsed Toolbar as 1 or 0', () => {
    const storage = useStorage();
    expect(loadIsToolbarCollapsed()).toBe(false);
    saveIsToolbarCollapsed(true);
    expect(storage.map.get('collage.fold')).toBe('1');
    expect(loadIsToolbarCollapsed()).toBe(true);
    saveIsToolbarCollapsed(false);
    expect(storage.map.get('collage.fold')).toBe('0');
    expect(loadIsToolbarCollapsed()).toBe(false);
  });

  it('gives the drag hint once', () => {
    const storage = useStorage();
    expect([claimDragHint(), claimDragHint()]).toStrictEqual([true, false]);
    expect(storage.map.get('collage.coach')).toBe('1');
  });

  it('gives empty lists for a missing or broken value', () => {
    for (const text of ['x', 'null', '{}', '5']) {
      useStorage({
        'collage.templates.v1': text,
        'collage.tplover.v1': text,
      });
      expect(loadUserTemplates()).toStrictEqual([]);
      expect(loadEditedBuiltInTemplates()).toStrictEqual([]);
    }
  });

  it('marks an edited Built-in Template, and keeps it under its id', () => {
    const storage = useStorage();
    const edited = { ...BUILT_IN_TEMPLATES[0], name: 'Mine' };
    expect(saveEditedBuiltInTemplates([edited])).toBe(true);
    expect(
      Object.keys(JSON.parse(storage.map.get('collage.tplover.v1')!) as object),
    ).toStrictEqual(['print4']);
    expect(loadEditedBuiltInTemplates()).toStrictEqual([
      { ...edited, isEdited: true },
    ]);
  });

  it('answers when the browser refuses', () => {
    const refuse = () => {
      throw new Error('refused');
    };
    vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse });
    expect(saveEdgeAllowance(STANDARD_EDGE_ALLOWANCE)).toBe(false);
    expect(saveUserTemplates([])).toBe(false);
    expect(saveEditedBuiltInTemplates([])).toBe(false);
    expect(() => saveIsToolbarCollapsed(true)).not.toThrow();
    expect(loadIsToolbarCollapsed()).toBe(false);
    expect(claimDragHint()).toBe(false);
    expect(loadUserTemplates()).toStrictEqual([]);
    expect(loadEdgeAllowance()).toStrictEqual(STANDARD_EDGE_ALLOWANCE);
  });

  it('gives no drag hint when it cannot remember it', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('full');
      },
    });
    expect(claimDragHint()).toBe(false);
  });
});
