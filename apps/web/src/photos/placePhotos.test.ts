import { describe, expect, it } from 'vitest';
import { MAX_SHEET_COUNT } from '../domain/catalog.ts';
import { createProject, createSheet } from '../domain/project.ts';
import type { LayoutId, Project, Sheet } from '../domain/types.ts';
import { placeWithOldApp, type OldPlacing } from './oldApp.testing.ts';
import { placePhotos } from './placePhotos.ts';

const FILLS = {
  empty: () => false,
  full: () => true,
  everySecond: (index: number) => index % 2 === 0,
  lastEmpty: (index: number, count: number) => index < count - 1,
};

function createFilledSheet(
  layoutId: LayoutId,
  fill: keyof typeof FILLS,
  sheetIndex: number,
): Sheet {
  const sheet = createSheet(layoutId, 'fill');
  return {
    ...sheet,
    id: `s${sheetIndex}`,
    cells: sheet.cells.map((cell, index) => ({
      ...cell,
      photoId: FILLS[fill](index, sheet.cells.length)
        ? `old${sheetIndex}-${index}`
        : null,
      // Placing must reset some of these and keep the others.
      offsetXCellFraction: 0.1,
      offsetYCellFraction: 0.2,
      zoomRatio: 3,
      rotationDeg: 90,
      isFlippedVertically: true,
      fitMode: index % 2 ? 'fit' : 'fill',
    })),
  };
}

const toOldCell = (cell: Sheet['cells'][number]) => ({
  img: cell.photoId,
  ox: cell.offsetXCellFraction,
  oy: cell.offsetYCellFraction,
  s: cell.zoomRatio,
  rot: cell.rotationDeg,
  fx: cell.isFlippedHorizontally,
  fy: cell.isFlippedVertically,
  fit: cell.fitMode,
});

/** New Sheets get random ids, so they are numbered by their place. */
function describeSheets(
  sheets: readonly { id: string; layoutId: string; cells: unknown[] }[],
  knownIds: Set<string>,
): string {
  return JSON.stringify(
    sheets.map((sheet, index) => ({
      ...sheet,
      id: knownIds.has(sheet.id) ? sheet.id : `new${index}`,
    })),
  );
}

interface Case {
  project: Project;
  photoCount: number;
  firstCellIndex: number;
  isReplacingFirstCell: boolean;
}

const byText = (a: string, b: string) => a.localeCompare(b);

function compare({
  project,
  photoCount,
  firstCellIndex,
  isReplacingFirstCell,
}: Case): 'same' | 'oldThrew' {
  const photoIds = Array.from({ length: photoCount }, (_, i) => `p${i}`);
  const toOldSheets = (sheets: readonly Sheet[]) =>
    sheets.map((sheet) => ({ ...sheet, cells: sheet.cells.map(toOldCell) }));
  const knownIds = new Set(project.sheets.map((sheet) => sheet.id));
  const before = JSON.stringify(project);
  const old = placeWithOldApp(
    {
      sheets: toOldSheets(project.sheets),
      cur: project.currentSheetIndex,
      style: { fit: project.sheetStyle.defaultFitMode },
    } satisfies OldPlacing['P'],
    photoIds,
    firstCellIndex,
    isReplacingFirstCell,
  );
  const result = placePhotos(project, photoIds, {
    firstCellIndex,
    isReplacingFirstCell,
  });
  expect(JSON.stringify(project)).toBe(before);
  expect(describeSheets(toOldSheets(result.project.sheets), knownIds)).toBe(
    describeSheets(old.P.sheets, knownIds),
  );

  // The old app starts one fade for each placed Photo, under "sheetId:cellIndex".
  const fades = [...old.anims].map(([key, { wait }]) => [
    wait,
    old.P.sheets.findIndex((sheet) => key.startsWith(`${sheet.id}:`)),
    Number(key.split(':')[1]),
  ]);
  const placed = result.placedPhotos.map((p) => [
    p.photoId,
    result.project.sheets.findIndex((sheet) => sheet.id === p.sheetId),
    p.cellIndex,
  ]);
  expect(placed.map(String).sort(byText)).toStrictEqual(
    fades.map(String).sort(byText),
  );
  expect(result.placedPhotos.length + result.unplacedPhotoCount).toBe(
    photoCount,
  );
  expect(result.addedSheetCount).toBe(
    old.P.sheets.length - project.sheets.length,
  );
  if (old.isBroken) return 'oldThrew';
  const left = result.unplacedPhotoCount;
  const made = result.addedSheetCount;
  expect(old.toasts).toStrictEqual(
    left
      ? [
          `Reached ${MAX_SHEET_COUNT} sheets. ${left} ${left > 1 ? 'photos are' : 'photo is'} in Photos only.`,
        ]
      : made
        ? [`Added ${made} new ${made > 1 ? 'sheets' : 'sheet'}.`]
        : [],
  );
  return 'same';
}

describe('placePhotos', () => {
  it('places as the old place() does', () => {
    const layoutIds: LayoutId[] = ['one', 'h2', 'g4', 'g16'];
    const fills = Object.keys(FILLS) as (keyof typeof FILLS)[];
    const oldThrew: number[] = [];
    let caseCount = 0;
    for (const sheetCount of [1, 3, 22, 23, MAX_SHEET_COUNT]) {
      for (const layoutId of layoutIds) {
        for (const fill of fills) {
          const sheets = Array.from({ length: sheetCount }, (_, index) =>
            createFilledSheet(layoutId, fill, index),
          );
          const cellCount = sheets[0].cells.length;
          for (const currentSheetIndex of new Set([0, sheetCount - 1])) {
            const project = {
              ...createProject(),
              sheets,
              currentSheetIndex,
            };
            // The first Cells, the last ones, and past the end.
            const starts = [
              -1,
              0,
              1,
              2,
              cellCount - 1,
              cellCount,
              cellCount + 1,
            ];
            for (const first of new Set(starts)) {
              for (const isReplacingFirstCell of [false, true]) {
                for (const photoCount of [1, 2, 5, 20]) {
                  const outcome = compare({
                    project,
                    photoCount,
                    firstCellIndex: first,
                    isReplacingFirstCell,
                  });
                  if (outcome === 'oldThrew') oldThrew.push(photoCount);
                  caseCount++;
                }
              }
            }
          }
        }
      }
    }
    expect(caseCount).toBeGreaterThan(5000);
    // At the limit the old code threw at the second Photo that found no Cell.
    expect(oldThrew.length).toBeGreaterThan(0);
    expect(oldThrew).not.toContain(1);
  });

  it('counts each Photo that finds no Cell at 24 Sheets', () => {
    const sheets = Array.from({ length: MAX_SHEET_COUNT }, (_, index) =>
      createFilledSheet('one', 'full', index),
    );
    const result = placePhotos(
      { ...createProject(), sheets },
      ['a', 'b', 'c'],
      { firstCellIndex: 0, isReplacingFirstCell: false },
    );
    expect(result.unplacedPhotoCount).toBe(3);
    expect(result.addedSheetCount).toBe(0);
    expect(result.project.sheets).toStrictEqual(sheets);
  });

  it('gives a new Sheet the default Fit Mode of the Project', () => {
    const project = createProject();
    const result = placePhotos(
      {
        ...project,
        sheetStyle: { ...project.sheetStyle, defaultFitMode: 'fit' },
      },
      ['a', 'b', 'c', 'd', 'e'],
      { firstCellIndex: 0, isReplacingFirstCell: false },
    );
    expect(result.project.sheets[1].cells[3].fitMode).toBe('fit');
  });
});
