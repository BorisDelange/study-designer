import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { tableLabels } from "@/components/study-designer/ui/table-labels";
import { useColumnVisibility } from "@/hooks/use-column-visibility";
import { apiJson } from "@/lib/api/client";
import { serverErrorMessage } from "@/lib/api/errors";

type T = (key: string) => string;

interface Entry {
  id: number;
  at: string;
  username: string;
  action: string;
  targetKind: string;
  targetId: string;
  detail: Record<string, unknown>;
}

/** The activity log (server mode, the admin): who signed in, created, shared or deleted what. */
export default function ActivityPanel({ t, locale }: { t: T; locale: string }) {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [error, setError] = useState("");
  const [visibility, setVisibility] = useColumnVisibility("linkr-sd-activity-columns", { at: true, user: true, action: true, target: true });
  useEffect(() => {
    apiJson<Entry[]>("/activity?limit=500").then(setEntries, (err: unknown) => setError(serverErrorMessage(err, t)));
  }, [t]);
  const columns = useMemo<DataTableColumn<Entry>[]>(
    () => [
      { id: "at", header: t("sd.activity.at"), accessor: (e) => e.at, sortable: true, cell: (e) => new Date(e.at).toLocaleString(locale) },
      { id: "user", header: t("sd.activity.user"), accessor: (e) => e.username, sortable: true, filter: "select", cellClassName: "font-mono" },
      { id: "action", header: t("sd.activity.action"), accessor: (e) => { const k = `sd.activity.action.${e.action}`; const said = t(k); return said === k ? e.action : said; }, sortable: true, filter: "select" },
      { id: "target", header: t("sd.activity.target"), accessor: (e) => String(e.detail.name ?? e.targetId ?? ""), filter: true },
    ],
    [t, locale],
  );
  if (!entries) return error ? <p className="text-xs text-destructive">{error}</p> : null;
  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle className="text-sm">{t("sd.activity.title")}</CardTitle>
      </CardHeader>
      <CardContent>
        <DataTable data={entries} columns={columns} rowKey={(e) => e.id} columnVisibility={visibility} onColumnVisibilityChange={setVisibility} emptyMessage={t("sd.activity.none")} labels={tableLabels(t)} pageSize={50} />
      </CardContent>
    </Card>
  );
}
