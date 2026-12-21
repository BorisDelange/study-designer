/**
 * Where a study stands on its own calendar, for the period widget of General
 * information: how long it lasts, and whether today is before, inside or after
 * it. Dates are the `YYYY-MM-DD` strings the date fields store, read as local
 * calendar days.
 */

export type PeriodState = "empty" | "invalid" | "upcoming" | "ongoing" | "past";

export interface StudyPeriod {
  state: PeriodState;
  /** Whole days from start to end, both included. */
  days?: number;
  /** Share of the period elapsed today, 0–1 (ongoing only). */
  progress?: number;
}

function parseDay(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  // Date.UTC rolls an impossible day over (31 February is 3 March): only a day that exists reads back the same.
  const d = new Date(t);
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? t : null;
}

const DAY = 86_400_000;

export function studyPeriod(startDate: string, endDate: string, today = new Date()): StudyPeriod {
  const start = parseDay(startDate);
  const end = parseDay(endDate);
  if (start == null || end == null) return { state: "empty" };
  if (end < start) return { state: "invalid" };
  const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const days = Math.round((end - start) / DAY) + 1;
  if (now < start) return { state: "upcoming", days };
  if (now > end) return { state: "past", days };
  return { state: "ongoing", days, progress: (now - start + DAY) / (end - start + DAY) };
}

/**
 * A duration for people: days under two months, then months, then years and
 * months. `labels` are the unit words, singular and plural.
 */
export function formatDuration(
  days: number,
  labels: { day: [string, string]; month: [string, string]; year: [string, string] },
): string {
  const word = (n: number, [one, many]: [string, string]) => `${n} ${n > 1 ? many : one}`;
  if (days < 61) return word(days, labels.day);
  const months = Math.round(days / 30.44);
  if (months < 24) return word(months, labels.month);
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return rest ? `${word(years, labels.year)} ${word(rest, labels.month)}` : word(years, labels.year);
}
