// Shows one exported image large. Arrows go to the other Sheets.
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useEditor } from '../editor/useEditor.ts';
import { showSheet } from './exportActions.ts';
import { closeViewer, viewerStore, type ViewerContent } from './openLayers.ts';
import { Button } from './shadcn/button.tsx';

const NAV_CLASS = 'border-[#555] text-[#fff] disabled:opacity-30';

/** Object URL of the file, freed when the file changes or the viewer closes. */
function useObjectUrl(file: Blob): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const newUrl = URL.createObjectURL(file);
    setUrl(newUrl);
    return () => URL.revokeObjectURL(newUrl);
  }, [file]);
  return url;
}

function ViewerBox({
  content,
  countText,
  onStep,
}: {
  content: ViewerContent;
  countText: string;
  onStep: (direction: -1 | 1) => void;
}) {
  const url = useObjectUrl(content.file);
  const list = content.kind === 'sheets' ? content.sheets : [];
  const index = content.kind === 'sheets' ? content.index : 0;
  const hasArrows = list.length > 1;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Exported image"
      className="fixed inset-0 z-70 grid place-items-center p-5 [background:rgba(0,0,0,.9)]"
      onClick={(event) => {
        if (event.target === event.currentTarget) closeViewer();
      }}
    >
      <figure className="m-0 grid justify-items-center gap-3.5">
        <img
          className="max-h-[74svh] max-w-[min(90vw,520px)] bg-[#fff] select-auto [-webkit-touch-callout:default]"
          src={url}
          alt="Exported collage"
        />
        <figcaption className="max-w-[380px] text-center text-[13px] text-[#ddd]">
          <span className="mb-1 block font-medium text-[#fff] empty:hidden">
            {countText}
          </span>
          Press and hold the image to save it. On a computer, right-click it.
        </figcaption>
        <div className="flex gap-2">
          {hasArrows && (
            <Button
              variant="outline"
              className={NAV_CLASS}
              aria-label="Previous sheet"
              disabled={index <= 0}
              onClick={() => onStep(-1)}
            >
              <ChevronLeft aria-hidden="true" />
            </Button>
          )}
          <Button variant="outline" className={NAV_CLASS} onClick={closeViewer}>
            Close
          </Button>
          {hasArrows && (
            <Button
              variant="outline"
              className={NAV_CLASS}
              aria-label="Next sheet"
              disabled={index >= list.length - 1}
              onClick={() => onStep(1)}
            >
              <ChevronRight aria-hidden="true" />
            </Button>
          )}
        </div>
      </figure>
    </div>
  );
}

export function ImageViewer() {
  const editor = useEditor();
  const { store } = editor;
  const content = useSyncExternalStore(viewerStore.subscribe, viewerStore.get);
  if (!content) return null;
  let countText = '';
  if (content.kind === 'sheets' && content.sheets.length > 1) {
    // By id, because an export can put a clamped copy of the Sheet in the Project.
    const { id } = content.sheets[content.index];
    const sheetNumber =
      store.getState().project.sheets.findIndex((sheet) => sheet.id === id) + 1;
    countText = `Sheet ${sheetNumber} · ${content.index + 1} of ${content.sheets.length}`;
  }
  return (
    <ViewerBox
      content={content}
      countText={countText}
      onStep={(direction) => {
        if (content.kind !== 'sheets') return;
        const index = content.index + direction;
        void showSheet(editor, content.sheets, index, content.settings);
      }}
    />
  );
}
