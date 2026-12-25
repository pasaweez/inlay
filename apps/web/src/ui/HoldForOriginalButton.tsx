// Shows the Sheet without Adjustments for as long as the button is held.
import { SquareSplitHorizontal } from 'lucide-react';
import type { KeyboardEvent, PointerEvent, Ref } from 'react';
import { getCurrentSheet, hasPhotos } from '../domain/project.ts';
import { useEditor, useEditorState } from '../editor/useEditor.ts';

const isHoldKey = (event: KeyboardEvent) =>
  event.key === ' ' || event.key === 'Enter';

export function HoldForOriginalButton({
  ref,
}: {
  ref: Ref<HTMLButtonElement>;
}) {
  const { actions, requestDraw } = useEditor();
  const isShowing = useEditorState((state) => state.isShowingOriginal);
  const isDisabled = useEditorState(
    (state) => !hasPhotos(getCurrentSheet(state.project)),
  );
  const show = (isShown: boolean) => {
    actions.setIsShowingOriginal(isShown);
    requestDraw();
  };
  const hide = () => show(false);
  return (
    <button
      ref={ref}
      type="button"
      data-hold-button
      className={`hold-button ${isShowing ? 'text-brand bg-surface-pressed' : 'text-ink-muted'}`}
      aria-label="Hold to see the original"
      title="Hold to see the original (\)"
      disabled={isDisabled}
      onPointerDown={(event: PointerEvent<HTMLButtonElement>) => {
        event.preventDefault();
        event.stopPropagation();
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // The pointer is already gone.
        }
        show(true);
      }}
      onPointerUp={hide}
      onPointerCancel={hide}
      onLostPointerCapture={hide}
      onContextMenu={(event) => event.preventDefault()}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (!isHoldKey(event) || event.repeat) return;
        event.preventDefault();
        show(true);
      }}
      onKeyUp={(event) => {
        if (isHoldKey(event)) hide();
      }}
      onBlur={hide}
    >
      <SquareSplitHorizontal aria-hidden="true" className="!size-4" />
      Hold for original
    </button>
  );
}
