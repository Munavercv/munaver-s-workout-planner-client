import Image from 'next/image';
import { Check } from 'lucide-react';
import { Reveal } from '@/components/landing/reveal';

/** Hero artwork: a cut-out rider over a slanted block, and a sample ride that ticks itself off. */
export function HeroVisual() {
  return (
    <div className="relative flex items-end pt-14 lg:pt-6">
      <div
        className="absolute inset-y-0 left-0 w-screen motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-right-40 motion-safe:fill-mode-both motion-safe:duration-1000 lg:top-[8%]"
        aria-hidden
      >
        <div className="size-full origin-bottom -skew-x-[20deg] rounded-tl-[4rem] bg-[linear-gradient(90deg,transparent_18%,rgb(255_255_255/.1)_18%_25%,transparent_25%_30%,rgb(255_255_255/.07)_30%_33%,transparent_33%),linear-gradient(160deg,oklch(0.6_0.13_163),oklch(0.42_0.095_166))]" />
      </div>

      {/* Photo: Oleg Kukharuk on Unsplash (aKrqZqpZgDE), background removed, jersey recoloured. */}
      <div className="relative mx-auto w-full max-w-xl pb-5 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-left-40 motion-safe:fill-mode-both motion-safe:delay-300 motion-safe:duration-1000 lg:-mr-8 lg:ml-auto lg:w-[min(100%+2rem,max(100svh,36rem)-13rem)] lg:max-w-none lg:shrink-0 lg:pb-8">
        <div className="absolute inset-x-[4%] bottom-3 h-6 rounded-[50%] bg-black/50 blur-md lg:bottom-5" aria-hidden />
        <Image
          src="/landing/rider-emerald.webp"
          alt="Road cyclist in a racing position"
          width={1271}
          height={1247}
          priority
          sizes="(min-width: 64rem) 50vw, 36rem"
          className="relative h-auto w-full motion-safe:animate-ride"
        />
      </div>

      <Reveal className="absolute left-0 top-6 lg:-left-6 lg:top-[17%]" aria-hidden>
        <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-background/90 p-3 pr-5 shadow-2xl md:p-4 md:pr-6">
          <span className="relative size-9 shrink-0 rounded-full border border-white/25">
            <span
              className="reveal-dot absolute -inset-px flex items-center justify-center rounded-full bg-primary text-primary-foreground"
              style={{ transitionDelay: '1500ms' }}
            >
              <Check className="size-5" strokeWidth={3} />
            </span>
          </span>
          <span>
            <span className="block font-semibold">Endurance ride</span>
            <span className="block text-sm text-muted-foreground">42 km</span>
          </span>
        </div>
      </Reveal>
    </div>
  );
}
