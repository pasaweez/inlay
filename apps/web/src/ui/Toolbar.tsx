// The tools. On a phone they fold away for a bigger Sheet.
import { ChevronDown } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { useEditor, useEditorState } from '../editor/useEditor.ts';
import { getCurrentTab } from './getCurrentTab.ts';
import { LayoutKeys } from './LayoutKeys.tsx';
import { ToolKeys } from './ToolKeys.tsx';
import { ToolPanel } from './ToolPanel.tsx';
import {
  animateToolbarFold,
  measureFoldParts,
  type FoldPlaces,
} from './toolbarMotion.ts';

// A shorter move is a tap.
const SWIPE_DISTANCE_CSS_PX = 20;

/** Folds or unfolds, and moves the tools, the Sheet, and the Hold button to their new places. */
function useFolding() {
  const { store, resizeStage } = useEditor();
  const isCollapsed = useEditorState((state) => state.isToolbarCollapsed);
  const placesBefore = useRef<FoldPlaces | null>(null);
  // The old app keeps "Hide tools" after a reload with folded tools. So the label follows changes only.
  const [hasUnfoldLabel, setHasUnfoldLabel] = useState(false);
  useLayoutEffect(() => {
    let wasCollapsed = store.getState().isToolbarCollapsed;
    document.documentElement.classList.toggle('collapsed', wasCollapsed);
    // Before React renders, so that the places before the change can be read.
    return store.subscribe(() => {
      const next = store.getState().isToolbarCollapsed;
      if (next === wasCollapsed) return;
      wasCollapsed = next;
      placesBefore.current = measureFoldParts();
      document.documentElement.classList.toggle('collapsed', next);
      setHasUnfoldLabel(next);
    });
  }, [store]);
  useLayoutEffect(() => {
    const before = placesBefore.current;
    if (!before) return;
    placesBefore.current = null;
    resizeStage();
    animateToolbarFold(before);
  }, [isCollapsed, resizeStage]);
  return hasUnfoldLabel;
}

function Grab() {
  const { store } = useEditor();
  const hasUnfoldLabel = useFolding();
  const startY = useRef<number | null>(null);
  const press = (event: PointerEvent<HTMLButtonElement>) => {
    startY.current = event.clientY;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // The pointer is already gone.
    }
  };
  const release = (event: PointerEvent) => {
    if (startY.current === null) return;
    const distance = event.clientY - startY.current;
    startY.current = null;
    let isCollapsed = !store.getState().isToolbarCollapsed;
    if (Math.abs(distance) > SWIPE_DISTANCE_CSS_PX) isCollapsed = distance > 0;
    store.changeUi({ isToolbarCollapsed: isCollapsed });
  };
  return (
    <button
      type="button"
      className="grab"
      aria-label={hasUnfoldLabel ? 'Show tools' : 'Hide tools'}
      aria-expanded={!hasUnfoldLabel}
      onPointerDown={press}
      onPointerUp={release}
      onPointerCancel={() => {
        startY.current = null;
      }}
    >
      <ChevronDown aria-hidden="true" className="size-[18px]" />
    </button>
  );
}

export function Toolbar() {
  const tab = useEditorState(getCurrentTab);
  return (
    <div className="tools" data-toolbar>
      <Grab />
      <div data-tool-keys>
        {tab === 'layout' ? <LayoutKeys /> : <ToolKeys />}
      </div>
      <ToolPanel />
    </div>
  );
}
