import { sessionTypeIcon } from '@/lib/session-types';
import { cn } from '@/lib/utils';

export function SessionTypeBadge({ type, className }) {
  const Icon = sessionTypeIcon(type);
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center gap-1 rounded-full bg-muted px-2 text-xs font-medium text-muted-foreground',
        className,
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      {type}
    </span>
  );
}
