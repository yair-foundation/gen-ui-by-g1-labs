import { DEFAULT_LOCALE, formatRangeWithDash } from "@/components/genui/locale"

/**
 * Pure helpers for the Horizontal Timeline: calendar-day maths, the deadline
 * and its outcome, and where things sit on the axis. Days are UTC day numbers,
 * so a date never shifts with the viewer's time zone.
 */

export type RuleUnit = "days" | "weeks" | "months"

const DAY_MS = 86_400_000

/** Days since 1970 for "2026-01-02", or null when it isn't a real date. */
export function dayNumber(iso: string | undefined): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? "")
  if (!m) return null
  const [y, mo, d] = m.slice(1).map(Number)
  const date = new Date(Date.UTC(y, mo - 1, d))
  // Rejects rollovers such as 2026-02-31.
  return date.getUTCMonth() === mo - 1 && date.getUTCDate() === d
    ? Math.round(date.getTime() / DAY_MS)
    : null
}

const toDate = (day: number) => new Date(day * DAY_MS)

/** A day number back to "2026-01-02". */
export const isoDay = (day: number) => toDate(day).toISOString().slice(0, 10)

/**
 * The last day of a period. The start day isn't counted: 30 days from Jan 2
 * ends on Feb 1. A month that is too short ends on its last day, so one month
 * from Jan 31 is Feb 28.
 */
export function deadlineDay(start: number, count: number, unit: RuleUnit) {
  if (unit === "days") return start + count
  if (unit === "weeks") return start + count * 7
  const from = toDate(start)
  const first = new Date(
    Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + count, 1),
  )
  const lastOfMonth = new Date(
    Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0),
  ).getUTCDate()
  return (
    Math.round(first.getTime() / DAY_MS) +
    Math.min(from.getUTCDate(), lastOfMonth) -
    1
  )
}

export type Outcome = {
  /** Day number the period ends on. */
  deadline: number
  status: "on-time" | "late"
  /** Days past the deadline when late, days to spare when on time. */
  days: number
}

/** Whether `end` falls inside the period that starts on `start`. */
export function outcomeOf(
  start: number,
  end: number,
  count: number,
  unit: RuleUnit,
): Outcome {
  const deadline = deadlineDay(start, count, unit)
  return end > deadline
    ? { deadline, status: "late", days: end - deadline }
    : { deadline, status: "on-time", days: deadline - end }
}

/** "Jan 2", or "Jan 2, 2026" with the year. */
export function formatDay(
  day: number,
  locale: string = DEFAULT_LOCALE,
  year = false,
) {
  return new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
    ...(year ? { year: "numeric" } : {}),
    timeZone: "UTC",
  }).format(toDate(day))
}

/** "Jan 2 – Feb 21, 2026" */
export function formatSpan(
  first: number,
  last: number,
  locale: string = DEFAULT_LOCALE,
) {
  return formatRangeWithDash(
    new Intl.DateTimeFormat(locale, {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    }),
    toDate(first),
    toDate(last),
  )
}

/** "1 day", "49 days", "3 months" in the locale's words. */
export function formatCount(
  count: number,
  unit: RuleUnit = "days",
  locale: string = DEFAULT_LOCALE,
) {
  return new Intl.NumberFormat(locale, {
    style: "unit",
    unit: unit.slice(0, -1),
    unitDisplay: "long",
  }).format(count)
}

/** The time between two events: "49 days", or "Same day". */
export const formatGap = (days: number, locale: string = DEFAULT_LOCALE) =>
  days === 0 ? "Same day" : formatCount(days, "days", locale)

/** Whether the dates need a year to be read correctly. */
export const spansYears = (days: number[]) =>
  new Set(days.map((d) => toDate(d).getUTCFullYear())).size > 1

/**
 * Splits `width` into one segment per gap: in proportion to the days, but
 * never under `min`, so events a day apart stay readable next to a gap of
 * months. The day counts are written on the axis, so a widened gap can't
 * mislead. Falls back to equal segments when there isn't room for every min.
 */
export function segmentWidths(gaps: number[], width: number, min: number) {
  if (gaps.length === 0) return []
  if (min * gaps.length >= width) return gaps.map(() => width / gaps.length)
  const fixed = new Set<number>()
  for (;;) {
    const free = width - fixed.size * min
    const total = gaps.reduce((sum, g, i) => (fixed.has(i) ? sum : sum + g), 0)
    const short = gaps.flatMap((g, i) =>
      !fixed.has(i) && (total === 0 || (g / total) * free < min) ? [i] : [],
    )
    if (short.length === 0) {
      return gaps.map((g, i) => (fixed.has(i) ? min : (g / total) * free))
    }
    // Every remaining gap is empty (events on one day): share what's left.
    if (total === 0) {
      const share = free / short.length
      return gaps.map((_, i) => (fixed.has(i) ? min : share))
    }
    for (const i of short) fixed.add(i)
  }
}

/**
 * Where a day falls on the axis, between the known points either side of it.
 * `points` are in date order; a day outside them sits at the nearest end.
 */
export function positionOf(day: number, points: { day: number; x: number }[]) {
  if (points.length === 0) return 0
  const last = points[points.length - 1]
  if (day >= last.day) return last.x
  if (day <= points[0].day) return points[0].x
  const i = points.findIndex((p) => p.day > day)
  const [a, b] = [points[i - 1], points[i]]
  return a.x + ((day - a.day) / (b.day - a.day)) * (b.x - a.x)
}

/**
 * Nudges a day's position off a neighbouring event's mark, to the side it
 * belongs on, so a deadline a few days before an event never hides behind it.
 * A deadline on the event's own day stays on the mark.
 */
export function clearOf(
  x: number,
  day: number,
  points: { day: number; x: number }[],
  gap = 22,
) {
  const near = points.find((p) => p.day !== day && Math.abs(p.x - x) < gap)
  if (!near || points.some((p) => p.day === day)) return x
  return near.x + (day < near.day ? -gap : gap)
}
