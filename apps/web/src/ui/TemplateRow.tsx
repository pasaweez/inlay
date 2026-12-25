import { Ellipsis } from 'lucide-react';
import { useRef } from 'react';
import { getLayout } from '../domain/catalog.ts';
import { getHeightToWidthRatio } from '../domain/paper.ts';
import type { Template } from '../domain/types.ts';
import { formatTemplateDetails } from './formatValues.ts';
import { LayoutIcon } from './LayoutIcon.tsx';
import { Button } from './shadcn/button.tsx';
import { Input } from './shadcn/input.tsx';

const ICON_LONG_SIDE_CSS_PX = 30;

function TemplateIcon({ template }: { template: Template }) {
  const ratio = getHeightToWidthRatio(template.sheetStyle);
  const side = ICON_LONG_SIDE_CSS_PX;
  return (
    <span className="grid size-8 flex-none place-items-center text-ink-muted">
      <LayoutIcon
        layout={getLayout(template.layoutId)}
        heightToWidthRatio={ratio}
        width={Math.round(ratio >= 1 ? side / ratio : side)}
        height={Math.round(ratio >= 1 ? side : side * ratio)}
      />
    </span>
  );
}

/** Enter or leaving the field keeps the new name. Escape drops it. */
function RenameInput({
  name,
  onEnd,
}: {
  name: string;
  onEnd: (newName: string | null) => void;
}) {
  // The blur that follows Enter or Escape must not count.
  const isDone = useRef(false);
  const end = (newName: string | null) => {
    if (isDone.current) return;
    isDone.current = true;
    onEnd(newName);
  };
  return (
    <Input
      className="-mt-0.5 mb-0.5 h-9 text-[15px]"
      defaultValue={name}
      maxLength={40}
      aria-label="Template name"
      ref={(input) => {
        input?.focus();
        input?.select();
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== 'Escape') return;
        event.preventDefault();
        // Escape must not close the dialog too.
        event.stopPropagation();
        end(event.key === 'Enter' ? event.currentTarget.value.trim() : null);
      }}
      onBlur={(event) => end(event.currentTarget.value.trim())}
    />
  );
}

export function TemplateRow({
  template,
  isRenaming,
  onRenameEnd,
  onUse,
  onMore,
}: {
  template: Template;
  isRenaming: boolean;
  onRenameEnd: (newName: string | null) => void;
  onUse: () => void;
  onMore: (anchor: Element) => void;
}) {
  return (
    <div className="flex items-center gap-3 border-b border-line py-2">
      <TemplateIcon template={template} />
      <div className="flex-1 text-[15px]">
        {isRenaming ? (
          <RenameInput name={template.name} onEnd={onRenameEnd} />
        ) : (
          <span>{template.name}</span>
        )}
        <small className="block text-[11px] text-ink-muted">
          {formatTemplateDetails(template)}
        </small>
      </div>
      <Button variant="outline" className="h-10 px-[14px]" onClick={onUse}>
        Use
      </Button>
      <button
        type="button"
        className="grid size-10 flex-none place-items-center rounded-full"
        aria-label={`More for ${template.name}`}
        onClick={(event) => onMore(event.currentTarget)}
      >
        <Ellipsis aria-hidden="true" />
      </button>
    </div>
  );
}
