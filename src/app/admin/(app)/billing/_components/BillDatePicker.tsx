"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { AdminButton } from "@/components/admin/AdminButton";
import { formatDate, formatDateTime } from "@/lib/format";
import {
  daysAgoLabel,
  fromBillMoment,
  isFuture,
  monthOf,
  monthWeeks,
  shiftDay,
  shiftMonth,
  toBillMoment,
  type BillMoment,
} from "@/lib/billDate";

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const HOURS = Array.from({ length: 12 }, (_, i) => i + 1);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);

const selectClass =
  "h-9 w-16 border border-warm-line bg-warm-white px-2 text-ui-sm tabular-nums text-ink transition-colors duration-150 focus:border-gold-shadow focus:outline-none";

/**
 * When the bill is dated. One quiet line that already says "now", so an ordinary
 * bill costs no extra clicks; "Change" opens a calendar and clock in place.
 * `value` is null while the bill follows the clock.
 */
export function BillDatePicker({
  value,
  now,
  onChange,
}: {
  value: BillMoment | null;
  /** Null until mounted — the server's clock would not match the browser's. */
  now: Date | null;
  onChange: (value: BillMoment | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState({ year: 2000, month: 1 });
  const changeRef = useRef<HTMLButtonElement>(null);
  const doneRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  // Opening and closing swaps the focused button out; hand focus to its counterpart.
  useEffect(() => {
    if (open) doneRef.current?.focus({ preventScroll: true });
    else if (wasOpen.current) changeRef.current?.focus({ preventScroll: true });
    wasOpen.current = open;
  }, [open]);

  if (!now) {
    return <div className="h-[3.75rem] border border-warm-line" aria-hidden />;
  }

  const current = toBillMoment(now);
  const today = current.day;
  const shown = value ?? current;
  const shownDate = fromBillMoment(shown);
  const ago = daysAgoLabel(shown.day, today);
  const future = value !== null && isFuture(shownDate, now);

  function set(patch: Partial<BillMoment>) {
    onChange({ ...shown, ...patch });
  }
  function pickDay(day: string) {
    set({ day });
    setMonth(monthOf(day));
  }
  function pickNow() {
    onChange(null);
    setMonth(monthOf(today));
  }

  const heading = (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-ui-sm">
      <CalendarDays className="h-4 w-4 shrink-0 text-gold-shadow" strokeWidth={1.75} aria-hidden />
      <span className="text-ink-muted">Bill date</span>
      <span className="font-medium tabular-nums text-ink">
        {shown.day === today ? "Today, " : ""}
        {formatDateTime(shownDate)}
      </span>
    </div>
  );
  const tag = ago && (
    <span className="whitespace-nowrap bg-warning-soft px-2 py-0.5 text-ui-sm font-medium text-warning">
      {ago}
    </span>
  );
  const error = future && (
    <p className="text-ui-sm text-danger" role="alert">
      This time has not come yet. Choose an earlier time.
    </p>
  );

  if (!open) {
    return (
      <div className="space-y-2 border border-warm-line px-4 py-3">
        <div className="flex min-h-[2.125rem] flex-wrap items-center justify-between gap-x-4 gap-y-2">
          {heading}
          <div className="flex items-center gap-3">
            {tag}
            <button
              ref={changeRef}
              type="button"
              aria-expanded={false}
              aria-label="Change bill date and time"
              onClick={() => {
                setMonth(monthOf(shown.day));
                setOpen(true);
              }}
              className="text-ui-sm text-gold-shadow transition-colors duration-150 hover:text-ink hover:underline"
            >
              Change
            </button>
          </div>
        </div>
        {error}
      </div>
    );
  }

  const thisMonth = monthOf(today);
  const atThisMonth = month.year === thisMonth.year && month.month === thisMonth.month;
  const monthLabel = new Date(Date.UTC(month.year, month.month - 1, 15)).toLocaleDateString(
    "en-IN",
    { month: "long", year: "numeric", timeZone: "UTC" },
  );

  return (
    <div
      role="group"
      aria-label="Bill date and time"
      className="border border-warm-line p-4"
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false);
      }}
    >
      <div className="flex min-h-[1.75rem] flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-warm-line pb-3">
        {heading}
        {tag}
      </div>

      <div className="mt-3 flex flex-wrap gap-x-8 gap-y-5">
        <div className="w-[17.5rem]">
          <div className="flex items-center justify-between">
            <AdminButton
              variant="ghost"
              size="icon"
              aria-label="Previous month"
              onClick={() => setMonth((m) => shiftMonth(m, -1))}
            >
              <ChevronLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden />
            </AdminButton>
            <span className="text-ui-sm font-medium text-ink" aria-live="polite">
              {monthLabel}
            </span>
            <AdminButton
              variant="ghost"
              size="icon"
              aria-label="Next month"
              disabled={atThisMonth}
              onClick={() => setMonth((m) => shiftMonth(m, 1))}
            >
              <ChevronRight className="h-4 w-4" strokeWidth={1.75} aria-hidden />
            </AdminButton>
          </div>
          <div className="grid grid-cols-7 text-center text-ui-sm text-ink-muted" aria-hidden>
            {WEEKDAYS.map((d) => (
              <span key={d} className="py-1">
                {d}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-y-1">
            {monthWeeks(month)
              .flat()
              .map((day) => {
                const selected = day === shown.day;
                const outside = monthOf(day).month !== month.month;
                return (
                  <button
                    key={day}
                    type="button"
                    disabled={day > today}
                    aria-label={formatDate(fromBillMoment({ ...shown, day }))}
                    aria-pressed={selected}
                    aria-current={day === today ? "date" : undefined}
                    onClick={() => pickDay(day)}
                    className={`h-8 border text-ui-sm tabular-nums transition-colors duration-150 disabled:pointer-events-none disabled:opacity-40 ${
                      selected
                        ? "border-gold bg-gold font-medium text-ink"
                        : `${day === today ? "border-gold-shadow font-medium" : "border-transparent"} ${
                            outside ? "text-ink-muted" : "text-ink"
                          } hover:bg-warm-panel`
                    }`}
                  >
                    {Number(day.slice(8))}
                  </button>
                );
              })}
          </div>
        </div>

        <div className="space-y-5">
          <div>
            <p className="text-meta uppercase text-ink-muted">Time</p>
            <div className="mt-1.5 flex items-center gap-2">
              <select
                aria-label="Hour"
                value={shown.hour}
                onChange={(e) => set({ hour: Number(e.target.value) })}
                className={selectClass}
              >
                {HOURS.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
              <span className="text-ink-muted" aria-hidden>
                :
              </span>
              <select
                aria-label="Minute"
                value={shown.minute}
                onChange={(e) => set({ minute: Number(e.target.value) })}
                className={selectClass}
              >
                {MINUTES.map((m) => (
                  <option key={m} value={m}>
                    {String(m).padStart(2, "0")}
                  </option>
                ))}
              </select>
              <div className="flex border border-warm-line" role="group" aria-label="AM or PM">
                {[false, true].map((pm) => (
                  <button
                    key={String(pm)}
                    type="button"
                    aria-pressed={shown.pm === pm}
                    onClick={() => set({ pm })}
                    className={`h-[2.125rem] w-12 text-ui-sm transition-colors duration-150 ${
                      shown.pm === pm
                        ? "bg-gold font-medium text-ink"
                        : "text-ink-muted hover:bg-warm-panel hover:text-ink"
                    }`}
                  >
                    {pm ? "PM" : "AM"}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div>
            <p className="text-meta uppercase text-ink-muted">Quick picks</p>
            <div className="mt-1.5 flex gap-2">
              <AdminButton variant="secondary" onClick={pickNow}>
                Now
              </AdminButton>
              <AdminButton variant="secondary" onClick={() => pickDay(shiftDay(today, -1))}>
                Yesterday
              </AdminButton>
            </div>
          </div>
          {error}
          <AdminButton ref={doneRef} variant="primary" onClick={() => setOpen(false)}>
            Done
          </AdminButton>
        </div>
      </div>
    </div>
  );
}
