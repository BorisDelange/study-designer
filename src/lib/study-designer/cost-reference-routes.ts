import { resolveByIdPrefix, shortenIdAmong } from "@/lib/short-id";
import type { LibraryCostTable } from "./cost-references";

/**
 * The Cost references page's addresses, as the Data models page's: the list, and a table's page
 * in `?table=`, named by a short id.
 *
 *   /cost-references                 the list
 *   /cost-references?table=1a2b3c4d  a table's page (its tab in `?tab=`)
 */

/** The table a location names; null for the list. */
export function tableParamOf(location: string): string | null {
  return new URLSearchParams(location.includes("?") ? location.slice(location.indexOf("?")) : "").get("table") || null;
}

export function costTableHref(pathname: string, entry: LibraryCostTable, all: LibraryCostTable[]): string {
  const short = shortenIdAmong(entry.table.id, all.map((e) => e.table.id));
  return `${pathname}?${new URLSearchParams({ table: short })}`;
}

export function resolveCostTable(all: LibraryCostTable[], param: string | null): LibraryCostTable | undefined {
  return resolveByIdPrefix(all, param ?? undefined, (e) => e.table.id);
}
