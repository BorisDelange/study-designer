import { useState } from "react";
import { ArrowLeft, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogShell } from "@/components/ui/dialog-shell";
import { Input } from "@/components/ui/input";
import {
  addCatalogSource,
  checkCatalogSource,
  COMMUNITY_CATALOG_ID,
  removeCatalogSource,
  restoreCommunityCatalog,
  updateCatalogSource,
  type CatalogSettings,
  type CatalogSource,
} from "@/lib/study-designer/catalog-sources";
import { DEFAULT_CATALOG_BRANCH } from "@/lib/study-designer/linkr-catalog";
import { useConfirmDelete } from "../ui/useConfirmDelete";
import { FieldLabel } from "../ui/FormField";

/** A catalog's name as shown: the community catalog's in the user's language. */
export function catalogName(source: CatalogSource, t: (key: string) => string): string {
  return source.id === COMMUNITY_CATALOG_ID ? t("sd.catalog.community") : source.name;
}

interface Draft {
  name: string;
  url: string;
  branch: string;
}

/**
 * The catalogs this browser reads, as Linkr's catalog settings: each with its address, edited or
 * removed (after a question); another one added (a public GitLab repository holding a
 * `catalog.json`); the community catalog put back when it was removed. Each change is kept at once.
 */
export default function CatalogSourcesDialog({
  open,
  onOpenChange,
  settings,
  onChange,
  t,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  settings: CatalogSettings;
  onChange: (next: CatalogSettings, reload?: string) => void;
  t: (key: string) => string;
}) {
  // The form: a catalog being added (`id` null) or edited.
  const [form, setForm] = useState<{ id: string | null; draft: Draft } | null>(null);
  const [tried, setTried] = useState(false);
  const { confirmDelete, dialog: confirmDialog } = useConfirmDelete(t);
  const problem = form ? checkCatalogSource(form.draft, settings.sources, form.id ?? undefined) : null;

  function close(next: boolean) {
    if (!next) {
      setForm(null);
      setTried(false);
    }
    onOpenChange(next);
  }

  function submit() {
    if (!form) return;
    setTried(true);
    if (problem) return;
    if (form.id === null) {
      const id = `catalog-${Date.now().toString(36)}`;
      onChange(addCatalogSource(settings, form.draft, id), id);
    } else {
      const before = settings.sources.find((s) => s.id === form.id);
      const moved = !!before && (before.url !== form.draft.url.trim() || before.branch !== (form.draft.branch.trim() || DEFAULT_CATALOG_BRANCH));
      onChange(updateCatalogSource(settings, form.id, form.draft), moved ? form.id : undefined);
    }
    setForm(null);
    setTried(false);
  }

  const set = (patch: Partial<Draft>) => setForm((f) => (f ? { ...f, draft: { ...f.draft, ...patch } } : f));
  const editingCommunity = form?.id === COMMUNITY_CATALOG_ID;

  return (
    <>
      <DialogShell
        open={open}
        onOpenChange={close}
        kind="settings"
        title={form ? t(form.id === null ? "sd.catalog.addTitle" : "sd.catalog.editTitle") : t("sd.catalog.sourcesTitle")}
        description={form ? t("sd.catalog.formDesc") : t("sd.catalog.sourcesDesc")}
        onConfirm={form ? submit : undefined}
        confirmLabel={form ? t(form.id === null ? "sd.catalog.add" : "sd.dialog.save") : undefined}
        cancelLabel={form ? t("sd.dialog.cancel") : undefined}
        footerExtra={
          form ? (
            <Button variant="ghost" className="gap-1" onClick={() => setForm(null)}>
              <ArrowLeft size={14} />
              {t("sd.catalog.backToList")}
            </Button>
          ) : undefined
        }
      >
        {form ? (
          <div className="space-y-4">
            {!editingCommunity && (
              <div className="space-y-1.5">
                <FieldLabel label={t("sd.catalog.name")} htmlFor="sd-catalog-name" required />
                <Input id="sd-catalog-name" value={form.draft.name} onChange={(e) => set({ name: e.target.value })} placeholder={t("sd.catalog.namePlaceholder")} autoFocus />
                {tried && problem === "name" && <p className="text-xs text-destructive">{t("sd.catalog.nameRequired")}</p>}
              </div>
            )}
            <div className="space-y-1.5">
              <FieldLabel label={t("sd.catalog.url")} htmlFor="sd-catalog-url" info={t("sd.catalog.urlInfo")} required />
              <Input id="sd-catalog-url" value={form.draft.url} onChange={(e) => set({ url: e.target.value })} placeholder="https://gitlab.example.org/group/catalog" />
              {tried && problem === "url" && <p className="text-xs text-destructive">{t("sd.catalog.badUrl")}</p>}
              {tried && problem === "duplicate" && <p className="text-xs text-destructive">{t("sd.catalog.duplicate")}</p>}
            </div>
            <div className="space-y-1.5">
              <FieldLabel label={t("sd.catalog.branch")} htmlFor="sd-catalog-branch" />
              <Input id="sd-catalog-branch" value={form.draft.branch} onChange={(e) => set({ branch: e.target.value })} placeholder={DEFAULT_CATALOG_BRANCH} />
            </div>
            <p className="text-xs text-muted-foreground">{t("sd.catalog.publicOnly")}</p>
          </div>
        ) : (
          <div className="space-y-3">
            {settings.sources.length === 0 ? (
              <p className="rounded-md border border-dashed p-4 text-center text-sm text-muted-foreground">{t("sd.catalog.noSource")}</p>
            ) : (
              <ul className="divide-y rounded-md border">
                {settings.sources.map((s) => (
                  <li key={s.id} className="flex items-center gap-2 px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{catalogName(s, t)}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {s.url}
                        {s.branch !== DEFAULT_CATALOG_BRANCH && <span>@{s.branch}</span>}
                      </p>
                    </div>
                    <Button variant="ghost" size="icon-sm" aria-label={t("sd.catalog.editNamed").replace("{name}", catalogName(s, t))} onClick={() => setForm({ id: s.id, draft: { name: s.name, url: s.url, branch: s.branch } })}>
                      <Pencil size={14} />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t("sd.catalog.removeNamed").replace("{name}", catalogName(s, t))}
                      onClick={() => confirmDelete(catalogName(s, t), () => onChange(removeCatalogSource(settings, s.id)))}
                    >
                      <Trash2 size={14} className="text-destructive" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" className="gap-1" onClick={() => setForm({ id: null, draft: { name: "", url: "", branch: DEFAULT_CATALOG_BRANCH } })}>
                <Plus size={14} />
                {t("sd.catalog.addSource")}
              </Button>
              {!settings.sources.some((s) => s.id === COMMUNITY_CATALOG_ID) && (
                <Button variant="ghost" className="gap-1" onClick={() => onChange(restoreCommunityCatalog(settings))}>
                  <RotateCcw size={14} />
                  {t("sd.catalog.restoreCommunity")}
                </Button>
              )}
            </div>
          </div>
        )}
      </DialogShell>
      {confirmDialog}
    </>
  );
}
