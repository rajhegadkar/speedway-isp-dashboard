'use client';

import { useEffect, useRef } from 'react';

let openCount = 0;
const escStack: Array<() => void> = [];

/**
 * Shared modal / drawer behaviour:
 *  - locks background scrolling while open (supports nested modals)
 *  - closes the top-most open modal on Escape
 */
export function useModalBehavior(isOpen: boolean, onClose?: () => void) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;

    const handler = () => closeRef.current?.();
    escStack.push(handler);
    openCount += 1;
    document.body.classList.add('scroll-locked');

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && escStack[escStack.length - 1] === handler) {
        e.stopPropagation();
        handler();
      }
    };
    document.addEventListener('keydown', onKey);

    return () => {
      document.removeEventListener('keydown', onKey);
      const idx = escStack.lastIndexOf(handler);
      if (idx !== -1) escStack.splice(idx, 1);
      openCount = Math.max(0, openCount - 1);
      if (openCount === 0) document.body.classList.remove('scroll-locked');
    };
  }, [isOpen]);
}
