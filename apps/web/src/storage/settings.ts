import { BUILT_IN_TEMPLATES } from '../domain/catalog.ts';
import type { EdgeAllowance, Template } from '../domain/types.ts';
import {
  readSavedEdgeAllowance,
  readSavedTemplate,
  toSavedEdgeAllowance,
  toSavedTemplate,
} from './legacyFormat.ts';

const USER_TEMPLATES_KEY = 'collage.templates.v1';
const EDITED_TEMPLATES_KEY = 'collage.tplover.v1';
const EDGE_ALLOWANCE_KEY = 'collage.printfit.v1';
const TOOLBAR_COLLAPSED_KEY = 'collage.fold';
const DRAG_HINT_KEY = 'collage.coach';

// A browser can refuse localStorage at any call, also at a read.
function readItem(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeItem(key: string, text: string): boolean {
  try {
    localStorage.setItem(key, text);
    return true;
  } catch {
    return false;
  }
}

/** null when there is no value or it is not JSON. */
function readJsonItem(key: string): unknown {
  try {
    return JSON.parse(readItem(key) ?? 'null');
  } catch {
    return null;
  }
}

export function loadEdgeAllowance(): EdgeAllowance {
  return readSavedEdgeAllowance(readJsonItem(EDGE_ALLOWANCE_KEY));
}
export function saveEdgeAllowance(edgeAllowance: EdgeAllowance): boolean {
  const saved = toSavedEdgeAllowance(edgeAllowance, new Date());
  return writeItem(EDGE_ALLOWANCE_KEY, JSON.stringify(saved));
}
export function loadIsToolbarCollapsed(): boolean {
  return readItem(TOOLBAR_COLLAPSED_KEY) === '1';
}
export function saveIsToolbarCollapsed(isCollapsed: boolean): void {
  writeItem(TOOLBAR_COLLAPSED_KEY, isCollapsed ? '1' : '0');
}
/** True only the first time in this browser. */
export function claimDragHint(): boolean {
  // Without a write the hint would show each time, so then it never shows.
  return !readItem(DRAG_HINT_KEY) && writeItem(DRAG_HINT_KEY, '1');
}
export function loadUserTemplates(): readonly Template[] {
  const saved = readJsonItem(USER_TEMPLATES_KEY);
  if (!Array.isArray(saved)) return [];
  return saved.flatMap((entry) => {
    const template = readSavedTemplate(entry);
    return template ? [{ ...template, isBuiltIn: false }] : [];
  });
}
export function saveUserTemplates(templates: readonly Template[]): boolean {
  const saved = templates.map(toSavedTemplate);
  return writeItem(USER_TEMPLATES_KEY, JSON.stringify(saved));
}
// Built-in Templates can be edited too: an edited copy is kept under the same id,
// and "Reset to default" removes it, which brings the original back.
export function loadEditedBuiltInTemplates(): readonly Template[] {
  const saved = (readJsonItem(EDITED_TEMPLATES_KEY) ?? {}) as Record<
    string,
    unknown
  >;
  return BUILT_IN_TEMPLATES.flatMap(({ id }) => {
    const template = saved[id] ? readSavedTemplate(saved[id]) : null;
    return template
      ? [{ ...template, id, isBuiltIn: true, isEdited: true }]
      : [];
  });
}
export function saveEditedBuiltInTemplates(
  templates: readonly Template[],
): boolean {
  const saved = Object.fromEntries(
    templates.map((template) => [
      template.id,
      toSavedTemplate({ ...template, isBuiltIn: true }),
    ]),
  );
  return writeItem(EDITED_TEMPLATES_KEY, JSON.stringify(saved));
}
