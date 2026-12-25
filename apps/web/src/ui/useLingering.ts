import { useEffect, useState } from 'react';
import { isMotionReduced } from '../drawing/motion.ts';

export type Presence = 'open' | 'closing' | 'closed';

/** Keeps a layer on the screen while its closing motion plays. */
export function useLingering(
  isOpen: boolean,
  closeDurationMs: number,
): Presence {
  const [wasOpen, setWasOpen] = useState(isOpen);
  const [isClosing, setIsClosing] = useState(false);
  // Set during render, so that no frame shows the layer as already gone.
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    setIsClosing(!isOpen && !isMotionReduced());
  }
  useEffect(() => {
    if (!isClosing) return;
    const timer = setTimeout(() => setIsClosing(false), closeDurationMs);
    return () => clearTimeout(timer);
  }, [isClosing, closeDurationMs]);
  if (isOpen) return 'open';
  return isClosing ? 'closing' : 'closed';
}
