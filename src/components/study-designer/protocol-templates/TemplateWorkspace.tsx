import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, ArrowLeft, CheckCircle2, Eye, LayoutTemplate, MoreHorizontal, Pencil, PencilRuler, Trash2, RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ErrorDialog } from "@/components/ui/error-dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Separator } from "@/components/ui/separator";
import { useAppSidebar } from "@/hooks/use-app-sidebar";
import { useProtocolTemplates } from "@/hooks/use-protocol-templates";
import { HEADER_SLOT_ID, SIDEBAR_SLOT_ID, isRail, setSidebarState } from "@/lib/app-sidebar-store";
import { cn } from "@/lib/utils";
import { asLabelLanguage } from "@/lib/study-designer/localized-labels";
import { DEFAULT_TEMPLATE_ID, localizedText, summaryNav, templateSection, type ProtocolTemplate } from "@/lib/study-designer/protocol-template";
import { updateDraft, upsertLibraryTemplate, defaultTemplateEntry } from "@/lib/study-designer/protocol-template-library";
import { blockingProblems, checkTemplate, type TemplateProblem } from "@/lib/study-designer/template-edit";
import { problemText } from "./problem-text";
import ConfirmDialog from "../ui/ConfirmDialog";
import { LUCIDE_ICONS } from "../icons";
import TemplateSidebar from "./TemplateSidebar";
import TemplateSummary from "./TemplateSummary";
import TemplatePageView from "./TemplatePageView";
import TemplateSettingsPanel from "./TemplateSettingsPanel";
import TemplateEditDialog from "./TemplateEditDialog";
import ExportEditor from "./ExportEditor";
import { goToTemplate } from "./template-url";
import { releaseExportFiles } from "./template-files";
import StructureDialogs from "./StructureDialogs";
import { useConfirmDelete } from "../ui/useConfirmDelete";
import { TemplateWorkspaceContext, type Selection, type StructureDialog, type TemplateWorkspace as Workspace } from "./workspace-context";

/**
 * An open template, laid out as an open protocol: its own sidebar (rendered into the site's
 * sidebar, as the protocol app does), the header's chip with its actions and the Design /
 * Preview switch, then the Summary or the page picked, and in design mode the settings of the
 * page's element selected, at the right. A page and a group are created and edited in dialogs.
 */
