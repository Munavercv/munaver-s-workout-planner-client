'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CircleCheck, Flame, Trophy } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Progress } from '@/components/ui/progress';
import { WeekRing } from '@/components/progress-strip';
import { api } from '@/lib/api';
import { XP_PER_WORKOUT, celebrationFor } from '@/lib/game';
import { keys } from '@/lib/queries';

const simpleToast = () => toast.success(`Workout logged · +${XP_PER_WORKOUT} XP`);

// Without a provider (back-filling from History) a finished workout just gets a toast.
const CelebrationContext = createContext(simpleToast);

/** Returns `celebrate({ extra })`: call it once a finished workout has been saved. */
export const useCelebrate = () => useContext(CelebrationContext);

const COLORS = ['bg-primary', 'bg-amber-400', 'bg-sky-400', 'bg-rose-400'];

/** One short burst from behind the icon. Positions are fixed, so it needs no randomness. */
function Confetti() {
  return (
    <span className="pointer-events-none absolute left-1/2 top-16 motion-reduce:hidden" aria-hidden>
      {Array.from({ length: 24 }, (_, i) => {
        const angle = (i / 24) * 2 * Math.PI;
        const reach = 90 + ((i * 37) % 70);
        return (
          <span
            key={i}
            className={`absolute h-2.5 w-1.5 animate-confetti rounded-[2px] ${COLORS[i % COLORS.length]}`}
            style={{
              '--x': `${Math.round(Math.cos(angle) * reach)}px`,
              '--y': `${Math.round(Math.sin(angle) * reach)}px`,
              '--spin': `${180 + ((i * 97) % 360)}deg`,
              animationDelay: `${(i % 4) * 40}ms`,
            }}
          />
        );
      })}
    </span>
  );
}

function CelebrationBody({ stats, extra }) {
  const { headline, leveledUp, before, after } = celebrationFor(stats, { extra });
  const [value, setValue] = useState(before.progress);
  // Fill the bar just after the dialog appears, so the gain is seen. A new level fills it up.
  useEffect(() => {
    const timer = setTimeout(() => setValue(leveledUp ? 100 : after.progress), 350);
    return () => clearTimeout(timer);
  }, [leveledUp, after.progress]);

  const Icon = leveledUp ? Trophy : CircleCheck;
  const { currentStreak: streak, thisWeek } = stats;
  return (
    <>
      <Confetti />
      <div className="relative flex flex-col items-center text-center">
        <span className="flex size-20 items-center justify-center rounded-full bg-primary/10 text-primary motion-safe:animate-pop">
          <Icon className="size-10" aria-hidden />
        </span>
        <DialogTitle className="mt-4 text-2xl font-semibold tracking-tight">{headline}</DialogTitle>
        <DialogDescription className="mt-1 text-base font-medium text-primary">+{XP_PER_WORKOUT} XP</DialogDescription>
      </div>

      <div>
        <p className="mb-2 flex items-baseline justify-between gap-3">
          <span className="font-semibold">Level {after.level}</span>
          <span className="text-xs tabular-nums text-muted-foreground">
            {after.xpToNext} XP to level {after.level + 1}
          </span>
        </p>
        <Progress
          value={value}
          aria-label="Level progress"
          className="**:data-[slot=progress-indicator]:duration-700 **:data-[slot=progress-track]:h-2"
        />
      </div>

      <div className="flex justify-center gap-8">
        {streak > 0 && (
          <p className="flex items-center gap-2 font-medium">
            <Flame className="size-6 fill-primary/25 text-primary" aria-hidden /> {streak}-day streak
          </p>
        )}
        {thisWeek.planned > 0 && (
          <p className="flex items-center gap-2 font-medium">
            <WeekRing stats={stats} />
            <span className="sr-only">
              {thisWeek.completed} of {thisWeek.planned} sessions done
            </span>
            this week
          </p>
        )}
      </div>

      <DialogClose render={<Button className="h-12 w-full text-base" />}>Continue</DialogClose>
    </>
  );
}

export function CelebrationProvider({ children }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState(null); // kept while the dialog animates out

  const celebrate = useCallback(
    async ({ extra = false } = {}) => {
      try {
        const stats = await qc.fetchQuery({
          queryKey: keys.stats,
          queryFn: () => api.get('/stats').then((d) => d.stats),
          staleTime: 0,
        });
        setResult({ stats, extra });
        setOpen(true);
      } catch {
        simpleToast(); // the workout is saved; only the numbers are missing
      }
    },
    [qc],
  );

  return (
    <CelebrationContext.Provider value={celebrate}>
      {children}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent showCloseButton={false} className="gap-6 rounded-3xl p-6">
          {result && <CelebrationBody {...result} />}
        </DialogContent>
      </Dialog>
    </CelebrationContext.Provider>
  );
}
