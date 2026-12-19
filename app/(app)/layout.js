import { BottomNav } from '@/components/bottom-nav';
import { SideNav } from '@/components/side-nav';

/**
 * Authenticated app shell.
 * Phone: content + fixed bottom tabs. Tablet/desktop (md+): fixed left sidebar.
 */
export default function AppLayout({ children }) {
  return (
    <div className="min-h-dvh pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0 md:pl-60">
      <SideNav />
      {children}
      <BottomNav />
    </div>
  );
}