export default function TemplateWorkspace({ templateId, pageId, t, locale }: { templateId: string; pageId: string; t: (key: string) => string; locale: string }) {
  const { templates, loaded, save } = useProtocolTemplates();
  const sidebar = useAppSidebar();
  const builtIn = templateId === DEFAULT_TEMPLATE_ID;
  // The default template is edited as the others; its changes are kept until *Reset*.
  const defaults = defaultTemplateEntry(templates);
  const entry = builtIn ? defaults.entry : templates.find((e) => e.template.id === templateId);
  const [design, setDesign] = useState(true);
  const [resetOpen, setResetOpen] = useState(false);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [structureDialog, setStructureDialog] = useState<StructureDialog | null>(null);
  const { confirmDelete, dialog: confirmDialog } = useConfirmDelete(t);
  const [editOpen, setEditOpen] = useState(false);
  const [editingExport, setEditingExport] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const template = entry?.template;
  const problems = useMemo(() => (template ? checkTemplate(template) : []), [template]);

  // The site's sidebar is the template's while it is open.
  useEffect(() => {
    setSidebarState({ mode: "project" });
    return () => setSidebarState({ mode: "app" });
  }, []);
  // A page opened shows nothing selected: its settings panel asks to pick an element.
  useEffect(() => setSelection(null), [pageId]);

  if (!loaded) return null;
  if (!entry || !template) {
    return (
      <div className="mx-auto max-w-xl p-10 text-center">
        <p className="text-sm text-muted-foreground">{t("sd.ptpl.notFound")}</p>
        <Button variant="outline" size="sm" className="mt-4 gap-1" onClick={() => goToTemplate(null, "summary", { replace: true })}>
          <ArrowLeft size={14} />
          {t("sd.ptpl.backToList")}
        </Button>
      </div>
    );
  }

  // Run at once, not a tick later: an edit typed in a field must reach the store within its event.
  const guard = (run: () => void | Promise<void>) => {
    const failed = (err: unknown) => {
      console.error("Template storage failed:", err);
      setError(t("sd.ptpl.storageError"));
    };
    try {
      run()?.catch(failed);
    } catch (err) {
      failed(err);
    }
  };
  const ws: Workspace = {
    entry,
    template,
    design,
    pageId,
    selection,
    select: setSelection,
    openDialog: setStructureDialog,
    confirmDelete,
    change: (next: ProtocolTemplate) => guard(() => save(upsertLibraryTemplate(templates, updateDraft(entry, next)))),
    goToPage: (id: string) => goToTemplate(templateId, id),
    editExport: setEditingExport,
    problems,
    lang: asLabelLanguage(locale),
    t,
    locale,
  };

  const current = pageId === "summary" ? summaryNav(t) : templateSection(template, pageId, t, locale);
  const CurrentIcon = current ? LUCIDE_ICONS[current.icon] : null;
  const name = localizedText(template.name, locale);
  const sidebarSlot = sidebar.ready ? document.getElementById(SIDEBAR_SLOT_ID) : null;
  const headerSlot = typeof document !== "undefined" ? document.getElementById(HEADER_SLOT_ID) : null;

  const blocking = blockingProblems(problems);
  const header = (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={() => goToTemplate(null)}
            className="hidden size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground sm:flex"
            aria-label={t("sd.ptpl.backToList")}
          >
            <ArrowLeft size={15} />
          </button>
        </TooltipTrigger>
        <TooltipContent>{t("sd.ptpl.backToList")}</TooltipContent>
      </Tooltip>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Badge variant="outline" asChild className="min-w-0 max-w-56 shrink translate-y-px cursor-pointer justify-start gap-1 border-border bg-muted py-0 text-xs text-foreground/80 transition-colors hover:bg-foreground/10 data-[state=open]:bg-foreground/10">
            <button type="button" aria-label={t("sd.ptpl.menuLabel").replace("{name}", name)}>
              <LayoutTemplate size={10} className="shrink-0 text-muted-foreground" />
              <span className="min-w-0 truncate">{name}</span>
              <MoreHorizontal size={12} className="shrink-0 text-muted-foreground" />
            </button>
          </Badge>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="min-w-52" onCloseAutoFocus={(e) => e.preventDefault()}>
          <DropdownMenuItem onClick={() => setEditOpen(true)}>
            <Pencil size={14} />
            {t("sd.ptpl.edit")}
          </DropdownMenuItem>
          {builtIn ? (
            defaults.changed && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setResetOpen(true)} className="text-destructive focus:text-destructive">
                  <RotateCcw size={14} className="text-destructive" />
                  {t("sd.ptpl.reset")}
                </DropdownMenuItem>
              </>
            )
          ) : (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => setDeleteOpen(true)} className="text-destructive focus:text-destructive">
                <Trash2 size={14} className="text-destructive" />
                {t("sd.ptpl.delete")}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <Separator orientation="vertical" className="hidden !h-4 sm:block" />
      <div className="flex min-w-0 items-center gap-1.5 max-sm:invisible">
        {CurrentIcon && <CurrentIcon className={cn("size-3.5 shrink-0", current?.hue.text)} />}
        <h1 className="truncate text-[13px] font-medium text-foreground">{current?.label ?? ""}</h1>
      </div>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={() => setDesign((d) => !d)}
            className="flex shrink-0 items-center gap-1 rounded-md bg-muted/60 px-2 py-1 text-xs font-medium text-foreground/80 transition-colors hover:bg-muted hover:text-foreground"
          >
            {design ? <Eye size={12} /> : <PencilRuler size={12} />}
            {design ? t("sd.ptpl.preview") : t("sd.ptpl.design")}
          </button>
        </TooltipTrigger>
        <TooltipContent>{design ? t("sd.ptpl.previewHint") : t("sd.ptpl.designHint")}</TooltipContent>
      </Tooltip>
      <CheckButton problems={problems} blocking={blocking.length} t={t} locale={locale} template={template} />
    </>
  );

  return (
    <TemplateWorkspaceContext.Provider value={ws}>
      {sidebarSlot && createPortal(<TemplateSidebar collapsed={isRail(sidebar.width)} />, sidebarSlot)}
      {headerSlot && createPortal(header, headerSlot)}
      {/* Positioned: an export's editor covers it all, the site's sidebar and header left. */}
      <div className="relative flex min-h-0 flex-1">
        {/* The Summary keeps Linkr's margins, as a protocol's: 24px at the sides and on top, 8px above the footer. */}
        <div className={cn("min-h-0 flex-1 overflow-y-auto", pageId === "summary" ? "flex flex-col px-6 pt-6 pb-2" : "px-4 py-6 lg:px-8")}>
          {pageId === "summary" ? <TemplateSummary /> : <TemplatePageView />}
        </div>
        {ws.design && pageId !== "summary" && <TemplateSettingsPanel />}
        {editingExport && <ExportEditor key={editingExport} exportId={editingExport} onClose={() => setEditingExport(null)} />}
      </div>

      <StructureDialogs dialog={ws.design ? structureDialog : null} onClose={() => setStructureDialog(null)} />
      {confirmDialog}
      <TemplateEditDialog open={editOpen} onOpenChange={setEditOpen} />
      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={() =>
          guard(async () => {
            const rest = templates.filter((e) => e.template.id !== template.id);
            await save(rest);
            void releaseExportFiles([template], rest);
            goToTemplate(null, "summary", { replace: true });
          })
        }
        title={t("sd.ptpl.deleteTitle")}
        message={t("sd.ptpl.deleteConfirm").replace("{name}", name)}
        confirmLabel={t("sd.ptpl.delete")}
        cancelLabel={t("sd.dialog.cancel")}
        variant="destructive"
      />
      <ConfirmDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={() =>
          guard(async () => {
            const rest = templates.filter((e) => e.template.id !== DEFAULT_TEMPLATE_ID);
            await save(rest);
            void releaseExportFiles([template], rest);
          })
        }
        title={t("sd.ptpl.resetTitle")}
        message={t("sd.ptpl.resetConfirm")}
        confirmLabel={t("sd.ptpl.reset")}
        cancelLabel={t("sd.dialog.cancel")}
        variant="destructive"
      />
      <ErrorDialog open={error !== null} onClose={() => setError(null)} title={t("sd.ptpl.errorTitle")} message={error ?? ""} />
    </TemplateWorkspaceContext.Provider>
  );
}

/** The template check, in the header: a count, and the list of what to fix. */
function CheckButton({ problems, blocking, t, locale, template }: { problems: TemplateProblem[]; blocking: number; t: (key: string) => string; locale: string; template: ProtocolTemplate }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors",
            problems.length === 0 ? "text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-400" : blocking ? "text-destructive hover:bg-destructive/10" : "text-warning hover:bg-warning/10",
          )}
        >
          {problems.length === 0 ? <CheckCircle2 size={12} /> : <AlertTriangle size={12} />}
          {problems.length === 0 ? t("sd.ptpl.checkOk") : t("sd.ptpl.checkCount").replace("{n}", String(problems.length))}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="max-h-96 w-96 overflow-y-auto p-3">
        {problems.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("sd.ptpl.checkNone")}</p>
        ) : (
          <ul className="space-y-1.5 text-sm">
            {problems.map((p, i) => (
              <li key={i} className="flex gap-2">
                <span className={cn("mt-1.5 size-1.5 shrink-0 rounded-full", blockingProblems([p]).length ? "bg-destructive" : "bg-amber-500")} />
                <span>{problemText(p, t, locale, template)}</span>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
