// The part under the Tool Keys: the Ruler or the choices of the pressed tool.
import { useLayoutEffect, useRef } from 'react';
import { isMotionReduced } from '../drawing/motion.ts';
import type { EditorState } from '../editor/editorStore.ts';
import { useEditorState } from '../editor/useEditor.ts';
import { AdjustToolPanel } from './AdjustToolPanel.tsx';
import { FrameToolPanel } from './FrameToolPanel.tsx';
import { PhotoLibraryPanel } from './PhotoLibraryPanel.tsx';
import { PhotoToolPanel } from './PhotoToolPanel.tsx';

/** Changes when another tool shows. */
function getToolName(state: EditorState): string {
  if (state.isEditingPhoto)
    return `photo ${state.photoTool} ${state.isSwapMode}`;
  if (state.activeTab === 'frame') return `frame ${state.frameTool}`;
  if (state.activeTab === 'adjust') return `adjust ${state.adjustmentTool}`;
  return state.activeTab;
}

/** A new tool fades in. */
function useFadeIn(toolName: string) {
  const ref = useRef<HTMLDivElement>(null);
  const last = useRef('');
  useLayoutEffect(() => {
    const panel = ref.current!;
    if (!isMotionReduced() && toolName !== last.current) {
      panel.classList.remove('fade-in');
      void panel.offsetWidth;
      panel.classList.add('fade-in');
    }
    last.current = toolName;
  }, [toolName]);
  return ref;
}

function Panel() {
  const isEditing = useEditorState((state) => state.isEditingPhoto);
  const activeTab = useEditorState((state) => state.activeTab);
  if (isEditing) return <PhotoToolPanel />;
  if (activeTab === 'frame') return <FrameToolPanel />;
  if (activeTab === 'adjust') return <AdjustToolPanel />;
  if (activeTab === 'photos') return <PhotoLibraryPanel />;
  return null;
}

export function ToolPanel() {
  const toolName = useEditorState(getToolName);
  const ref = useFadeIn(toolName);
  return (
    <div
      ref={ref}
      data-tool-panel
      className={`h-[100px] flex-col justify-start py-2 ${toolName === 'layout' ? 'hidden' : 'flex'}`}
    >
      <Panel />
    </div>
  );
}
