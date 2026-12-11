import type { DataTableLabels } from "@/components/ui/data-table";

/** The shared `DataTable` labels, paging included, in the page's language. */
export function tableLabels(t: (key: string) => string): DataTableLabels {
  return {
    columns: t("sd.table.columns"),
    all: t("sd.table.showAll"),
    none: t("sd.table.showNone"),
    results: t("sd.table.results"),
    noResults: t("sd.noResults"),
    filterPlaceholder: t("sd.table.filter"),
    previousPage: t("sd.table.previousPage"),
    nextPage: t("sd.table.nextPage"),
    page: t("sd.table.page"),
  };
}
