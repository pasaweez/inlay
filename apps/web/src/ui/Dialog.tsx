// The frame of the four dialogs: backdrop, card, title, and close button.
import { X } from 'lucide-react';
import {
  useState,
  useSyncExternalStore,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { closeDialog, dialogStore, type DialogId } from './openLayers.ts';
import { Button } from './shadcn/button.tsx';
import {
  Dialog as DialogRoot,
  DialogContent,
  DialogPortal,
  DialogTitle,
} from './shadcn/dialog.tsx';
import { useLingering, type Presence } from './useLingering.ts';

const CLOSE_DURATION_MS = 180;

const prevent = (event: Event) => event.preventDefault();

function getMotionClasses(presence: Presence) {
  if (presence === 'closing')
    return {
      backdrop: 'pointer-events-none [animation:fo_.18s_forwards]',
      card: '[animation:dn2_.18s_ease-in_forwards]',
    };
  return {
    backdrop: '[animation:fi_.2s]',
    card: '[animation:up_.24s_var(--ease-app)]',
  };
}

function DialogFrame({
  title,
  presence,
  onClose,
  children,
}: {
  title: string;
  presence: Presence;
  onClose: () => void;
  children: ReactNode;
}) {
  const motion = getMotionClasses(presence);
  const closeOnBackdrop = (event: MouseEvent) => {
    if (event.target === event.currentTarget) onClose();
  };
  return (
    // Not modal: focus, Escape, and the Toast work as before.
    <DialogContent
      aria-modal="true"
      aria-describedby={undefined}
      tabIndex={-1}
      className={`fixed inset-0 z-60 flex items-end justify-center [background:rgba(0,0,0,.45)] min-[700px]:items-center ${motion.backdrop}`}
      onClick={closeOnBackdrop}
      onOpenAutoFocus={prevent}
      onCloseAutoFocus={prevent}
      onEscapeKeyDown={prevent}
      onPointerDownOutside={prevent}
      onInteractOutside={prevent}
    >
      <div
        className={`max-h-[90svh] w-full max-w-[520px] overflow-auto rounded-t-[16px] bg-surface-raised px-4 pt-4 pb-[calc(env(safe-area-inset-bottom)+16px)] select-text min-[700px]:rounded-[16px] ${motion.card}`}
      >
        <div className="mb-2.5 flex items-center justify-between">
          <DialogTitle asChild>
            <h2 className="m-0 text-[20px] font-medium">{title}</h2>
          </DialogTitle>
          <Button variant="close" aria-label="Close" onClick={onClose}>
            <X aria-hidden="true" />
          </Button>
        </div>
        {children}
      </div>
    </DialogContent>
  );
}

/** The body is mounted only while the dialog is on the screen. */
export function Dialog({
  dialogId,
  title,
  children,
}: {
  dialogId: DialogId;
  title: string;
  children: ReactNode;
}) {
  const openDialogs = useSyncExternalStore(
    dialogStore.subscribe,
    dialogStore.get,
  );
  const presence = useLingering(
    openDialogs.includes(dialogId),
    CLOSE_DURATION_MS,
  );
  const [host, setHost] = useState<HTMLElement | null>(null);
  return (
    <>
      {/* Keeps the old order in the document: the dialogs come before the Toast. */}
      <div ref={setHost} className="contents" />
      {host && presence !== 'closed' && (
        <DialogRoot open modal={false}>
          <DialogPortal container={host}>
            <DialogFrame
              title={title}
              presence={presence}
              onClose={() => closeDialog(dialogId)}
            >
              {children}
            </DialogFrame>
          </DialogPortal>
        </DialogRoot>
      )}
    </>
  );
}
