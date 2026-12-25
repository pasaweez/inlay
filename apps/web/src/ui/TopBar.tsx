// Undo, title, menu, and Export. In Photo Editing: flip, rotate, menu, and Done.
import {
  Ellipsis,
  FlipHorizontal2,
  Redo2,
  RotateCcw,
  Undo2,
  type LucideIcon,
} from 'lucide-react';
import type { MouseEvent } from 'react';
import { useEditor, useEditorState } from '../editor/useEditor.ts';
import { dropFocusInside } from './dropFocus.ts';
import { getMainMenuItems, getPhotoMenuItems } from './menuItems.ts';
import { openDialog, openMenu } from './openLayers.ts';
import { Button } from './shadcn/button.tsx';

/** The old app built the bar again after these, so the button lost the focus. */
function andDropFocus(action: () => void) {
  return () => {
    action();
    dropFocusInside(document.activeElement);
  };
}

function IconButton({
  label,
  icon: Icon,
  title,
  ...props
}: {
  label: string;
  icon: LucideIcon;
  title?: string;
  disabled?: boolean;
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
}) {
  return (
    <Button variant="icon" aria-label={label} title={title} {...props}>
      <Icon aria-hidden="true" />
    </Button>
  );
}

function EditingButtons() {
  const editor = useEditor();
  const { actions } = editor;
  return (
    <>
      <div className="top-side flex justify-self-start">
        <IconButton
          label="Flip horizontal"
          title="Flip horizontal"
          icon={FlipHorizontal2}
          onClick={andDropFocus(() => actions.flipPhoto('horizontal'))}
        />
        <IconButton
          label="Rotate"
          title="Rotate"
          icon={RotateCcw}
          onClick={andDropFocus(actions.rotatePhoto)}
        />
      </div>
      <Title text="Photo" />
      <div className="top-side flex items-center justify-self-end">
        <IconButton
          label="More"
          icon={Ellipsis}
          onClick={(event) =>
            openMenu(event.currentTarget, getPhotoMenuItems(editor))
          }
        />
        <Button
          variant="cta"
          aria-label="Done"
          onClick={andDropFocus(() => actions.selectCell(null))}
        >
          <span>
            <b>Done</b>
          </span>
        </Button>
      </div>
    </>
  );
}

/** With more than one Sheet, a tap on the title opens the Sheet Overview. */
function Title({ text }: { text: string }) {
  const hasMany = useEditorState((state) => state.project.sheets.length > 1);
  return (
    <div
      className={`overflow-hidden px-1.5 text-center font-mono text-[13px] tracking-[.08em] text-ellipsis whitespace-nowrap text-ink uppercase ${hasMany ? 'cursor-pointer' : ''}`}
      aria-live="polite"
      onClick={hasMany ? () => openDialog('sheetOverview') : undefined}
    >
      {text}
    </div>
  );
}

function ProjectButtons() {
  const editor = useEditor();
  const { actions } = editor;
  const canUndo = useEditorState((state) => state.canUndo);
  const canRedo = useEditorState((state) => state.canRedo);
  const canExport = useEditorState(
    (state) =>
      state.photosToLoadCount === 0 &&
      state.project.sheets.some((sheet) =>
        sheet.cells.some((cell) => cell.photoId),
      ),
  );
  const title = useEditorState(({ project }) =>
    project.sheets.length > 1
      ? `Sheet ${project.currentSheetIndex + 1} of ${project.sheets.length}`
      : 'Inlay',
  );
  return (
    <>
      <div className="top-side flex justify-self-start">
        <IconButton
          label="Undo"
          title="Undo"
          icon={Undo2}
          disabled={!canUndo}
          onClick={andDropFocus(actions.undo)}
        />
        <IconButton
          label="Redo"
          title="Redo"
          icon={Redo2}
          disabled={!canRedo}
          onClick={andDropFocus(actions.redo)}
        />
      </div>
      <Title text={title} />
      <div className="top-side flex items-center justify-self-end">
        <IconButton
          label="More"
          icon={Ellipsis}
          onClick={(event) =>
            openMenu(
              event.currentTarget,
              getMainMenuItems(editor, event.currentTarget),
            )
          }
        />
        <Button
          variant="cta"
          aria-label="Export"
          disabled={!canExport}
          onClick={() => openDialog('export')}
        >
          <span>
            <b>Export</b>
          </span>
        </Button>
      </div>
    </>
  );
}

export function TopBar() {
  const isEditing = useEditorState((state) => state.isEditingPhoto);
  return (
    <header className="top grid flex-none grid-cols-[1fr_auto_1fr] items-center px-[5px] pt-[calc(env(safe-area-inset-top)+4px)] pb-1">
      {isEditing ? <EditingButtons /> : <ProjectButtons />}
    </header>
  );
}
