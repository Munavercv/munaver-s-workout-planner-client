import { Bebas_Neue } from 'next/font/google';
import Link from 'next/link';
import { CalendarDays, Dumbbell, FileUp, ListChecks, TrendingUp } from 'lucide-react';
import { ExampleWeek } from '@/components/landing/example-week';
import { HeroVisual } from '@/components/landing/hero-visual';
import { Reveal } from '@/components/landing/reveal';
import { buttonVariants } from '@/components/ui/button';
import { PRESET_SESSION_TYPES, sessionTypeIcon } from '@/lib/session-types';
import { cn } from '@/lib/utils';

const display = Bebas_Neue({ subsets: ['latin'], weight: '400' });
const heading = `${display.className} uppercase italic!`;

export const metadata = {
  title: 'Planner: ride, run, repeat',
  description: 'Plan your rides and runs, log what you actually did and keep the streak alive.',
};

export const viewport = { themeColor: '#0a0a0a' };

const HEADLINE = ['Ride.', 'Run.', 'Repeat.'];

const FEATURES = [
  {
    icon: CalendarDays,
    title: 'Plan the week',
    text: 'Give each day its rides, runs and workouts, with a distance or time to aim for.',
  },
  {
    icon: ListChecks,
    title: 'Log the work',
    text: 'Tick it off and record what you really did. Move or skip a session when life gets in the way.',
  },
  {
    icon: FileUp,
    title: 'Bring in your rides',
    text: 'Import activity files from Strava or Komoot, with distance, time, elevation and heart rate.',
  },
  {
    icon: TrendingUp,
    title: 'See it add up',
    text: 'Streaks, levels, and your distance, time and elevation by week, month and year.',
  },
];

// Endurance sports first.
const SPORTS = [...new Set(['Running', 'Cycling', 'Hiking', 'Swimming', 'Walking', ...PRESET_SESSION_TYPES])];

const gutter = 'mx-auto w-full max-w-7xl px-5 md:px-10';
const pill = 'h-12 rounded-full px-7 text-base motion-safe:hover:-translate-y-0.5';

/** Endless strip of sports: two identical halves, shifted by exactly one half. */
function SportsStrip() {
  return (
    <div className="group relative overflow-hidden border-y border-white/10 bg-card py-5">
      <p className="sr-only">For {SPORTS.join(', ')} and your own session types.</p>
      <div
        className="flex w-max motion-safe:animate-marquee group-hover:[animation-play-state:paused]"
        aria-hidden
      >
        {Array.from({ length: 4 }, (_, copy) =>
          SPORTS.map((type) => {
            const Icon = sessionTypeIcon(type);
            return (
              <span
                key={`${copy}-${type}`}
                className={cn(heading, 'flex items-center gap-3 pr-12 text-2xl leading-none text-foreground/70 md:pr-16 md:text-3xl')}
              >
                <Icon className="size-6 text-primary md:size-7" />
                {type}
              </span>
            );
          }),
        )}
      </div>
    </div>
  );
}

/** Centred section title with a huge ghost word behind it. */
function SectionTitle({ ghost, eyebrow, children }) {
  return (
    <Reveal className="relative isolate py-8 text-center">
      <span
        className={cn(
          heading,
          'pointer-events-none absolute inset-x-0 top-1/2 -z-10 -translate-y-1/2 bg-linear-to-b from-white/[0.09] to-transparent bg-clip-text text-[clamp(8rem,26vw,20rem)] leading-none whitespace-nowrap text-transparent select-none',
        )}
        aria-hidden
      >
        {ghost}
      </span>
      <p className={cn(heading, 'text-xl tracking-wide text-primary md:text-2xl')}>{eyebrow}</p>
      <h2 className={cn(heading, 'mt-1 text-5xl leading-none text-balance md:text-7xl')}>{children}</h2>
    </Reveal>
  );
}

