// The 4×6 paper options: borderless print, the Color Test Sheet, and the Edge Allowance.
import { ChevronRight, Crop, Palette, Ruler } from 'lucide-react';
import {
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react';
import { useEditor, useEditorState } from '../editor/useEditor.ts';
import { createPrintColorTestSheet } from './createTestSheets.ts';
import { showTestSheet } from './exportActions.ts';
import { formatEdgeAllowance } from './formatValues.ts';
import { openDialog } from './openLayers.ts';

function OptionRow({
  icon,
  name,
  detail,
  detailId,
  children,
  ...props
}: ComponentProps<'button'> & {
  icon: ReactNode;
  name: string;
  detail?: string;
  detailId?: string;
}) {
  return (
    <button
      type="button"
      className="flex min-h-[52px] w-full items-center gap-3 py-1.5 text-left"
      {...props}
    >
      {icon}
      <span className="grid flex-1 gap-0.5">
        <b className="text-[15px] font-medium">{name}</b>
        {detail && (
          <small
            id={detailId}
            className="text-[12px] leading-[1.3] text-ink-muted"
          >
            {detail}
          </small>
        )}
      </span>
      {children}
    </button>
  );
}

const ICON_CLASS = 'size-5 flex-none text-ink-muted';
const CHEVRON = <ChevronRight aria-hidden="true" className={ICON_CLASS} />;

function Switch() {
  return (
    <span
      aria-hidden="true"
      className="switch relative h-[26px] w-11 flex-none rounded-full bg-surface-pressed [transition:background_.2s] [[aria-checked=true]_&]:bg-brand"
    />
  );
}

/** Folds away when the print is not borderless. */
function EdgeAllowanceRow({ isShown }: { isShown: boolean }) {
  const { getEdgeAllowance } = useEditor();
  const ref = useRef<HTMLDivElement>(null);
  const [heightCssPx, setHeightCssPx] = useState<number>();
  useLayoutEffect(() => {
    setHeightCssPx(isShown ? ref.current!.scrollHeight : 0);
  }, [isShown]);
  return (
    <div
      ref={ref}
      className="overflow-hidden [transition:height_.2s_var(--ease-app),opacity_.2s]"
      style={{ height: heightCssPx, opacity: isShown ? 1 : 0 }}
      inert={!isShown}
    >
      <OptionRow
        icon={<Ruler aria-hidden="true" className={ICON_CLASS} />}
        name="Edge allowance"
        onClick={() => openDialog('edgeAllowance')}
      >
        <span className="font-mono text-[12px] leading-none font-medium whitespace-nowrap text-ink-muted">
          {formatEdgeAllowance(getEdgeAllowance())}
        </span>
        {CHEVRON}
      </OptionRow>
    </div>
  );
}

export function PhotoPaperOptions({
  onToggleBorderless,
}: {
  onToggleBorderless: () => void;
}) {
  const editor = useEditor();
  const isBorderless = useEditorState(
    (state) => state.project.sheetStyle.isBorderlessPrint,
  );
  return (
    <div>
      <p className="mt-3.5 mb-1.5 text-[11px] text-ink-muted">Photo paper</p>
      <OptionRow
        icon={<Crop aria-hidden="true" className={ICON_CLASS} />}
        name="Borderless 4×6 print"
        detail="Prints edge to edge without trimming your photo."
        detailId="borderless-detail"
        role="switch"
        aria-checked={isBorderless}
        aria-describedby="borderless-detail"
        onClick={onToggleBorderless}
      >
        <Switch />
      </OptionRow>
      <OptionRow
        icon={<Palette aria-hidden="true" className={ICON_CLASS} />}
        name="Color test sheet"
        detail="Print it, photograph it, and compare it with your screen."
        onClick={() =>
          void showTestSheet(() => createPrintColorTestSheet(editor))
        }
      >
        {CHEVRON}
      </OptionRow>
      <EdgeAllowanceRow isShown={isBorderless} />
    </div>
  );
}
