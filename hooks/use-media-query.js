'use client';

import { useSyncExternalStore } from 'react';

/**
 * Subscribe to a CSS media query. Returns false during SSR.
 * Used to swap phone bottom sheets (Drawer) for desktop dialogs.
 */
export function useMediaQuery(query) {
  return useSyncExternalStore(
    (onChange) => {
      const mql = window.matchMedia(query);
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Matches Tailwind's `md` breakpoint (768px). */
export const useIsDesktop = () => useMediaQuery('(min-width: 768px)');
