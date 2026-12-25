import { afterEach, describe, expect, it, vi } from 'vitest';
import { BUILT_IN_TEMPLATES, LAYOUTS } from '../domain/catalog.ts';
import { createProject, createSheet } from '../domain/project.ts';
import type { Project } from '../domain/types.ts';
import {
  readSavedProject,
  readSavedTemplate,
  toSavedProject,
  toSavedTemplate,
} from '../storage/legacyFormat.ts';
import { createOldStorageApp } from '../storage/oldApp.testing.ts';
import { applyTemplateToProject, createTemplate } from './applyTemplate.ts';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** A Project with Photos in every second Cell and a Photo Transform in each. */
function createBusyProject(layoutId: (typeof LAYOUTS)[number]['id']): Project {
  const sheet = createSheet(layoutId, 'fill');
  return {
    ...createProject(),
    sheets: [
      createSheet('g4', 'fill'),
      {
        ...sheet,
        cells: sheet.cells.map((cell, index) => ({
          ...cell,
          photoId: index % 2 ? null : `photo${index}`,
          offsetXCellFraction: 0.1,
          offsetYCellFraction: -0.1,
          zoomRatio: 1 + index / 10,
          rotationDeg: 90 as const,
          isFlippedHorizontally: true,
          fitMode: index % 3 ? ('fit' as const) : ('fill' as const),
        })),
      },
    ],
    currentSheetIndex: 1,
  };
}

const transform = { ox: 0.3, oy: 0.2, s: 4, rot: 180, fx: 0, fy: 1 };
const HAND_MADE: unknown[] = [
  { name: 'bare', layoutId: 'g6' },
  { name: 'empty', layoutId: 'g9', cells: [], style: { fit: 'fit' } },
  {
    name: 'short',
    layoutId: 'g12',
    cells: [transform, {}],
    style: { fit: 'fit' },
  },
  {
    name: 'long',
    layoutId: 'one',
    cells: [{ fit: 'fit' }, transform],
    adj: { black: 5 },
    style: { pad: 2 },
  },
];

function expectSameAsOld(project: Project, saved: unknown): void {
  const old = createOldStorageApp();
  old.P = structuredClone(toSavedProject(project)) as Record<string, unknown>;
  old.applyT(structuredClone(saved));
  const applied = applyTemplateToProject(project, readSavedTemplate(saved)!);
  const { version, ...written } = toSavedProject(applied) as {
    version: number;
  };
  const { version: _, ...expected } = old.P;
  expect(version).toBe(4);
  expect(JSON.stringify(written)).toBe(JSON.stringify(expected));
}

describe('applyTemplateToProject', () => {
  const builtIns = BUILT_IN_TEMPLATES.map(toSavedTemplate);

  it('does what the old applyT() does, from each Layout to each Layout', () => {
    for (const from of LAYOUTS) {
      for (const to of LAYOUTS) {
        const sheetMade = createTemplate('t', createBusyProject(to.id));
        for (const saved of [...builtIns, ...HAND_MADE]) {
          expectSameAsOld(createBusyProject(from.id), saved);
        }
        expectSameAsOld(createBusyProject(from.id), toSavedTemplate(sheetMade));
      }
    }
  });

  it('gives an empty Cell the Fit Mode from before the Template', () => {
    const project = createProject();
    const template = readSavedTemplate({
      name: 'n',
      layoutId: 'g6',
      style: { fit: 'fit' },
      cells: [{}],
    })!;
    const [sheet] = applyTemplateToProject(project, template).sheets;
    expect(sheet.cells.map((cell) => cell.fitMode)).toStrictEqual([
      'fill',
      'fill',
      'fill',
      'fill',
      'fill',
      'fill',
    ]);
  });
});

describe('createTemplate', () => {
  it('makes the same text as the old tplFromSheet()', () => {
    vi.useFakeTimers({ now: new Date('2026-01-02T03:04:05Z') });
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    for (const layout of LAYOUTS) {
      const project = createBusyProject(layout.id);
      const old = createOldStorageApp();
      old.P = structuredClone(toSavedProject(project)) as Record<
        string,
        unknown
      >;
      expect(
        JSON.stringify(toSavedTemplate(createTemplate('A', project))),
      ).toBe(JSON.stringify(old.tplFromSheet('A')));
      expect(createTemplate('A', project, 'print4').id).toBe('print4');
    }
  });

  it('is read back as it was made', () => {
    const template = createTemplate(
      'A',
      readSavedProject(toSavedProject(createBusyProject('g9')))!,
    );
    expect(readSavedTemplate(toSavedTemplate(template))).toStrictEqual(
      template,
    );
  });

  it('refuses a name that is not text, and an unknown Layout', () => {
    for (const saved of [
      null,
      1,
      { name: 1, layoutId: 'g4' },
      { name: 'n', layoutId: 'x' },
    ])
      expect(readSavedTemplate(saved)).toBeNull();
  });
});
