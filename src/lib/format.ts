// One source of truth for how the admin renders dates and times. Every screen
// showed its own `toLocaleString("en-IN")` variant, so the same invoice date
// read "26/7/2026" in one table and "26 Jul, 03:22 am" in the next.
//
// House style: day-first, abbreviated month, 12-hour clock with AM/PM — how the
// salon's staff and clients say the time.
//
// Dates and times are shown in Indian time, whatever zone the server runs in.

const LOCALE = "en-IN";
const TIME_ZONE = "Asia/Kolkata";

function clock(d: Date, timeZone?: string): string {
  return d
    .toLocaleTimeString(LOCALE, { hour: "numeric", minute: "2-digit", hour12: true, timeZone })
    .replace(/\s/g, " ") // some ICU versions put a narrow no-break space before am/pm
    .toUpperCase();
}

/** 26 Jul 2026 */
export function formatDate(d: Date): string {
  return d.toLocaleDateString(LOCALE, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: TIME_ZONE,
  });
}

/** 26 Jul — for dense cells where the year is implied by the filter. */
export function formatDayMonth(d: Date): string {
  return d.toLocaleDateString(LOCALE, { day: "2-digit", month: "short", timeZone: TIME_ZONE });
}

/** 6:30 PM */
export function formatTime(d: Date): string {
  return clock(d, TIME_ZONE);
}

/** 26 Jul 2026, 6:30 PM */
export function formatDateTime(d: Date): string {
  return `${formatDate(d)}, ${formatTime(d)}`;
}

/**
 * Sat 26 Jul, 6:30 PM — for schedules, where the weekday does the work.
 * Unlike the rest, this stays in the server's zone: appointment times are saved
 * from a zoneless <input type="datetime-local">, so they must be read back the same way.
 */
export function formatSchedule(d: Date): string {
  const weekday = d.toLocaleDateString(LOCALE, { weekday: "short" });
  const dayMonth = d.toLocaleDateString(LOCALE, { day: "2-digit", month: "short" });
  return `${weekday} ${dayMonth}, ${clock(d)}`;
}

/** "2026-07-26" (an <input type="date"> value) → "26 Jul 2026". */
export function formatISODate(iso: string): string {
  const d = new Date(`${iso}T00:00:00+05:30`);
  return Number.isNaN(d.getTime()) ? iso : formatDate(d);
}

/** A date as an <input type="date"> value, in local time. */
export function toDateInput(d: Date): string {
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

/** A date as an <input type="datetime-local"> value, in local time. */
export function toDateTimeInput(d: Date): string {
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}
