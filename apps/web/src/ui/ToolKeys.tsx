// The row of Tool Keys under each Tab. A Tool Key shows the value of its tool.
import { ImagePlus, Sparkles, type LucideIcon } from 'lucide-react';
import { useRef } from 'react';
import { getCurrentSheet } from '../domain/project.ts';
import type { EditorState } from '../editor/editorStore.ts';
import { useEditor, useEditorState } from '../editor/useEditor.ts';
import { dropFocusInside } from './dropFocus.ts';
import { openPhotoPicker } from './photoPicker.ts';
import { useSelectionHighlight } from './SelectionHighlight.tsx';
import {
  ADJUSTMENT_TOOLS,
  FRAME_TOOLS,
  getAdjustmentKeyValue,
  getFrameKeyValue,
  getPhotoKeyValue,
  NO_VALUE,
  PHOTO_TOOLS,
  type ToolKeyValue,
} from './toolDefinitions.ts';

interface Key {
  name: string;
  icon: LucideIcon;
  value: ToolKeyValue;
  isPressed: boolean;
  /** The accessible name, when it says more than the name. */
  label?: string;
  run: () => void;
}

function KeyButton({ name, icon: Icon, value, isPressed, label, run }: Key) {
  return (
    <button
      type="button"
      className="tool-key"
      aria-pressed={isPressed}
      aria-label={label ?? name}
      onClick={run}
    >
      <Icon aria-hidden="true" className="!size-5 flex-none" />
      <span className="tool-key-text">
        <b>{name}</b>
        <small data-changed={value.isChanged || undefined}>{value.text}</small>
      </span>
    </button>
  );
}

function KeyRow({ keys, group }: { keys: readonly Key[]; group: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useSelectionHighlight(ref, '[aria-pressed=true]', group, 'key');
  return (
    <div ref={ref} className="tool-keys" data-count={keys.length}>
      {keys.map((key) => (
        <KeyButton key={key.name} {...key} />
      ))}
    </div>
  );
}

/** Changes the tool, as a tap on its key does. */
function useKeyTap() {
  const { requestDraw } = useEditor();
  return (action: () => void) => () => {
    action();
    // The old app built the keys again here.
    dropFocusInside(document.activeElement);
    requestDraw();
  };
}

function FrameKeys() {
  const { store } = useEditor();
  const tap = useKeyTap();
  const project = useEditorState((state) => state.project);
  const frameTool = useEditorState((state) => state.frameTool);
  const keys = FRAME_TOOLS.map(({ id, name, icon }) => ({
    name,
    icon,
    value: getFrameKeyValue(id, project),
    isPressed: id === frameTool,
    run: tap(() => store.changeUi({ frameTool: id })),
  }));
  return <KeyRow keys={keys} group="k:frame" />;
}

function AdjustKeys() {
  const { store } = useEditor();
  const tap = useKeyTap();
  const adjustments = useEditorState((state) => state.project.adjustments);
  const adjustmentTool = useEditorState((state) => state.adjustmentTool);
  const keys = ADJUSTMENT_TOOLS.map(({ id, name, icon }) => ({
    name,
    icon,
    value: getAdjustmentKeyValue(adjustments[id]),
    isPressed: id === adjustmentTool,
    run: tap(() => store.changeUi({ adjustmentTool: id })),
  }));
  return <KeyRow keys={keys} group="k:adjust" />;
}

function PhotoLibraryKeys() {
  const { store, actions } = useEditor();
  const tap = useKeyTap();
  const addPhotos = () => {
    const { cells } = getCurrentSheet(store.getState().project);
    const emptyIndex = cells.findIndex((cell) => !cell.photoId);
    openPhotoPicker(emptyIndex < 0 ? cells.length : emptyIndex, false);
  };
  const keys = [
    {
      name: 'Add photos',
      icon: ImagePlus,
      value: NO_VALUE,
      isPressed: false,
      run: addPhotos,
    },
    {
      name: 'Samples',
      icon: Sparkles,
      value: NO_VALUE,
      isPressed: false,
      run: tap(() => void actions.addSamplePhotos()),
    },
  ];
  return <KeyRow keys={keys} group="k:photos" />;
}

const getSelectedCell = (state: EditorState) =>
  getCurrentSheet(state.project).cells[state.selectedCellIndex ?? -1];

function PhotoEditingKeys() {
  const { store, actions } = useEditor();
  const tap = useKeyTap();
  const cell = useEditorState(getSelectedCell);
  const photoTool = useEditorState((state) => state.photoTool);
  const isSwapMode = useEditorState((state) => state.isSwapMode);
  const keys = PHOTO_TOOLS.map(({ id, name, icon }) => {
    const value = getPhotoKeyValue(id, cell);
    const fitName = value.text === 'Whole' ? 'Whole photo' : 'Fill';
    return {
      name,
      icon,
      value,
      label: id === 'fit' ? `Fit, ${fitName}` : undefined,
      isPressed: id === 'swap' ? isSwapMode : id === photoTool && !isSwapMode,
      run: tap(() => {
        if (id === 'swap') return store.changeUi({ isSwapMode: !isSwapMode });
        store.changeUi({ isSwapMode: false, photoTool: id });
        if (id === 'center') actions.centerPhoto();
      }),
    };
  });
  return <KeyRow keys={keys} group="k:photo" />;
}

export function ToolKeys() {
  const isEditing = useEditorState((state) => state.isEditingPhoto);
  const activeTab = useEditorState((state) => state.activeTab);
  if (isEditing) return <PhotoEditingKeys />;
  if (activeTab === 'frame') return <FrameKeys />;
  if (activeTab === 'adjust') return <AdjustKeys />;
  return <PhotoLibraryKeys />;
}
