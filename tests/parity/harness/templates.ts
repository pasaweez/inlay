import type { InlayApp } from './inlay-app.ts';

export async function openTemplates(app: InlayApp) {
  await app.chooseMenuItem('Templates');
  return app.dialog('Templates');
}

export async function saveTemplate(app: InlayApp, name: string) {
  const dialog = app.dialog('Templates');
  await dialog.getByRole('textbox', { name: 'Template name' }).fill(name);
  await app.button('Save', dialog).click();
}

export async function chooseTemplateAction(
  app: InlayApp,
  template: string,
  action: string,
) {
  await app.chooseMenuItem(action, app.button(`More for ${template}`));
}

/** The Use button of a template sits next to its More button. */
export async function useTemplate(app: InlayApp, template: string) {
  const row = app
    .dialog('Templates')
    .locator('div')
    .filter({ has: app.button(`More for ${template}`) })
    .last();
  await app.button('Use', row).click();
}

export async function importTemplates(
  app: InlayApp,
  contents: Buffer | string,
  fileName = 'templates.json',
) {
  const file = {
    name: fileName,
    mimeType: 'application/json',
    buffer: Buffer.from(contents),
  };
  await app.chooseFiles(app.button('Import', app.dialog('Templates')), [file]);
}

export function exportTemplates(app: InlayApp) {
  return app.captureSavedFile(() =>
    app.button('Export', app.dialog('Templates')).click(),
  );
}
