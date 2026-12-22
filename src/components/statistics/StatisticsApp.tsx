import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, BarChart3, Download, MoreHorizontal, Pencil, Plus, RefreshCw, RotateCcw, Trash2 } from "lucide-react";
import { getStudyDesignerLabels } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DialogShell } from "@/components/ui/dialog-shell";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorDialog } from "@/components/ui/error-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageContainer, PageHeader } from "@/components/ui/page-header";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import ConfirmDialog from "@/components/study-designer/ui/ConfirmDialog";
import { useMemberFunctions } from "@/hooks/use-member-functions";
import { useProtocolStatuses } from "@/hooks/use-protocol-statuses";
import { useCan } from "@/hooks/use-session";
import { useStoredProtocols } from "@/hooks/use-stored-protocols";
import { useStoredValue } from "@/hooks/use-stored-value";
import { isServerMode } from "@/lib/deployment";
import { randomUUID } from "@/lib/random-uuid";
import { downloadFile } from "@/lib/study-designer/persistence";
import { computeWidget, dashboardStore, DEFAULT_DASHBOARDS, widgetCsv, type Dashboard, type StatsContext, type Widget } from "@/lib/study-designer/portfolio-stats";
import { localizedText } from "@/lib/study-designer/protocol-template";
import { readPortfolio, recomputeFacets, type Portfolio } from "@/lib/study-designer/storage/portfolio-source";
import { serverErrorMessage } from "@/lib/api/errors";
import { WidgetEditor } from "./WidgetEditor";
import { WidgetView } from "./WidgetView";

type T = (key: string) => string;

/**
 * The Statistics page (docs/planning/research-portfolio-plan.md §5): the instance's dashboards,
 * each a grid of widgets counting the protocols. Server mode: every protocol's facets, for
 * `stats:read` (admin, reviewer); the dashboards are the admin's (`instance:edit`), who can also
 * work every protocol's facets out again. Client-only: the browser's own protocols.
 */
