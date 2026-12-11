/** Pure logic behind `DataTable`: sorting, filtering and which columns are shown. */

export type CellValue = string | number | boolean | null | undefined;

export type TableSorting = { columnId: string; desc: boolean } | null;

/** Column id → shown. A column missing from the map keeps its default. */
export type ColumnVisibility = Record<string, boolean>;

/**
 * Next sort for a click on a header, as in Linkr: a fresh column sorts ascending
 * first (names and codes read A to Z), then descending, then the sort clears.
 */
export function nextSorting(current: TableSorting, columnId: string): TableSorting {
  if (current?.columnId !== columnId) return { columnId, desc: false };
  return current.desc ? null : { columnId, desc: true };
}

function isEmpty(v: CellValue): boolean {
  return v === null || v === undefined || v === "";
}

/** Empty values last in both directions; numbers and booleans by value; text by locale. */
export function compareCells(a: CellValue, b: CellValue): number {
  if (isEmpty(a) && isEmpty(b)) return 0;
  if (isEmpty(a)) return 1;
  if (isEmpty(b)) return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  if (typeof a === "boolean" && typeof b === "boolean") return Number(a) - Number(b);
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
}

export function sortRows<T>(rows: T[], accessor: ((row: T) => CellValue) | undefined, desc: boolean): T[] {
  if (!accessor) return rows;
  return [...rows].sort((ra, rb) => {
    const a = accessor(ra);
    const b = accessor(rb);
    // Empty values stay at the bottom whichever way the column is sorted.
    if (isEmpty(a) || isEmpty(b)) return compareCells(a, b);
    return desc ? compareCells(b, a) : compareCells(a, b);
  });
}

/** Lower-cased, accents removed: "Hémoglobine" is found by "hemo". */
export function normalizeForSearch(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Rows whose text contains every word of the filter, in any order. */
export function filterRows<T>(rows: T[], text: (row: T) => string, query: string): T[] {
  const words = normalizeForSearch(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return rows;
  return rows.filter((row) => {
    const hay = normalizeForSearch(text(row));
    return words.every((w) => hay.includes(w));
  });
}

/**
 * Column visibility read back from storage, over `defaults`. Only the columns
 * `defaults` names are kept, and only boolean values: a column renamed or
 * dropped since, or a hand-edited value, falls back to the default instead of
 * hiding a column the user never hid.
 */
export function parseColumnVisibility(raw: string | null | undefined, defaults: ColumnVisibility): ColumnVisibility {
  const result = { ...defaults };
  if (!raw) return result;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return result;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return result;
  for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
    if (id in defaults && typeof value === "boolean") result[id] = value;
  }
  return result;
}
