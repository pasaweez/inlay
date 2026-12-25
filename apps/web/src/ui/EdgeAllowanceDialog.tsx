import { Download, Image, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { STANDARD_EDGE_ALLOWANCE } from '../domain/catalog.ts';
import type { Sides } from '../domain/types.ts';
import { useEditor } from '../editor/useEditor.ts';
import { saveFile } from '../export/saveFile.ts';
import { createEdgeTestSheet } from '../export/testSheets.ts';
import { Dialog } from './Dialog.tsx';
import { edgeSaveCountStore } from './edgeSaveCount.ts';
import { EdgeStepper, MAX_EDGE_MM } from './EdgeStepper.tsx';
import { showTestSheet } from './exportActions.ts';
import { closeDialog } from './openLayers.ts';
import { Button } from './shadcn/button.tsx';
import { showToast } from './Toast.tsx';
import { EDGE_FIELDS } from './toolDefinitions.ts';

// More than this between two opposite sides, and the paper likely sits off center.
const OFF_CENTER_MM = 1.5;

function getWarning({ top, right, bottom, left }: Sides<number>): string {
  if ([top, right, bottom, left].some((value) => value >= MAX_EDGE_MM))
    return 'If every bar touches the edge, the print was scaled. Turn off any fit-to-page setting.';
  if (
    Math.abs(top - bottom) > OFF_CENTER_MM ||
    Math.abs(left - right) > OFF_CENTER_MM
  )
    return 'The paper may sit a little off center. Inlay uses your numbers as entered.';
  return '';
}

function TestSheetSteps() {
  const [isSaving, setIsSaving] = useState(false);
  const save = async () => {
    setIsSaving(true);
    try {
      saveFile(await createEdgeTestSheet(), 'inlay-edge-test-4x6.jpg');
    } finally {
      setIsSaving(false);
    }
  };
  return (
    <ol className="steps mt-1 grid list-none gap-3 py-0 pr-0 pl-[1.2em] text-[13px] text-ink-muted">
      <li>
        <div>
          Save the test sheet.
          <div className="mt-2 flex flex-wrap gap-2">
            <Button
              variant="outline"
              disabled={isSaving}
              onClick={() => void save()}
            >
              <Download aria-hidden="true" />
              <span>Save test sheet</span>
            </Button>
            <Button
              variant="outline"
              onClick={() => void showTestSheet(createEdgeTestSheet)}
            >
              <Image aria-hidden="true" />
              Open image
            </Button>
          </div>
        </div>
      </li>
      <li>
        <div>
          Print it borderless on 4×6 paper, the same way you print your photos.
        </div>
      </li>
      <li>
        <div>
          On each edge, find the first bar with white between it and the paper
          edge. Enter its number.
        </div>
      </li>
    </ol>
  );
}

/** Mounted each time the dialog opens, so it starts from the saved numbers. */
function EdgeAllowanceBody() {
  const editor = useEditor();
  const [sidesMm, setSidesMm] = useState(
    () => editor.getEdgeAllowance().sidesMm,
  );
  const save = () => {
    if (!editor.setEdgeAllowance({ sidesMm, isMeasured: true }))
      return showToast("Couldn't save the edge allowance in this browser.");
    edgeSaveCountStore.set((count) => count + 1);
    closeDialog('edgeAllowance');
    showToast('Edge allowance saved');
  };
  return (
    <>
      <p className="text-[13px] text-ink-muted">
        Borderless printing trims a little off each edge. Print the test sheet
        once to measure how much.
      </p>
      <TestSheetSteps />
      <div className="mt-3.5 grid grid-cols-2 gap-x-4 gap-y-2.5">
        {EDGE_FIELDS.map(({ side, name }) => (
          <EdgeStepper
            key={side}
            name={name}
            valueMm={sidesMm[side]}
            onChange={(valueMm) =>
              setSidesMm((current) => ({ ...current, [side]: valueMm }))
            }
          />
        ))}
      </div>
      <p className="mt-2 min-h-4 text-[12px] text-warning" aria-live="polite">
        {getWarning(sidesMm)}
      </p>
      <div className="mt-4 flex items-center justify-between gap-2">
        <Button
          variant="outline"
          onClick={() => setSidesMm(STANDARD_EDGE_ALLOWANCE.sidesMm)}
        >
          <RotateCcw aria-hidden="true" />
          Use standard
        </Button>
        <Button variant="solid" onClick={save}>
          Save
        </Button>
      </div>
    </>
  );
}

export function EdgeAllowanceDialog() {
  return (
    <Dialog dialogId="edgeAllowance" title="Edge allowance">
      <EdgeAllowanceBody />
    </Dialog>
  );
}
