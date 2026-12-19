import { Dumbbell } from 'lucide-react';

/** Public auth pages: centred card, comfortable on phone and desktop. */
export default function AuthLayout({ children }) {
  return (
    <main
      className="flex min-h-dvh flex-col items-center justify-center bg-muted/40 px-4 py-10"
      style={{ paddingTop: 'max(2.5rem, env(safe-area-inset-top))' }}
    >
      <div className="mb-8 flex items-center gap-2 text-lg font-semibold">
        <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <Dumbbell className="size-5" aria-hidden />
        </span>
        Planner
      </div>
      <div className="w-full max-w-sm rounded-2xl border bg-background p-6 shadow-sm sm:p-8">
        {children}
      </div>
    </main>
  );
}
