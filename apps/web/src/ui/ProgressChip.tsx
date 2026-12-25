import { useState } from 'react';
import { useEditorState } from '../editor/useEditor.ts';
import { createValueStore } from './createValueStore.ts';

const exportTextStore = createValueStore('');

/** '' hides the chip, unless Photos are still loading. */
export const setExportProgress = (text: string) => exportTextStore.set(text);

const CHIP_CLASS =
  'fixed top-[calc(env(safe-area-inset-top)+60px)] left-1/2 z-40 flex items-center gap-2 rounded-full bg-solid px-[14px] py-1.5 text-[13px] whitespace-nowrap text-solid-ink pointer-events-none [transition:opacity_.2s_var(--ease-app),transform_.2s_var(--ease-app)] max-wide:top-[calc(env(safe-area-inset-top)+12px)]';

function useProgressText(): string {
  const exportText = exportTextStore.use();
  const loadingText = useEditorState(
    ({ photosToLoadCount, photosLoadedCount }) =>
      photosLoadedCount < photosToLoadCount
        ? `Adding ${photosLoadedCount + 1} of ${photosToLoadCount}`
        : '',
  );
  return exportText || loadingText;
}

export function ProgressChip() {
  const text = useProgressText();
  // The last text stays while the chip fades out.
  const [shownText, setShownText] = useState(text);
  if (text && text !== shownText) setShownText(text);
  return (
    <div
      className={`${CHIP_CLASS} ${text ? 'opacity-100 [transform:translate(-50%,0)]' : 'opacity-0 [transform:translate(-50%,-6px)]'}`}
      role="status"
    >
      {shownText && (
        <>
          <span className="size-3 animate-[sp_.8s_linear_infinite] rounded-full border-2 border-current border-r-transparent" />
          {shownText}
        </>
      )}
    </div>
  );
}
