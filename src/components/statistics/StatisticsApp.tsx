import { useCallback, useEffect, useMemo, useState } from "react";
import { BarChart3, Download, GripVertical, LayoutGrid, Lock, MoreHorizontal, Pencil, Plus, RefreshCw, RotateCcw, Trash2 } from "lucide-react";
import { getStudyDesignerLabels } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DialogShell } from "@/components/ui/dialog-shell";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorDialog } from "@/components/ui/error-dialog";
import { PageContainer, PageHeader } from "@/components/ui/page-header";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import ConfirmDialog from "@/components/study-designer/ui/ConfirmDialog";
import { LocalizedTextField } from "@/components/study-designer/ui/LocalizedTextField";
import { useMemberFunctions } from "@/hooks/use-member-functions";
import { useProtocolStatuses } from "@/hooks/use-protocol-statuses";
import { useCan } from "@/hooks/use-session";
import { useStoredProtocols } from "@/hooks/use-stored-protocols";
import { useStoredValue } from "@/hooks/use-stored-value";
import { isServerMode } from "@/lib/deployment";
import { randomUUID } from "@/lib/random-uuid";
import { downloadFile } from "@/lib/study-designer/persistence";
import { computeWidget, dashboardStore, DEFAULT_DASHBOARDS, placeWidgets, widgetCsv, type Dashboard, type StatsContext, type Widget, type WidgetLayout } from "@/lib/study-designer/portfolio-stats";
import { localizedText } from "@/lib/study-designer/protocol-template";
import { readPortfolio, recomputeFacets, type Portfolio } from "@/lib/study-designer/storage/portfolio-source";
import { serverErrorMessage } from "@/lib/api/errors";
import { cn } from "@/lib/utils";
import { DashboardGrid, DRAG_HANDLE_CLASS } from "./DashboardGrid";
import { WidgetEditor } from "./WidgetEditor";
import { WidgetView } from "./WidgetView";

type T = (key: string) => string;

/**
 * The Statistics page (docs/planning/research-portfolio-plan.md §5): the instance's dashboards,
 * each a grid of widgets counting the protocols, laid out in edit mode as Linkr's (moved by their
 * header, resized by their corner). Server mode: every protocol's facets, for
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
  const [editMode, setEditMode] = useState(false);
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
    // A new widget takes the first free spot, now, so that it keeps it when the others move.
    const widgets = dashboard.widgets.some((x) => x.id === w.id) ? dashboard.widgets.map((x) => (x.id === w.id ? w : x)) : placeWidgets([...dashboard.widgets, w]);
    void putDashboard({ ...dashboard, widgets });
  };
  const putLayout = (places: Record<string, WidgetLayout>) => void putDashboard({ ...dashboard, widgets: dashboard.widgets.map((w) => (places[w.id] ? { ...w, layout: places[w.id] } : w)) });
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
          {editMode && (
            <Button size="sm" variant="outline" className="h-8 gap-1" onClick={() => setEditing({ widget: { id: randomUUID(), title: { fr: "", en: "" }, measure: { kind: "count" }, groupBy: { kind: "status" }, filters: {}, display: "bar" }, isNew: true })}>
              <Plus size={14} />
              {t("sd.stats.addWidget")}
            </Button>
          )}
          <Button size="sm" variant={editMode ? "default" : "outline"} className="h-8 gap-1" aria-pressed={editMode} onClick={() => setEditMode((on) => !on)}>
            {editMode ? <Lock size={14} /> : <LayoutGrid size={14} />}
            {t(editMode ? "sd.stats.lockLayout" : "sd.stats.editLayout")}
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
              <DropdownMenuItem disabled={dashboards.length < 2} variant="destructive" onSelect={() => setConfirm("delete")}>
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
      {editMode && <p className="mt-4 text-xs text-muted-foreground">{t("sd.stats.editLayoutInfo")}</p>}
      {portfolio && dashboard.widgets.length > 0 && (
        <div className="mt-6">
          <DashboardGrid widgets={dashboard.widgets} editMode={editMode} onLayout={putLayout}>
            {(w) => (
              <WidgetCard
                widget={w}
                portfolio={portfolio}
                ctx={ctx}
                canEdit={canEdit}
                editMode={editMode}
                onEdit={() => setEditing({ widget: w, isNew: false })}
                onDelete={() => void putDashboard({ ...dashboard, widgets: dashboard.widgets.filter((x) => x.id !== w.id) })}
              />
            )}
          </DashboardGrid>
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
          locale={locale}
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
        variant="destructive"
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
  editMode,
  onEdit,
  onDelete,
}: {
  widget: Widget;
  portfolio: Portfolio;
  ctx: StatsContext & { rows: Portfolio["rows"]; locale: string };
  canEdit: boolean;
  editMode: boolean;
  onEdit: () => void;
  onDelete: () => void;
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
    <Card className={cn("flex h-full flex-col gap-3 overflow-hidden px-4 py-4", editMode && "ring-1 ring-primary/30")} data-testid="stats-widget" aria-label={title}>
      <div className={cn("flex items-start gap-2", editMode && cn(DRAG_HANDLE_CLASS, "cursor-move select-none"))}>
        {editMode && <GripVertical size={14} className="mt-0.5 shrink-0 text-muted-foreground" aria-hidden />}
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
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={onDelete}>
                <Trash2 size={14} />
                {t("sd.stats.deleteWidget")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        <WidgetView widget={widget} result={result} locale={locale} t={t} />
      </div>
    </Card>
  );
}

/** A dashboard's name, written in the page's language. */
function DashboardDialog({ dashboard, isNew, t, locale, onSave, onClose }: { dashboard: Dashboard; isNew: boolean; t: T; locale: string; onSave: (d: Dashboard) => void; onClose: () => void }) {
  const [title, setTitle] = useState(dashboard.title);
  return (
    <DialogShell
      open
      onOpenChange={(o) => !o && onClose()}
      title={t(isNew ? "sd.stats.newDashboard" : "sd.stats.renameDashboard")}
      onConfirm={() => onSave({ ...dashboard, title })}
      confirmLabel={t("sd.dialog.save")}
      confirmDisabled={!title.fr?.trim() && !title.en?.trim()}
    >
      <LocalizedTextField label={t("sd.stats.dashboardName")} text={title} locale={locale} required t={t} onChange={setTitle} />
    </DialogShell>
  );
}
