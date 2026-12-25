// The system file dialog. iOS opens its photo menu from the position of the file input,
// so the input moves to what the user tapped before it is clicked.

export interface RectCssPx {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface PickTarget {
  cellIndex: number;
  isReplacing: boolean;
}

// The box of a tap that hit no button. moveInputToCell() knows such a tap by this size.
const TAP_SIDE_CSS_PX = 44;

let lastTapRectCssPx: RectCssPx | null = null;
let photoInput: HTMLInputElement | null = null;
let getCellRectCssPx: (cellIndex: number) => RectCssPx | null = () => null;
let pickTarget: PickTarget = { cellIndex: 0, isReplacing: false };

function recordTap(event: PointerEvent): void {
  const control =
    event.target instanceof Element
      ? event.target.closest('button,label')
      : null;
  lastTapRectCssPx = control
    ? control.getBoundingClientRect()
    : {
        left: event.clientX - TAP_SIDE_CSS_PX / 2,
        top: event.clientY - TAP_SIDE_CSS_PX / 2,
        width: TAP_SIDE_CSS_PX,
        height: TAP_SIDE_CSS_PX,
      };
}

/** Listens in the capture phase, so that a control that stops the event still counts. */
export function watchTaps(): () => void {
  addEventListener('pointerdown', recordTap, true);
  return () => removeEventListener('pointerdown', recordTap, true);
}

export function setPhotoInput(input: HTMLInputElement | null): void {
  photoInput = input;
}

export function setCellRectReader(read: typeof getCellRectCssPx): void {
  getCellRectCssPx = read;
}

/** Gives the input the box of rect, or of the last tap, so the system menu grows out of that shape. */
export function moveInputToRect(
  input: HTMLInputElement,
  rect: RectCssPx | null = null,
): void {
  const box = rect ??
    lastTapRectCssPx ?? {
      left: innerWidth / 2 - TAP_SIDE_CSS_PX / 2,
      top: innerHeight / 2 - TAP_SIDE_CSS_PX / 2,
      width: TAP_SIDE_CSS_PX,
      height: TAP_SIDE_CSS_PX,
    };
  Object.assign(input.style, {
    left: `${Math.round(box.left)}px`,
    top: `${Math.round(box.top)}px`,
    width: `${Math.max(1, Math.round(box.width))}px`,
    height: `${Math.max(1, Math.round(box.height))}px`,
  });
}

/** A tap on the canvas has no control, so the input takes the box of the Cell. */
export function openPhotoPicker(cellIndex: number, isReplacing = false): void {
  if (!photoInput) return;
  pickTarget = { cellIndex, isReplacing };
  // Empty, so that the same file can be chosen twice in a row.
  photoInput.value = '';
  const isTapOnNoControl =
    lastTapRectCssPx?.width === TAP_SIDE_CSS_PX &&
    lastTapRectCssPx.height === TAP_SIDE_CSS_PX;
  const cellRect =
    !isReplacing && isTapOnNoControl ? getCellRectCssPx(cellIndex) : null;
  moveInputToRect(photoInput, cellRect);
  photoInput.click();
}

export const getPickTarget = () => pickTarget;
