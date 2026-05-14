import type { HolidayType } from '@hrm/types';

/**
 * Tailwind class map for the holiday `type` badge. Used by both the desktop
 * table (`HolidayTable`) and the mobile card (`HolidayMobileCard`) — they
 * render the same colored chip in different layouts.
 *
 * Color tokens come from `app/globals.css` (design tokens, not raw Tailwind
 * colors) per `apps/web/.claude/rules/styling.md`.
 */
export const HOLIDAY_TYPE_BADGE_CLASS: Record<HolidayType, string> = {
  public: 'bg-muted text-muted-foreground',
  religious: 'bg-status-info/15 text-status-info-fg',
  national: 'bg-status-success/15 text-status-success-fg',
  company: 'bg-status-warning/15 text-status-warning-fg',
};
