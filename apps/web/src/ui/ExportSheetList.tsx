// "All sheets": share all, save one by one, or download a ZIP.
import { Check, Download, FileArchive, Images, Maximize2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Sheet } from '../domain/types.ts';
import { useEditor, useEditorState } from '../editor/useEditor.ts';
import type { ExportSettings } from '../export/exportSheet.ts';
import {
  canShareFiles,
  getExportFileName,
  saveFile,
  shareFiles,
} from '../export/saveFile.ts';
import { saveZip, showSheet } from './exportActions.ts';
import { Button } from './shadcn/button.tsx';
import { SheetCanvas } from './SheetCanvas.tsx';
import { showToast } from './Toast.tsx';

/** Makes all files before the tap, because share() must start directly from it. */
function useFilesToShare(
  sheets: readonly Sheet[],
  { size, format }: ExportSettings,
  revision: string,
  isNeeded: boolean,
) {
  const { getExportedFile } = useEditor();
  const [label, setLabel] = useState('Preparing');
  const [files, setFiles] = useState<readonly File[] | null>(null);
  const [run, setRun] = useState(0);
  const sheetIds = sheets.map((sheet) => sheet.id).join();
  useEffect(() => {
    if (!isNeeded) return;
    let isStale = false;
    setFiles(null);
    const prepare = async () => {
      const blobs: Blob[] = [];
      for (const [index, sheet] of sheets.entries()) {
        if (isStale) return;
        setLabel(`Preparing ${index + 1} of ${sheets.length}`);
        blobs.push(await getExportedFile(sheet, { size, format }));
      }
      if (isStale) return;
      const date = new Date();
      setFiles(
        blobs.map(
          (blob, index) =>
            new File([blob], getExportFileName(date, format, index + 1), {
              type: blob.type,
            }),
        ),
      );
      setLabel(`Save ${sheets.length} images`);
    };
    void prepare();
    return () => {
      isStale = true;
    };
    // `revision` stands for everything that changes the pixels.
  }, [sheetIds, size.widthCanvasPx, format, revision, isNeeded, run]);
  return { label, files, prepareAgain: () => setRun((count) => count + 1) };
}

function ShareAllButton({
  sheets,
  settings,
  revision,
}: {
  sheets: readonly Sheet[];
  settings: ExportSettings;
  revision: string;
}) {
  const [isHidden, setIsHidden] = useState(false);
  const { label, files } = useFilesToShare(sheets, settings, revision, true);
  if (isHidden) return null;
  return (
    <Button
      variant="solid"
      disabled={!files}
      onClick={() => {
        // No await before this call.
        void shareFiles(files!).then((result) => {
          if (result !== 'failed') return;
          showToast(
            "Couldn't open the share sheet here. Open each sheet below instead.",
          );
          setIsHidden(true);
        });
      }}
    >
      <Images aria-hidden="true" />
      <span>{label}</span>
    </Button>
  );
}

function SaveRowButton({
  sheet,
  number,
  settings,
}: {
  sheet: Sheet;
  number: number;
  settings: ExportSettings;
}) {
  const { getExportedFile } = useEditor();
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const save = async () => {
    const before = status;
    setStatus('saving');
    try {
      const file = await getExportedFile(sheet, settings);
      saveFile(file, getExportFileName(new Date(), settings.format, number));
      setStatus('saved');
    } catch {
      setStatus(before === 'saved' ? 'saved' : 'idle');
    }
  };
  const Icon = status === 'saved' ? Check : Download;
  return (
    <Button
      variant="outline"
      className={`h-9 px-[14px] text-[13px] ${status === 'saved' ? 'text-ink-muted' : ''}`}
      disabled={status === 'saving'}
      onClick={() => void save()}
    >
      <Icon aria-hidden="true" />
      <span>{{ idle: 'Save', saving: 'Saving', saved: 'Saved' }[status]}</span>
    </Button>
  );
}

function SheetRow({
  sheets,
  index,
  settings,
  revision,
}: {
  sheets: readonly Sheet[];
  index: number;
  settings: ExportSettings;
  revision: string;
}) {
  const editor = useEditor();
  const sheet = sheets[index];
  const sheetNumber = editor.store.getState().project.sheets.indexOf(sheet) + 1;
  return (
    <div className="flex items-center gap-3 border-b border-line py-2">
      <button
        type="button"
        className="relative h-[60px] w-10 flex-none p-0"
        aria-label={`View sheet ${sheetNumber} larger`}
        onClick={() => void showSheet(editor, sheets, index, settings)}
      >
        <SheetCanvas
          sheet={sheet}
          widthCanvasPx={64}
          className="block h-auto w-10 rounded-[4px] [aspect-ratio:var(--sheet-aspect-ratio,2/3)] [box-shadow:0_0_0_1px_var(--line)]"
        />
        <span className="absolute -right-1.5 -bottom-1.5 grid size-[22px] place-items-center rounded-full bg-surface-raised text-ink [box-shadow:0_0_0_1px_var(--line),0_2px_6px_rgba(0,0,0,.2)]">
          <Maximize2 aria-hidden="true" className="size-3" />
        </span>
      </button>
      <span className="flex-1 text-[15px]">Sheet {sheetNumber}</span>
      {/* A new key forgets "Saved" when the files change in a way the old app redrew for. */}
      <SaveRowButton
        key={revision}
        sheet={sheet}
        number={index + 1}
        settings={settings}
      />
    </div>
  );
}

export function ExportSheetList({
  sheets,
  settings,
  edgeSaveCount,
}: {
  sheets: readonly Sheet[];
  settings: ExportSettings;
  edgeSaveCount: number;
}) {
  const editor = useEditor();
  const { sheetStyle } = useEditorState((state) => state.project);
  const [isZipping, setIsZipping] = useState(false);
  const revision = `${sheetStyle.isBorderlessPrint} ${edgeSaveCount}`;
  const zip = async () => {
    setIsZipping(true);
    try {
      await saveZip(editor, sheets, settings);
    } finally {
      setIsZipping(false);
    }
  };
  return (
    <div className="mt-4">
      {canShareFiles() && (
        <ShareAllButton
          sheets={sheets}
          settings={settings}
          revision={revision}
        />
      )}
      <div className="mt-3">
        {sheets.map((sheet, index) => (
          <SheetRow
            key={sheet.id}
            sheets={sheets}
            index={index}
            settings={settings}
            revision={revision}
          />
        ))}
      </div>
      <Button
        variant="outline"
        className="mt-3"
        disabled={isZipping}
        onClick={() => void zip()}
      >
        <FileArchive aria-hidden="true" />
        Download all as ZIP
      </Button>
    </div>
  );
}
