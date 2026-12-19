import { cn } from '@/lib/utils';

const WIDTHS = {
  default: 'md:max-w-3xl', // forms, single-column pages
  wide: 'md:max-w-5xl', // grids, master–detail, calendars
};

/** Responsive page container: phone-width on mobile, wider on tablet/desktop. */
export function Container({ as: Tag = 'div', size = 'default', className, ...props }) {
  return (
    <Tag
      className={cn('mx-auto w-full max-w-md px-4 md:px-8', WIDTHS[size], className)}
      {...props}
    />
  );
}