export default function StatisticsApp({ locale }: { locale: string }) {
  const labels = getStudyDesignerLabels(locale);
  const t = useCallback<T>((key) => labels[key] || key, [labels]);
  const can = useCan();
  const allowed = can("stats:read");
  const canEdit = can("instance:edit");
  const server = isServerMode();
  const { protocols } = useStoredProtocols();
  const { functions } = useMemberFunctions();
  const { statuses } = useProtocolStatuses();
  const { value: stored, save } = useStoredValue(dashboardStore);
  const dashboards = stored ?? (DEFAULT_DASHBOARDS as Dashboard[]);
  const [dashId, setDashId] = useState<string | null>(null);
  const dashboard = dashboards.find((d) => d.id === dashId) ?? dashboards[0];
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [editing, setEditing] = useState<{ widget: Widget; isNew: boolean } | null>(null);
  const [naming, setNaming] = useState<{ dashboard: Dashboard; isNew: boolean } | null>(null);
  const [confirm, setConfirm] = useState<"delete" | "reset" | null>(null);
  const [failed, setFailed] = useState(false);
  const [recompute, setRecompute] = useState<{ busy: boolean; text?: string }>({ busy: false });

  useEffect(() => {
    if (!allowed || !protocols) return;
    let live = true;
    readPortfolio(protocols, functions).then(
      (p) => live && (setPortfolio(p), setLoadError(null)),
      (err: unknown) => live && setLoadError(serverErrorMessage(err, t)),
    );
    return () => {
      live = false;
    };
  }, [allowed, protocols, functions, reload, t]);

  const ctx = useMemo(() => ({ rows: portfolio?.rows ?? [], statuses, locale, lang: locale, t }), [portfolio, statuses, locale, t]);
  const store = async (list: Dashboard[]) => {
    try {
      await save(list);
    } catch {
      setFailed(true);
    }
  };
  const putDashboard = (d: Dashboard) => store(dashboards.some((x) => x.id === d.id) ? dashboards.map((x) => (x.id === d.id ? d : x)) : [...dashboards, d]);
  const putWidget = (w: Widget) => {
    const widgets = dashboard.widgets.some((x) => x.id === w.id) ? dashboard.widgets.map((x) => (x.id === w.id ? w : x)) : [...dashboard.widgets, w];
    void putDashboard({ ...dashboard, widgets });
  };
  const moveWidget = (i: number, by: number) => {
    const widgets = [...dashboard.widgets];
    const [w] = widgets.splice(i, 1);
    widgets.splice(i + by, 0, w);
    void putDashboard({ ...dashboard, widgets });
  };
  const runRecompute = async () => {
    setRecompute({ busy: true });
    const { sent, failed: bad } = await recomputeFacets(protocols ?? []);
    setRecompute({ busy: false, text: t(bad ? "sd.stats.recomputedSome" : "sd.stats.recomputed").replace("{count}", String(sent)).replace("{failed}", String(bad)) });
    setReload((n) => n + 1);
  };

  if (!allowed) {
    return (
      <PageContainer width="wide">
        <PageHeader title={t("sd.stats.title")} />
        <EmptyState icon={BarChart3} title={t("sd.stats.forbiddenTitle")} description={t("sd.stats.forbidden")} className="mt-10" />
      </PageContainer>
    );
  }

  const actions = (
    <>
      {dashboards.length > 1 && (
        <Select value={dashboard.id} onValueChange={setDashId}>
          <SelectTrigger className="h-8 w-48" aria-label={t("sd.stats.dashboard")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {dashboards.map((d) => (
              <SelectItem key={d.id} value={d.id}>
                {localizedText(d.title, locale) || d.id}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      {canEdit && (
        <>
          <Button size="sm" variant="outline" className="h-8 gap-1" onClick={() => setEditing({ widget: { id: randomUUID(), title: { fr: "", en: "" }, measure: { kind: "count" }, groupBy: { kind: "status" }, filters: {}, display: "bar" }, isNew: true })}>
            <Plus size={14} />
            {t("sd.stats.addWidget")}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="icon-sm" variant="ghost" aria-label={t("sd.stats.dashboardMenu")}>
                <MoreHorizontal size={16} />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => setNaming({ dashboard, isNew: false })}>
                <Pencil size={14} />
                {t("sd.stats.renameDashboard")}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setNaming({ dashboard: { id: randomUUID(), title: { fr: "", en: "" }, widgets: [] }, isNew: true })}>
                <Plus size={14} />
                {t("sd.stats.newDashboard")}
              </DropdownMenuItem>
              {server && can("protocol:edit-any") && (
                <DropdownMenuItem disabled={recompute.busy} onSelect={() => void runRecompute()}>
                  <RefreshCw size={14} />
                  {t("sd.stats.recompute")}
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => setConfirm("reset")}>
                <RotateCcw size={14} />
                {t("sd.stats.reset")}
              </DropdownMenuItem>
              <DropdownMenuItem disabled={dashboards.length < 2} className="text-destructive" onSelect={() => setConfirm("delete")}>
                <Trash2 size={14} />
                {t("sd.stats.deleteDashboard")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </>
      )}
    </>
  );

  return (
    <PageContainer width="wide">
      <PageHeader title={t("sd.stats.title")} description={t(server ? "sd.stats.description" : "sd.stats.descriptionLocal")} actions={actions} />
      {loadError && <p className="mt-4 text-sm text-destructive" role="alert">{loadError}</p>}
      {recompute.text && <p className="mt-4 text-sm text-muted-foreground" role="status">{recompute.text}</p>}
      {portfolio && portfolio.missing > 0 && <p className="mt-4 text-xs text-muted-foreground">{t("sd.stats.missing").replace("{count}", String(portfolio.missing))}</p>}
      {portfolio && dashboard.widgets.length === 0 && <EmptyState icon={BarChart3} title={t("sd.stats.noWidget")} description={canEdit ? t("sd.stats.noWidgetEdit") : undefined} className="mt-10" />}
      {portfolio && (
        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {dashboard.widgets.map((w, i) => (
            <WidgetCard
              key={w.id}
              widget={w}
              portfolio={portfolio}
              ctx={ctx}
              canEdit={canEdit}
              first={i === 0}
              last={i === dashboard.widgets.length - 1}
              onEdit={() => setEditing({ widget: w, isNew: false })}
              onDelete={() => void putDashboard({ ...dashboard, widgets: dashboard.widgets.filter((x) => x.id !== w.id) })}
              onMove={(by) => moveWidget(i, by)}
            />
          ))}
        </div>
      )}
      {editing && (
        <WidgetEditor
          widget={editing.widget}
          isNew={editing.isNew}
          ctx={ctx}
          onClose={() => setEditing(null)}
          onSave={(w) => {
            setEditing(null);
            putWidget(w);
          }}
        />
      )}
      {naming && (
        <DashboardDialog
          dashboard={naming.dashboard}
          isNew={naming.isNew}
          t={t}
          onClose={() => setNaming(null)}
          onSave={(d) => {
            setNaming(null);
            void putDashboard(d).then(() => setDashId(d.id));
          }}
        />
      )}
      <ConfirmDialog
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          const what = confirm;
          setConfirm(null);
          if (what === "reset") void store(structuredClone([...DEFAULT_DASHBOARDS]));
          else {
            void store(dashboards.filter((d) => d.id !== dashboard.id));
            setDashId(null);
          }
        }}
        title={t(confirm === "reset" ? "sd.stats.resetTitle" : "sd.stats.deleteTitle")}
        message={t(confirm === "reset" ? "sd.stats.resetDesc" : "sd.stats.deleteDesc")}
        confirmLabel={t(confirm === "reset" ? "sd.stats.reset" : "sd.stats.deleteDashboard")}
        cancelLabel={t("sd.dialog.cancel")}
      />
      <ErrorDialog open={failed} onClose={() => setFailed(false)} title={t("sd.badgeCategories.saveError")} message={t("sd.badgeCategories.saveErrorDesc")} />
    </PageContainer>
  );
}

function WidgetCard({
  widget,
  portfolio,
  ctx,
  canEdit,
  first,
  last,
  onEdit,
  onDelete,
  onMove,
}: {
  widget: Widget;
  portfolio: Portfolio;
  ctx: StatsContext & { rows: Portfolio["rows"]; locale: string };
  canEdit: boolean;
  first: boolean;
  last: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onMove: (by: number) => void;
}) {
  const { locale, t } = ctx;
  const result = useMemo(() => computeWidget(widget, portfolio.rows, ctx), [widget, portfolio, ctx]);
  const title = localizedText(widget.title, locale) || t("sd.stats.untitled");
  const csv = () =>
    downloadFile(
      widgetCsv(result, { group: widget.groupBy ? t(`sd.stats.dim.${widget.groupBy.kind}`) : "", value: t(`sd.stats.measure.${widget.measure.kind}`), count: t("sd.stats.protocols"), total: t("sd.stats.total") }),
      `${title.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "widget"}.csv`,
      "text/csv;charset=utf-8",
    );
  return (
    <Card className="flex flex-col gap-3 px-4 py-4" data-testid="stats-widget" aria-label={title}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-medium">{title}</h2>
          {result.mixedCurrencies && <p className="text-[11px] text-amber-700 dark:text-amber-400">{t("sd.stats.mixedCurrencies")}</p>}
        </div>
        <Button variant="ghost" size="icon-xs" aria-label={t("sd.stats.csv").replace("{title}", title)} onClick={csv}>
          <Download size={14} />
        </Button>
        {canEdit && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-xs" aria-label={t("sd.stats.widgetMenu").replace("{title}", title)}>
                <MoreHorizontal size={14} />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={onEdit}>
                <Pencil size={14} />
                {t("sd.stats.editWidget")}
              </DropdownMenuItem>
              <DropdownMenuItem disabled={first} onSelect={() => onMove(-1)}>
                <ArrowUp size={14} />
                {t("sd.stats.moveBefore")}
              </DropdownMenuItem>
              <DropdownMenuItem disabled={last} onSelect={() => onMove(1)}>
                <ArrowDown size={14} />
                {t("sd.stats.moveAfter")}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="text-destructive" onSelect={onDelete}>
                <Trash2 size={14} />
                {t("sd.stats.deleteWidget")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      <WidgetView widget={widget} result={result} locale={locale} t={t} />
    </Card>
  );
}

function DashboardDialog({ dashboard, isNew, t, onSave, onClose }: { dashboard: Dashboard; isNew: boolean; t: T; onSave: (d: Dashboard) => void; onClose: () => void }) {
  const [title, setTitle] = useState(dashboard.title);
  const ids = useId();
  return (
    <DialogShell
      open
      onOpenChange={(o) => !o && onClose()}
      title={t(isNew ? "sd.stats.newDashboard" : "sd.stats.renameDashboard")}
      onConfirm={() => onSave({ ...dashboard, title })}
      confirmLabel={t("sd.dialog.save")}
      confirmDisabled={!title.fr?.trim() && !title.en?.trim()}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {(["fr", "en"] as const).map((lang) => (
          <div key={lang} className="space-y-1.5">
            <Label htmlFor={`${ids}-${lang}`}>{t(`sd.statuses.label.${lang}`)}</Label>
            <Input id={`${ids}-${lang}`} value={title[lang] ?? ""} onChange={(e) => setTitle((x) => ({ ...x, [lang]: e.target.value }))} />
          </div>
        ))}
      </div>
    </DialogShell>
  );
}