/** Public landing page. Signed-in visitors never see it: middleware.js sends them to /today. */
export default function LandingPage() {
  return (
    <div className="landing dark min-h-dvh overflow-x-clip bg-background text-foreground">
      {/* On desktop the hero and the strip below it (4.5rem) fill the window exactly. */}
      <div className="relative isolate flex flex-col overflow-hidden lg:h-[calc(100svh-4.5rem)] lg:max-h-[64rem] lg:min-h-[32rem]">
        <div
          className="absolute -left-60 -top-60 -z-10 size-[46rem] bg-[radial-gradient(closest-side,var(--primary),transparent)] opacity-15"
          aria-hidden
        />

        <header
          className={cn(gutter, 'relative z-10 flex items-center justify-between py-5')}
          style={{ paddingTop: 'max(1.25rem, env(safe-area-inset-top))' }}
        >
          <span className="flex items-center gap-2 text-lg font-semibold">
            <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Dumbbell className="size-5" aria-hidden />
            </span>
            Planner
          </span>
          <nav className="hidden gap-10 text-sm font-medium text-muted-foreground md:flex" aria-label="On this page">
            <a href="#features" className="transition-colors hover:text-foreground">
              What it does
            </a>
            <a href="#progress" className="transition-colors hover:text-foreground">
              Progress
            </a>
          </nav>
          <Link
            href="/login"
            className="flex h-11 items-center rounded-full border border-primary px-6 text-sm font-semibold transition-colors hover:bg-primary hover:text-primary-foreground"
          >
            Sign in
          </Link>
        </header>

        <main className={cn(gutter, 'grid min-h-0 flex-1 lg:grid-cols-2')}>
          <div className="self-center py-10 lg:py-4">
            <p className={cn(heading, 'text-2xl tracking-wide text-primary motion-safe:animate-in motion-safe:fade-in motion-safe:duration-700 md:text-3xl')}>
              Your training week
            </p>
            <h1 className={cn(heading, 'mt-1 text-[clamp(5rem,27vw,11rem)] leading-[0.88] lg:text-[clamp(4rem,min(12vw,(100svh-25.5rem)/2.64),12rem)]')}>
              {HEADLINE.map((line, i) => (
                // The last line glows, so its mask is widened to leave room for that.
                <span key={line} className={cn('block overflow-hidden', i === 2 && '-m-8 p-8')}>
                  <span
                    className={cn(
                      'block motion-safe:animate-rise',
                      i === 2 && 'text-[color-mix(in_oklab,var(--primary)_35%,white)] [text-shadow:0_0_28px_color-mix(in_oklab,var(--primary)_75%,transparent)]',
                    )}
                    style={{ animationDelay: `${i * 140}ms` }}
                  >
                    {line}{' '}
                  </span>
                </span>
              ))}
            </h1>
            <div className="motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-6 motion-safe:fill-mode-both motion-safe:delay-500 motion-safe:duration-700">
              <p className="mt-5 max-w-md text-lg text-pretty text-muted-foreground">
                Plan your rides and runs, log what you actually did and keep the streak alive.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/login" className={cn(buttonVariants(), pill, 'font-semibold')}>
                  Sign in
                </Link>
                <Link href="/register" className={cn(buttonVariants({ variant: 'ghost' }), pill)}>
                  I have an invite code
                </Link>
              </div>
            </div>
          </div>
          <HeroVisual />
        </main>
      </div>

      <SportsStrip />

      <section id="features" className={cn(gutter, 'scroll-mt-4 py-20 md:py-28')}>
        <SectionTitle ghost="Distance" eyebrow="What it does">
          Everything but the sweat
        </SectionTitle>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(({ icon: Icon, title, text }, i) => (
            <Reveal as="li" key={title} style={{ transitionDelay: `${i * 90}ms` }}>
              <div className="group relative h-full rounded-2xl border border-white/10 bg-card p-6 transition-transform duration-300 motion-safe:hover:-translate-y-2">
                <span
                  className="pointer-events-none absolute -inset-px rounded-2xl border border-primary bg-primary/5 opacity-0 shadow-[0_0_32px_-8px_var(--primary)] motion-safe:animate-spotlight"
                  style={{ animationDelay: `${i * 2.5}s` }}
                  aria-hidden
                />
                <span className="relative flex size-12 items-center justify-center rounded-full bg-primary/15 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                  <Icon className="size-6" aria-hidden />
                </span>
                <h3 className="relative mt-6 text-lg font-semibold">{title}</h3>
                <p className="relative mt-2 text-pretty text-muted-foreground">{text}</p>
              </div>
            </Reveal>
          ))}
        </ul>
      </section>

      <section id="progress" className={cn(gutter, 'scroll-mt-4 pb-20 md:pb-28')}>
        <SectionTitle ghost="Streak" eyebrow="Progress">
          Watch the week fill up
        </SectionTitle>
        <div className="mt-8">
          <ExampleWeek headingClass={heading} />
        </div>
      </section>

      <section className={gutter}>
        <Reveal className="relative isolate overflow-hidden rounded-3xl bg-primary px-6 py-14 text-primary-foreground md:px-14 md:py-20">
          <span className="absolute inset-y-0 right-[8%] -z-10 w-1/4 -skew-x-[24deg] bg-white/20" aria-hidden />
          <h2 className={cn(heading, 'text-[clamp(3.5rem,13vw,10rem)] leading-[0.9]')}>Today counts.</h2>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/login" className={cn(buttonVariants(), pill, 'bg-background font-semibold text-foreground hover:bg-background/85')}>
              Sign in
            </Link>
            <Link
              href="/register"
              className={cn(buttonVariants({ variant: 'ghost' }), pill, 'hover:bg-black/10 hover:text-primary-foreground dark:hover:bg-black/10')}
            >
              I have an invite code
            </Link>
          </div>
        </Reveal>
      </section>

      <footer
        className={cn(gutter, 'pt-10 text-sm text-muted-foreground')}
        style={{ paddingBottom: 'max(2.5rem, env(safe-area-inset-bottom))' }}
      >
        Planner is invite-only. Ask the admin for a code.
      </footer>
    </div>
  );
}
