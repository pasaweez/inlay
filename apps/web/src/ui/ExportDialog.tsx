import { Download, Image } from 'lucide-react';
import { useState } from 'react';
import { useEditor, useEditorState } from '../editor/useEditor.ts';
import {
  getExportableSheets,
  getExportSizes,
  type ExportFormat,
  type ExportSettings,
} from '../export/exportSheet.ts';
import { canShareFiles } from '../export/saveFile.ts';
import { Dialog } from './Dialog.tsx';
import { edgeSaveCountStore } from './edgeSaveCount.ts';
import { openCurrentSheet, saveCurrentSheet } from './exportActions.ts';
import { ExportSheetList } from './ExportSheetList.tsx';
import { PhotoPaperOptions } from './PhotoPaperOptions.tsx';
import { SegmentedControl } from './SegmentedControl.tsx';
import { Button } from './shadcn/button.tsx';

type Range = 'one' | 'all';

const LABEL_CLASS = 'mt-3.5 mb-1.5 text-[11px] text-ink-muted';

function getNote(isAll: boolean, isBorderlessPaper: boolean): string {
  if (isAll)
    return canShareFiles()
      ? 'Tap Save images, then Save Images in the share sheet to add them all to Photos. Or save each sheet below.'
      : 'Save each sheet, or tap a thumbnail to view it larger.';
  return isBorderlessPaper
    ? 'Print at 100% on 4×6 paper with borderless on. The extra edge gets trimmed off.'
    : 'On your phone, open the image, then press and hold to save it to Photos.';
}

function CurrentSheetButtons({ settings }: { settings: ExportSettings }) {
  const editor = useEditor();
  const [isSaving, setIsSaving] = useState(false);
  const save = async () => {
    setIsSaving(true);
    try {
      await saveCurrentSheet(editor, settings);
    } finally {
      setIsSaving(false);
    }
  };
  return (
    <div className="mt-4 flex flex-wrap gap-2">
      <Button variant="solid" disabled={isSaving} onClick={() => void save()}>
        <Download aria-hidden="true" />
        <span>Save file</span>
      </Button>
      <Button
        variant="outline"
        onClick={() => void openCurrentSheet(editor, settings)}
      >
        <Image aria-hidden="true" />
        Open image
      </Button>
    </div>
  );
}

/** Kept while the dialog is closed, as the old app did. */
function useExportChoices() {
  const [range, setRange] = useState<Range>('one');
  const [format, setFormat] = useState<ExportFormat>('jpg');
  const [sizeIndex, setSizeIndex] = useState(0);
  return { range, setRange, format, setFormat, sizeIndex, setSizeIndex };
}

function ExportBody({
  choices,
}: {
  choices: ReturnType<typeof useExportChoices>;
}) {
  const editor = useEditor();
  const project = useEditorState((state) => state.project);
  const edgeSaveCount = edgeSaveCountStore.use();
  const sheets = getExportableSheets(
    project,
    editor.photoLibrary.previewSource,
  );
  const hasMany = sheets.length > 1;
  // With one Sheet left there is nothing to choose.
  if (!hasMany && choices.range === 'all') choices.setRange('one');
  const isAll = hasMany && choices.range === 'all';
  const sizes = getExportSizes(project.sheetStyle);
  const settings = { size: sizes[choices.sizeIndex], format: choices.format };
  const is4x6 = project.sheetStyle.paperSizeId === '4x6in';
  const toggleBorderless = () => {
    editor.store.changeProject((current) => ({
      ...current,
      sheetStyle: {
        ...current.sheetStyle,
        isBorderlessPrint: !current.sheetStyle.isBorderlessPrint,
      },
    }));
    editor.startCrossfade(160);
    editor.store.commitChange();
    editor.requestDraw();
  };
  return (
    <>
      {hasMany && (
        <div>
          <p className={LABEL_CLASS}>Sheets</p>
          <SegmentedControl
            options={[
              { value: 'one', label: 'This sheet' },
              { value: 'all', label: 'All sheets' },
            ]}
            value={choices.range}
            onChange={choices.setRange}
          />
        </div>
      )}
      <p className={LABEL_CLASS}>Size</p>
      <select
        className="h-11 w-full rounded-[10px] border border-line bg-surface-raised px-3 text-[16px]"
        value={choices.sizeIndex}
        onChange={(event) => choices.setSizeIndex(event.target.selectedIndex)}
      >
        {sizes.map((size, index) => (
          <option key={index} value={index}>
            {size.label}
          </option>
        ))}
      </select>
      <p className={LABEL_CLASS}>Format</p>
      <SegmentedControl
        options={[
          { value: 'jpg', label: 'JPG' },
          { value: 'png', label: 'PNG' },
        ]}
        value={choices.format}
        onChange={choices.setFormat}
      />
      {is4x6 && <PhotoPaperOptions onToggleBorderless={toggleBorderless} />}
      {isAll ? (
        <ExportSheetList
          sheets={sheets}
          settings={settings}
          edgeSaveCount={edgeSaveCount}
        />
      ) : (
        <CurrentSheetButtons settings={settings} />
      )}
      <p className="mt-2.5 text-[13px] text-ink-muted">
        {getNote(isAll, is4x6 && project.sheetStyle.isBorderlessPrint)}
      </p>
    </>
  );
}

export function ExportDialog() {
  const choices = useExportChoices();
  return (
    <Dialog dialogId="export" title="Export">
      <ExportBody choices={choices} />
    </Dialog>
  );
}
