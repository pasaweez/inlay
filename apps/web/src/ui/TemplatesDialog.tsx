import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import type { Template } from '../domain/types.ts';
import { useEditor } from '../editor/useEditor.ts';
import { saveFile } from '../export/saveFile.ts';
import { Dialog } from './Dialog.tsx';
import {
  CANNOT_SAVE_TEMPLATE_MESSAGE,
  getTemplateMenuItems,
} from './menuItems.ts';
import { closeDialog, openMenu } from './openLayers.ts';
import { moveInputToRect } from './photoPicker.ts';
import { Button } from './shadcn/button.tsx';
import { Input } from './shadcn/input.tsx';
import { TemplateRow } from './TemplateRow.tsx';
import { showToast } from './Toast.tsx';

const NOTE_CLASS = 'mt-2.5 text-[13px] text-ink-muted';

function SaveTemplateForm({ onSaved }: { onSaved: () => void }) {
  const { actions } = useEditor();
  const inputRef = useRef<HTMLInputElement>(null);
  const save = (event: FormEvent) => {
    event.preventDefault();
    const input = inputRef.current!;
    const name = input.value.trim();
    if (!name) return input.focus();
    if (!actions.saveTemplateFromSheet(name))
      return showToast(CANNOT_SAVE_TEMPLATE_MESSAGE);
    input.value = '';
    onSaved();
    showToast('Template saved');
  };
  return (
    <form className="flex gap-2" onSubmit={save}>
      <Input
        ref={inputRef}
        placeholder="Template name"
        maxLength={40}
        aria-label="Template name"
      />
      <Button variant="solid" type="submit" className="flex-none">
        Save
      </Button>
    </form>
  );
}

function TemplateList({
  templates,
  onChanged,
}: {
  templates: readonly Template[];
  onChanged: () => void;
}) {
  const editor = useEditor();
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const rename = (template: Template, newName: string | null) => {
    setRenamingId(null);
    if (!newName || newName === template.name) return;
    const renamed = {
      ...template,
      name: newName,
      updatedAt: new Date().toISOString(),
    };
    if (editor.templateLibrary.saveTemplate(renamed))
      showToast('Template renamed');
    else showToast(CANNOT_SAVE_TEMPLATE_MESSAGE);
    onChanged();
  };
  return (
    <div className="mt-1.5">
      {templates.map((template) => (
        <TemplateRow
          key={template.id}
          template={template}
          isRenaming={template.id === renamingId}
          onRenameEnd={(newName) => rename(template, newName)}
          onUse={() => {
            editor.actions.applyTemplate(template);
            closeDialog('templates');
          }}
          onMore={(anchor) =>
            openMenu(
              anchor,
              getTemplateMenuItems(editor, template, {
                onRename: () => setRenamingId(template.id),
                onChanged,
              }),
            )
          }
        />
      ))}
    </div>
  );
}

function TransferButtons({ onImported }: { onImported: () => void }) {
  const { templateLibrary } = useEditor();
  const inputRef = useRef<HTMLInputElement>(null);
  const importFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const { importedCount } = await templateLibrary.importFile(file);
      onImported();
      const noun = importedCount > 1 ? 'templates' : 'template';
      showToast(`Imported ${importedCount} ${noun}`);
    } catch {
      showToast("That file isn't a template.");
    }
  };
  return (
    <div className="mt-4 flex flex-wrap gap-2">
      <Button
        variant="outline"
        onClick={() =>
          saveFile(
            templateLibrary.createTemplatesFile(),
            'inlay-templates.json',
          )
        }
      >
        Export
      </Button>
      <Button
        variant="outline"
        onClick={() => {
          const input = inputRef.current!;
          input.value = '';
          moveInputToRect(input);
          input.click();
        }}
      >
        Import
      </Button>
      <input
        ref={inputRef}
        type="file"
        className="file-input"
        accept="application/json,.json"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => void importFile(event)}
      />
    </div>
  );
}

function TemplatesBody() {
  const { templateLibrary } = useEditor();
  const [templates, setTemplates] = useState(templateLibrary.getTemplates);
  const readAgain = () => setTemplates(templateLibrary.getTemplates());
  return (
    <>
      <SaveTemplateForm onSaved={readAgain} />
      <p className={NOTE_CLASS}>
        Saves this sheet&apos;s layout and photo positions, plus Frame and
        Adjust. Photos aren&apos;t saved.
      </p>
      <TemplateList templates={templates} onChanged={readAgain} />
      <p className={NOTE_CLASS}>
        Saved in this browser only. Export a file to back up or move to another
        device.
      </p>
      <TransferButtons onImported={readAgain} />
    </>
  );
}

export function TemplatesDialog() {
  return (
    <Dialog dialogId="templates" title="Templates">
      <TemplatesBody />
    </Dialog>
  );
}
