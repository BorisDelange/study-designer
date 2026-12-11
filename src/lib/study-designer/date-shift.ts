/** A step a date can move by, in the date fields' − / + buttons. */
export type DateUnit = "day" | "month" | "year";

function pad(n: number, width = 2): string {
  return String(n).padStart(width, "0");
}

/** Today as `YYYY-MM-DD` in local time (not `toISOString`, which is UTC and can give yesterday). */
export function todayIso(now = new Date()): string {
  return `${pad(now.getFullYear(), 4)}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/**
 * Moves an ISO day (`YYYY-MM-DD`) by `delta` days, months or years. A month or a year keeps
 * the day of the month when it exists and otherwise takes the last day (31 January + 1 month
 * is 28 or 29 February), as calendars do. An empty or unreadable date starts from today.
 */
export function shiftIsoDate(iso: string, unit: DateUnit, delta: number, now = new Date()): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? "");
  const [y, mo, d] = m ? [Number(m[1]), Number(m[2]) - 1, Number(m[3])] : [now.getFullYear(), now.getMonth(), now.getDate()];
  if (unit === "day") {
    // Noon keeps a daylight-saving change from moving the date.
    const date = new Date(y, mo, d + delta, 12);
    return todayIso(date);
  }
  const months = y * 12 + mo + (unit === "month" ? delta : delta * 12);
  const year = Math.floor(months / 12);
  const month = months - year * 12;
  const lastDay = new Date(year, month + 1, 0).getDate();
  return `${pad(year, 4)}-${pad(month + 1)}-${pad(Math.min(d, lastDay))}`;
}
