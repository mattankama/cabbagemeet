import type { IsoDate } from '../event/event';
import { addDays, addMonths, weekdayOf } from './calendar-dates';

/**
 * Where a key moves focus from the date `from`, following the APG date-picker grid, or
 * `undefined` for a key left to the browser. Weeks start on `weekStart`, 0 for Sunday
 * to 6 for Saturday.
 */
export function calendarKeyTarget(
  from: IsoDate,
  event: KeyboardEvent,
  weekStart: number,
): IsoDate | undefined {
  if (event.altKey || event.ctrlKey || event.metaKey) return undefined;
  const intoWeek = (weekdayOf(from) - weekStart + 7) % 7;
  switch (event.key) {
    case 'ArrowLeft':
      return addDays(from, -1);
    case 'ArrowRight':
      return addDays(from, 1);
    case 'ArrowUp':
      return addDays(from, -7);
    case 'ArrowDown':
      return addDays(from, 7);
    case 'Home':
      return addDays(from, -intoWeek);
    case 'End':
      return addDays(from, 6 - intoWeek);
    case 'PageUp':
      return addMonths(from, event.shiftKey ? -12 : -1);
    case 'PageDown':
      return addMonths(from, event.shiftKey ? 12 : 1);
    default:
      return undefined;
  }
}
