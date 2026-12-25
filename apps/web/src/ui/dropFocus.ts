// The old app built its buttons again after a change, so the pressed button lost the focus.
// React keeps the button. Without this, a focus ring would show and Space would press it again.
export function dropFocusInside(container: Element | null): void {
  const focused = document.activeElement;
  if (focused instanceof HTMLElement && container?.contains(focused))
    focused.blur();
}
