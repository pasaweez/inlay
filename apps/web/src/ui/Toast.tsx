import type { ToastAction } from '../editor/createEditor.ts';
import { createValueStore } from './createValueStore.ts';

const MESSAGE_DURATION_MS = 2600;
// Longer, so that there is time to reach the button.
const ACTION_DURATION_MS = 5000;

interface ToastState {
  message: string;
  action: ToastAction | undefined;
  isShown: boolean;
}

const toastStore = createValueStore<ToastState>({
  message: '',
  action: undefined,
  isShown: false,
});
let hideTimer: ReturnType<typeof setTimeout> | undefined;

/** The text stays after the Toast has faded, so it fades with its words. */
const hideToast = () =>
  toastStore.set((toast) => ({ ...toast, isShown: false }));

export function showToast(message: string, action?: ToastAction): void {
  toastStore.set({ message, action, isShown: true });
  clearTimeout(hideTimer);
  hideTimer = setTimeout(
    hideToast,
    action ? ACTION_DURATION_MS : MESSAGE_DURATION_MS,
  );
}

const TOAST_CLASS =
  'fixed top-[calc(env(safe-area-inset-top)+104px)] left-1/2 z-80 max-w-[90vw] rounded-full bg-solid text-center text-[13px] text-solid-ink [transition:opacity_.2s_var(--ease-app),transform_.2s_var(--ease-app)]';

/**
 * The last element with the role status. An open Dialog blocks taps outside it and hides what it
 * covers from screen readers: pointer-events and aria-live keep the Toast usable.
 */
export function Toast() {
  const { message, action, isShown } = toastStore.use();
  const shownClass = isShown
    ? 'opacity-100 [transform:translate(-50%,0)]'
    : 'opacity-0 pointer-events-none [transform:translate(-50%,-8px)]';
  const layoutClass = action
    ? `flex items-center gap-3 py-1 pr-1 pl-4 ${isShown ? 'pointer-events-auto' : ''}`
    : 'pointer-events-none px-4 py-[9px]';
  return (
    <div
      className={`${TOAST_CLASS} ${layoutClass} ${shownClass}`}
      role="status"
      aria-live="polite"
    >
      {message}
      {action && (
        <button
          type="button"
          className="h-8 rounded-full bg-[rgba(127,127,127,.28)] px-[14px] text-[13px] font-medium text-inherit"
          onClick={() => {
            hideToast();
            action.run();
          }}
        >
          {action.label}
        </button>
      )}
    </div>
  );
}
