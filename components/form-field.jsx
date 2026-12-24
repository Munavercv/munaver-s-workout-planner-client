import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

/** Label + control + error/hint. Pass the control as children; wire `id` yourself. */
export function FormField({ id, label, error, hint, className, children }) {
  return (
    <div className={cn('space-y-2', className)}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

/** Shared sizing for touch-friendly inputs and buttons (44px tall, less on phones). */
export const fieldClass = 'h-10 md:h-11 text-base md:text-sm';
export const buttonClass = 'h-10 md:h-11 w-full text-base md:text-sm';

/** Apply server-side Zod `details` ([{path, message}]) onto react-hook-form fields. */
export function applyServerErrors(error, setError) {
  const details = Array.isArray(error?.details) ? error.details : [];
  let applied = false;
  for (const d of details) {
    if (d?.path) {
      setError(d.path, { type: 'server', message: d.message });
      applied = true;
    }
  }
  return applied;
}
