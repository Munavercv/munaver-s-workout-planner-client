'use client';

import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Responsive overlay: a bottom sheet on phones, a centred dialog from `md` up.
 * Pure CSS, so there's no layout flash or hydration mismatch.
 *
 *   <Sheet open={open} onOpenChange={setOpen}>
 *     <SheetContent title="Edit item" size="lg">…</SheetContent>
 *   </Sheet>
 */
export function Sheet(props) {
  return <DialogPrimitive.Root {...props} />;
}

export const SheetTrigger = DialogPrimitive.Trigger;
export const SheetClose = DialogPrimitive.Close;

const SIZES = { sm: 'md:max-w-sm', md: 'md:max-w-lg', lg: 'md:max-w-2xl' };

export function SheetContent({ title, description, size = 'md', className, children, footer }) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0" />
      <DialogPrimitive.Popup
        className={cn(
          'fixed z-50 flex flex-col bg-background text-foreground shadow-xl outline-none',
          // Phone: bottom sheet
          'inset-x-0 bottom-0 max-h-[92dvh] rounded-t-2xl border-t transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] data-ending-style:translate-y-full data-starting-style:translate-y-full',
          // Desktop: centred dialog
          'md:inset-auto md:top-1/2 md:left-1/2 md:max-h-[85dvh] md:w-[calc(100%-2rem)] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-2xl md:border md:transition-[opacity,scale] md:duration-150 md:data-ending-style:translate-y-[-50%] md:data-ending-style:scale-95 md:data-ending-style:opacity-0 md:data-starting-style:translate-y-[-50%] md:data-starting-style:scale-95 md:data-starting-style:opacity-0',
          SIZES[size],
          className,
        )}
      >
        {/* Grab handle (phone only) */}
        <div className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-muted md:hidden" aria-hidden />
        <div className="flex shrink-0 items-start justify-between gap-3 px-5 pt-3 pb-2 md:pt-5">
          <div className="min-w-0">
            <DialogPrimitive.Title className="text-base font-semibold leading-tight md:text-lg">
              {title}
            </DialogPrimitive.Title>
            {description && (
              <DialogPrimitive.Description className="mt-1 text-sm text-muted-foreground">
                {description}
              </DialogPrimitive.Description>
            )}
          </div>
          <DialogPrimitive.Close
            aria-label="Close"
            className="-mr-2 -mt-1 flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="size-5" aria-hidden />
          </DialogPrimitive.Close>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5">{children}</div>
        {footer && (
          <div
            className="shrink-0 border-t bg-background px-5 py-3 md:rounded-b-2xl"
            style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
          >
            {footer}
          </div>
        )}
      </DialogPrimitive.Popup>
    </DialogPrimitive.Portal>
  );
}
