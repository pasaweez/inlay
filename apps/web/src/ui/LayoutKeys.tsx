// The Layout tab: Paper Sizes and the Layouts, best fit for the number of Photos first.
import { useLayoutEffect, useRef, useState } from 'react';
import { LAYOUTS, type Layout } from '../domain/catalog.ts';
import { getHeightToWidthRatio } from '../domain/paper.ts';
import { getCurrentSheet } from '../domain/project.ts';
import { useEditor, useEditorState } from '../editor/useEditor.ts';
import { LayoutIcon } from './LayoutIcon.tsx';
import { PaperSizeBar } from './PaperSizeBar.tsx';
import { useSelectionHighlight } from './SelectionHighlight.tsx';

const ICON_LONG_SIDE_CSS_PX = 84;

/** Layouts with as many Cells as Photos, then more Cells, then fewer. */
export function sortLayoutsByFit(photoCount: number): readonly Layout[] {
  const getRank = ({ cellRectsLayoutFraction }: Layout) => {
    const cellCount = cellRectsLayoutFraction.length;
    if (!photoCount || cellCount === photoCount) return 0;
    return cellCount > photoCount
      ? 1 + (cellCount - photoCount) / 100
      : 2 + (photoCount - cellCount) / 100;
  };
  return [...LAYOUTS].sort((a, b) => getRank(a) - getRank(b));
}

function useLayoutOrder() {
  const sheetId = useEditorState((state) => getCurrentSheet(state.project).id);
  const photoCount = useEditorState(
    (state) =>
      getCurrentSheet(state.project).cells.filter((cell) => cell.photoId)
        .length,
  );
  const [layouts, setLayouts] = useState(() => sortLayoutsByFit(photoCount));
  // A tap on a Layout must not move the Layouts under the finger.
  const keepsOrder = useRef(false);
  useLayoutEffect(() => {
    if (!keepsOrder.current) setLayouts(sortLayoutsByFit(photoCount));
  }, [sheetId, photoCount]);
  useLayoutEffect(() => {
    keepsOrder.current = false;
  });
  return { layouts, keepsOrder };
}

export function LayoutKeys() {
  const { actions } = useEditor();
  const layoutId = useEditorState(
    (state) => getCurrentSheet(state.project).layoutId,
  );
  const ratio = useEditorState((state) =>
    getHeightToWidthRatio(state.project.sheetStyle),
  );
  const { layouts, keepsOrder } = useLayoutOrder();
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    ref.current!.scrollLeft = 0;
    ref.current!.querySelector('[aria-pressed=true]')?.scrollIntoView({
      block: 'nearest',
      inline: 'center',
    });
  }, [layouts, ratio]);
  useSelectionHighlight(ref, '[aria-pressed=true] span', 'lay', 'outline');
  const side = ICON_LONG_SIDE_CSS_PX;
  const width = Math.round(ratio >= 1 ? side / ratio : side);
  const height = Math.round(ratio >= 1 ? side : side * ratio);
  return (
    <>
      <PaperSizeBar />
      <div ref={ref} className="layout-list">
        {layouts.map((layout) => (
          <button
            key={layout.id}
            type="button"
            className="group grid flex-none content-start justify-items-center gap-1.5 pt-1 text-center text-[11px] leading-[1.2] text-ink-muted active:[transform:none] aria-pressed:font-medium aria-pressed:text-ink"
            style={{ width: Math.max(72, width + 8) }}
            aria-pressed={layout.id === layoutId}
            onClick={() => {
              keepsOrder.current = true;
              actions.setLayout(layout.id);
            }}
          >
            <span
              className="grid place-items-center justify-self-center rounded-[10px] bg-surface-raised [box-shadow:0_0_0_1px_var(--line)_inset] [transition:transform_.12s_var(--ease-app)] group-active:[transform:scale(.96)] wide:bg-surface"
              style={{ width, height }}
            >
              <LayoutIcon
                layout={layout}
                heightToWidthRatio={ratio}
                width={Math.round(width * 0.64)}
                height={Math.round(height * 0.64)}
              />
            </span>
            {layout.name}
          </button>
        ))}
      </div>
    </>
  );
}
