// The bill's date and time, as the front desk picks them: a calendar day plus a
// 12-hour clock. Everything here is Indian Standard Time, whatever zone the
// browser or server runs in, so "5:15 PM" on screen is 5:15 PM on the invoice.

const IST_OFFSET_MS = 330 * 60_000;
const DAY_MS = 86_400_000;

/** How far ahead of the server a counter PC's clock may run before a bill counts as "future". */
export const CLOCK_SKEW_MS = 2 * 60_000;

/** `day` is "YYYY-MM-DD"; `hour` is 1–12. */
export type BillMoment = { day: string; hour: number; minute: number; pm: boolean };

/** A calendar month: `month` is 1–12. */
export type CalendarMonth = { year: number; month: number };

const pad = (n: number) => String(n).padStart(2, "0");

export function toBillMoment(d: Date): BillMoment {
  const ist = new Date(d.getTime() + IST_OFFSET_MS);
  const h = ist.getUTCHours();
  return {
    day: ist.toISOString().slice(0, 10),
    hour: h % 12 === 0 ? 12 : h % 12,
    minute: ist.getUTCMinutes(),
    pm: h >= 12,
  };
}

export function fromBillMoment(m: BillMoment): Date {
  const h = (m.hour % 12) + (m.pm ? 12 : 0);
  return new Date(`${m.day}T${pad(h)}:${pad(m.minute)}:00+05:30`);
}

export function isFuture(d: Date, now: Date): boolean {
  return d.getTime() > now.getTime() + CLOCK_SKEW_MS;
}

export function shiftDay(day: string, delta: number): string {
  return new Date(Date.parse(day) + delta * DAY_MS).toISOString().slice(0, 10);
}

/** Whole calendar days from `day` to `today`. */
export function daysBetween(day: string, today: string): number {
  return Math.round((Date.parse(today) - Date.parse(day)) / DAY_MS);
}

/** "Yesterday", "2 days ago" — or null when the bill is dated today. */
export function daysAgoLabel(day: string, today: string): string | null {
  const n = daysBetween(day, today);
  if (n <= 0) return null;
  return n === 1 ? "Yesterday" : `${n} days ago`;
}

export function monthOf(day: string): CalendarMonth {
  const [year, month] = day.split("-").map(Number);
  return { year, month };
}

export function shiftMonth({ year, month }: CalendarMonth, delta: number): CalendarMonth {
  const d = new Date(Date.UTC(year, month - 1 + delta, 1));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 };
}

/** The same day in another month, or that month's last day when it is shorter. */
export function shiftDayByMonths(day: string, delta: number): string {
  const { year, month } = shiftMonth(monthOf(day), delta);
  const length = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${pad(month)}-${pad(Math.min(Number(day.slice(8)), length))}`;
}

/** The Monday-first weeks that cover a month, including the days that spill over either side. */
export function monthWeeks({ year, month }: CalendarMonth): string[][] {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const lead = (first.getUTCDay() + 6) % 7;
  const length = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const start = shiftDay(first.toISOString().slice(0, 10), -lead);
  return Array.from({ length: Math.ceil((lead + length) / 7) }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => shiftDay(start, w * 7 + d)),
  );
}
