// The Paper Sizes and the two orientations, above the Layouts.
import { RectangleHorizontal, RectangleVertical } from 'lucide-react';
import { useLayoutEffect, useRef } from 'react';
import { PAPER_SIZES } from '../domain/catalog.ts';
import { getHeightToWidthRatio, getPaperSize } from '../domain/paper.ts';
import { useEditor, useEditorState } from '../editor/useEditor.ts';
import { formatPaperName, formatPaperRatio } from './formatValues.ts';
import { useSelectionHighlight } from './SelectionHighlight.tsx';

const ICON_LONG_SIDE_CSS_PX = 20;

function PaperSizes() {
  const { actions } = useEditor();
  const { paperSizeId, isLandscape } = useEditorState(
    (state) => state.project.sheetStyle,
  );
  const ref = useRef<HTMLDivElement>(null);
  useSelectionHighlight(ref, '[aria-pressed=true]', 'size', 'outline');
  // The old app built the row again for a new paper, so it was scrolled back to its start.
  useLayoutEffect(() => {
    ref.current!.scrollLeft = 0;
  }, [paperSizeId, isLandscape]);
  const side = ICON_LONG_SIDE_CSS_PX;
  return (
    <div
      ref={ref}
      className="relative flex flex-1 [justify-content:safe_center] overflow-x-auto [scrollbar-width:none]"
    >
      {PAPER_SIZES.map((paper) => {
        const ratio = getHeightToWidthRatio({
          paperSizeId: paper.id,
          isLandscape,
        });
        const ratioText = formatPaperRatio(paper.id, isLandscape);
        return (
          <button
            key={paper.id}
            type="button"
            className="relative z-1 grid size-11 flex-none content-center justify-items-center gap-1 rounded-[10px] font-mono text-[11px] leading-none font-medium text-ink-muted aria-pressed:text-ink"
            aria-pressed={paper.id === paperSizeId}
            aria-label={`${ratioText}, ${paper.name}`}
            onClick={() => actions.setPaper({ paperSizeId: paper.id })}
          >
            <i
              className="block rounded-[2px] [box-shadow:0_0_0_1.5px_currentColor_inset]"
              style={{
                width: Math.round(ratio >= 1 ? side / ratio : side),
                height: Math.round(ratio >= 1 ? side : side * ratio),
              }}
            />
            {ratioText}
          </button>
        );
      })}
    </div>
  );
}

function Orientations() {
  const { actions } = useEditor();
  const { paperSizeId, isLandscape } = useEditorState(
    (state) => state.project.sheetStyle,
  );
  const ref = useRef<HTMLDivElement>(null);
  useSelectionHighlight(
    ref,
    '[aria-pressed=true]:not(:disabled)',
    'or',
    'fill',
  );
  const paper = getPaperSize(paperSizeId);
  const isSquare = paper.portraitWidthMm === paper.portraitHeightMm;
  const options = [
    { name: 'Portrait', icon: RectangleVertical, value: false },
    { name: 'Landscape', icon: RectangleHorizontal, value: true },
  ];
  return (
    <div
      ref={ref}
      className="relative flex flex-none pl-2 [box-shadow:-1px_0_0_var(--line)]"
      title={formatPaperName(paperSizeId, isLandscape)}
    >
      {options.map(({ name, icon: Icon, value }) => (
        <button
          key={name}
          type="button"
          className="relative z-1 grid size-10 place-items-center rounded-[10px] text-ink-muted disabled:opacity-30 aria-pressed:text-ink"
          aria-label={name}
          aria-pressed={isLandscape === value}
          disabled={isSquare}
          onClick={() => actions.setPaper({ isLandscape: value })}
        >
          <Icon aria-hidden="true" className="size-[18px]" />
        </button>
      ))}
    </div>
  );
}

export function PaperSizeBar() {
  return (
    <div className="flex h-[52px] items-center gap-2">
      <PaperSizes />
      <Orientations />
    </div>
  );
}
