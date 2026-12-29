import { CalendarCheck, CalendarDays, ListChecks, PlayCircle, History, Settings, ShieldCheck } from 'lucide-react';

/** Main tabs: bottom bar on phones, sidebar on tablet/desktop. */
export const NAV_ITEMS = [
  { href: '/today', label: 'Today', icon: CalendarCheck },
  { href: '/plans', label: 'Plans', icon: ListChecks },
  { href: '/library', label: 'Library', icon: PlayCircle },
  { href: '/calendar', label: 'Calendar', icon: CalendarDays },
  { href: '/history', label: 'History', icon: History },
];

/** Secondary links shown at the bottom of the desktop sidebar. */
export const SECONDARY_NAV_ITEMS = [
  { href: '/admin', label: 'Admin', icon: ShieldCheck, adminOnly: true },
  { href: '/settings', label: 'Settings', icon: Settings },
];

export function isActive(pathname, href) {
  return pathname === href || pathname.startsWith(`${href}/`);
}
