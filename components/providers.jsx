'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from 'next-themes';
import { Toaster } from '@/components/ui/sonner';
import { ApiError } from '@/lib/api';

/** Session expired / account deactivated: go to login (once). */
function handleAuthError(error) {
  if (!(error instanceof ApiError) || error.status !== 401) return;
  const { pathname, search } = window.location;
  if (pathname.startsWith('/login') || pathname.startsWith('/register')) return;
  window.location.assign(`/login?next=${encodeURIComponent(pathname + search)}`);
}

/**
 * iOS zooms the page in when a field with text under 16px gets focus. `maximum-scale=1` stops
 * that, and iOS still allows pinch-zoom. iOS only: elsewhere it would disable pinch-zoom.
 */
function NoFocusZoom() {
  const pathname = usePathname();
  useEffect(() => {
    const { userAgent, maxTouchPoints } = navigator;
    // iPads identify as Macs, but Macs have no touch screen.
    const ios = /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
    const meta = document.querySelector('meta[name="viewport"]');
    if (ios && meta && !meta.content.includes('maximum-scale')) meta.content += ', maximum-scale=1';
  }, [pathname]);
  return null;
}

export function Providers({ children }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        queryCache: new QueryCache({ onError: handleAuthError }),
        mutationCache: new MutationCache({ onError: handleAuthError }),
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            refetchOnWindowFocus: true,
            retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 2,
          },
        },
      }),
  );

  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <QueryClientProvider client={queryClient}>
        <NoFocusZoom />
        {children}
        <Toaster position="top-center" />
      </QueryClientProvider>
    </ThemeProvider>
  );
}
