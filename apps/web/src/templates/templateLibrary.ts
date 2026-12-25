import { BUILT_IN_TEMPLATES } from '../domain/catalog.ts';
import { createId } from '../domain/project.ts';
import type { Template, TemplateId } from '../domain/types.ts';
import { readSavedTemplate, toSavedTemplate } from '../storage/legacyFormat.ts';
import {
  loadEditedBuiltInTemplates,
  loadUserTemplates,
  saveEditedBuiltInTemplates,
  saveUserTemplates,
} from '../storage/settings.ts';

export interface TemplateLibrary {
  /** Built-in Templates first, edited ones in their edited form. */
  getTemplates(): readonly Template[];
  /** Adds, or replaces the one with the same id. Returns false when the browser refuses. */
  saveTemplate(template: Template): boolean;
  /** Deletes a user Template. A Built-in Template goes back to its original. */
  removeTemplate(templateId: TemplateId): boolean;
  /** Only the user's own Templates, in the old JSON format. */
  createTemplatesFile(): Blob;
  /** Rejects when the file holds no valid Template. */
  importFile(file: File): Promise<{ importedCount: number }>;
}

// By id, because a Template made from a Sheet does not know that it replaces a Built-in one.
function isBuiltInId(templateId: TemplateId): boolean {
  return BUILT_IN_TEMPLATES.some(({ id }) => id === templateId);
}

function getTemplates(): readonly Template[] {
  const edited = loadEditedBuiltInTemplates();
  return [
    ...BUILT_IN_TEMPLATES.map(
      (builtIn) => edited.find(({ id }) => id === builtIn.id) ?? builtIn,
    ),
    ...loadUserTemplates(),
  ];
}

function saveTemplate(template: Template): boolean {
  const isBuiltIn = isBuiltInId(template.id);
  const templates = isBuiltIn
    ? [...loadEditedBuiltInTemplates()]
    : [...loadUserTemplates()];
  const index = templates.findIndex(({ id }) => id === template.id);
  if (index < 0) templates.push(template);
  else templates[index] = template;
  return isBuiltIn
    ? saveEditedBuiltInTemplates(templates)
    : saveUserTemplates(templates);
}

function removeTemplate(templateId: TemplateId): boolean {
  const isOther = ({ id }: Template) => id !== templateId;
  return isBuiltInId(templateId)
    ? saveEditedBuiltInTemplates(loadEditedBuiltInTemplates().filter(isOther))
    : saveUserTemplates(loadUserTemplates().filter(isOther));
}

function createTemplatesFile(): Blob {
  const saved = loadUserTemplates().map(toSavedTemplate);
  return new Blob([JSON.stringify(saved, null, 2)], {
    type: 'application/json',
  });
}

async function importFile(file: File): Promise<{ importedCount: number }> {
  const saved: unknown = JSON.parse(await file.text());
  const imported = (Array.isArray(saved) ? saved : []).flatMap((entry) => {
    const template = readSavedTemplate(entry);
    // A new id, so that an import never replaces a Template.
    return template
      ? [{ ...template, id: createId('t'), isBuiltIn: false }]
      : [];
  });
  if (imported.length === 0) throw new Error('No Template in this file');
  // A refused write is not reported, as before.
  saveUserTemplates([...loadUserTemplates(), ...imported]);
  return { importedCount: imported.length };
}

export function createTemplateLibrary(): TemplateLibrary {
  return {
    getTemplates,
    saveTemplate,
    removeTemplate,
    createTemplatesFile,
    importFile,
  };
}
