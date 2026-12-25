import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createProject } from '../domain/project.ts';
import {
  createMemoryStorage,
  createOldStorageApp,
  type OldStorageApp,
} from '../storage/oldApp.testing.ts';
import { createTemplate } from './applyTemplate.ts';
import {
  createTemplateLibrary,
  type TemplateLibrary,
} from './templateLibrary.ts';

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-01-02T03:04:05Z') });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Both apps make the same ids when both count from the same start. */
function restartIds(): void {
  let next = 0;
  vi.spyOn(Math, 'random').mockImplementation(() => (next += 0.001));
}

function setUp() {
  const storage = createMemoryStorage();
  vi.stubGlobal('localStorage', storage);
  const old = createOldStorageApp();
  return { old, storage, library: createTemplateLibrary() };
}

const summarize = (templates: readonly Record<string, unknown>[]) =>
  templates.map(({ id, name }) => [id, name]);
const listOld = (old: OldStorageApp) => summarize(old.allT());
const listNew = (library: TemplateLibrary) =>
  summarize(library.getTemplates().map((t) => ({ ...t })));

describe('templateLibrary', () => {
  it('stores the same text as the old app: add, edit a Built-in one, rename, remove', () => {
    const { old, storage, library } = setUp();
    const expectSame = () => {
      for (const key of ['collage.templates.v1', 'collage.tplover.v1'])
        expect(storage.map.get(key)).toBe(old.localStorage.map.get(key));
      expect(listNew(library)).toStrictEqual(listOld(old));
    };
    old.P = { ...old.P };
    const project = createProject();
    restartIds();
    const oldFirst = old.tplFromSheet('One');
    const oldSecond = old.tplFromSheet('Two');
    restartIds();
    const first = createTemplate('One', project);
    const second = createTemplate('Two', project);
    // The Sheet ids of the two Projects differ, but a Template has none.
    old.putT(oldFirst);
    old.putT(oldSecond);
    expect(library.saveTemplate(first)).toBe(true);
    expect(library.saveTemplate(second)).toBe(true);
    expectSame();

    old.putT(old.tplFromSheet('Brother Glossy', 'print4'));
    library.saveTemplate(createTemplate('Brother Glossy', project, 'print4'));
    expectSame();
    expect(library.getTemplates()[0]).toMatchObject({
      isBuiltIn: true,
      isEdited: true,
    });

    old.putT({ ...oldFirst, name: 'Renamed' });
    library.saveTemplate({ ...first, name: 'Renamed' });
    expectSame();

    old.dropT(old.allT()[0]);
    expect(library.removeTemplate('print4')).toBe(true);
    old.dropT(oldSecond);
    library.removeTemplate(second.id);
    expectSame();
    expect(library.getTemplates()[0].isEdited).toBe(false);
  });

  it('exports the file of the old app, which both apps import', async () => {
    const { old, storage, library } = setUp();
    restartIds();
    const oldTemplate = old.tplFromSheet('One');
    old.putT(oldTemplate);
    const project = createProject();
    restartIds();
    library.saveTemplate(createTemplate('One', project));
    const file = library.createTemplatesFile();
    expect(file.type).toBe('application/json');
    const text = await file.text();
    expect(text).toBe(await old.exportFile().text());

    await old.importFile(text);
    const oldIds = old.loadT().map((t) => t.id);
    storage.map.clear();
    vi.restoreAllMocks();
    expect(await library.importFile(new File([text], 'x.json'))).toStrictEqual({
      importedCount: 1,
    });
    expect(oldIds).toHaveLength(2);
    expect(library.getTemplates().at(-1)!.id).not.toBe(oldTemplate.id);
  });

  const FILE = JSON.stringify([
    null,
    { name: 3, layoutId: 'g4' },
    { name: 'no layout' },
    { name: 'kept', layoutId: 'h2', style: { pad: 1, size: 'nope' } },
    {
      id: 'print4',
      builtin: true,
      name: 'also kept',
      layoutId: 'one',
      adj: { black: 3 },
      updatedAt: '2020-01-01',
    },
  ]);

  it('imports what the old app imports', async () => {
    const { old, library, storage } = setUp();
    restartIds();
    await old.importFile(FILE);
    restartIds();
    expect(await library.importFile(new File([FILE], 'x.json'))).toStrictEqual({
      importedCount: 2,
    });
    expect(old.toasts).toStrictEqual(['Imported 2 templates']);
    const stored = JSON.parse(
      storage.map.get('collage.templates.v1')!,
    ) as Record<string, unknown>[];
    const expected = old.loadT();
    expect(
      stored.map((t) => [t.id, t.name, t.style, t.layoutId]),
    ).toStrictEqual(expected.map((t) => [t.id, t.name, t.style, t.layoutId]));
    expect(stored[1].updatedAt).toBe('2020-01-01');
  });

  it.each(['x', '{}', '[]', '[{"name":"n"}]'])(
    'rejects the file %s, as the old app does',
    async (text) => {
      const { old, library, storage } = setUp();
      await old.importFile(text);
      expect(old.toasts).toStrictEqual(["That file isn't a template."]);
      await expect(
        library.importFile(new File([text], 'x.json')),
      ).rejects.toThrow();
      expect(storage.map.size).toBe(0);
    },
  );

  it('reports an import also when the browser refuses the write, as before', async () => {
    const { library } = setUp();
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('full');
      },
    });
    expect(await library.importFile(new File([FILE], 'x.json'))).toStrictEqual({
      importedCount: 2,
    });
    expect(library.saveTemplate(createTemplate('n', createProject()))).toBe(
      false,
    );
  });
});
