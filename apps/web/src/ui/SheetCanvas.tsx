// A small picture of one Sheet, drawn from the thumbnails.
import { useLayoutEffect, useRef } from 'react';
import { getHeightToWidthRatio } from '../domain/paper.ts';
import type { Sheet } from '../domain/types.ts';
import { drawSheet } from '../drawing/drawSheet.ts';
import { useEditor, useEditorState } from '../editor/useEditor.ts';

export function SheetCanvas({
  sheet,
  widthCanvasPx,
  className,
}: {
  sheet: Sheet;
  widthCanvasPx: number;
  className?: string;
}) {
  const { store, photoLibrary, getEdgeAllowance } = useEditor();
  // Read here and not in the effect: the caller decides when this draws again.
  const { sheetStyle, adjustments } = store.getState().project;
  const revision = useEditorState((state) => state.photoLibraryRevision);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const heightCanvasPx = Math.round(
    widthCanvasPx * getHeightToWidthRatio(sheetStyle),
  );
  useLayoutEffect(() => {
    const drawn = drawSheet(
      canvasRef.current!,
      {
        sheet,
        sheetStyle,
        adjustments,
        edgeAllowance: getEdgeAllowance(),
        photos: photoLibrary.thumbnailSource,
      },
      null,
    );
    store.applyClampedSheet(sheet, drawn);
  }, [
    sheet,
    sheetStyle,
    adjustments,
    revision,
    heightCanvasPx,
    store,
    photoLibrary,
    getEdgeAllowance,
  ]);
  return (
    <canvas
      ref={canvasRef}
      className={className}
      width={widthCanvasPx}
      height={heightCanvasPx}
    />
  );
}
