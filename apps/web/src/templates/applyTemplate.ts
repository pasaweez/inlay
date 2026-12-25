import { getLayout } from '../domain/catalog.ts';
import {
  createId,
  getCurrentSheet,
  getPhotoTransform,
  refillLayout,
} from '../domain/project.ts';
import type {
  Cell,
  FitMode,
  PhotoTransform,
  Project,
  Template,
  TemplateId,
} from '../domain/types.ts';

export function createTemplate(
  name: string,
  project: Project,
  templateId?: TemplateId,
): Template {
  const sheet = getCurrentSheet(project);
  return {
    id: templateId ?? createId('t'),
    name,
    layoutId: sheet.layoutId,
    sheetStyle: project.sheetStyle,
    adjustments: project.adjustments,
    photoTransforms: sheet.cells.map(getPhotoTransform),
    isBuiltIn: false,
    isEdited: false,
    updatedAt: new Date().toISOString(),
  };
}

export function applyTemplateToProject(
  project: Project,
  template: Template,
): Project {
  const sheet = getCurrentSheet(project);
  const layoutId = getLayout(template.layoutId).id;
  // Cells without a Photo get the Fit Mode from before the Template, as before.
  const cells = refillLayout(
    sheet.cells,
    layoutId,
    project.sheetStyle.defaultFitMode,
  );
  const sheets = [...project.sheets];
  sheets[project.currentSheetIndex] = {
    ...sheet,
    layoutId,
    cells: transformCells(
      cells,
      template.photoTransforms,
      template.sheetStyle.defaultFitMode,
    ),
  };
  return {
    ...project,
    sheets,
    sheetStyle: template.sheetStyle,
    adjustments: template.adjustments,
  };
}

function transformCells(
  cells: readonly Cell[],
  photoTransforms: readonly PhotoTransform[],
  fitMode: FitMode,
): readonly Cell[] {
  if (photoTransforms.length === 0)
    return cells.map((cell) => changeFitMode(cell, fitMode));
  return cells.map((cell, cellIndex) => ({
    ...cell,
    ...photoTransforms[cellIndex],
  }));
}

// Zoom and Offset mean something else in the other Fit Mode, so they start again.
function changeFitMode(cell: Cell, fitMode: FitMode): Cell {
  if (cell.fitMode === fitMode) return cell;
  return {
    ...cell,
    fitMode,
    zoomRatio: 1,
    offsetXCellFraction: 0,
    offsetYCellFraction: 0,
  };
}
