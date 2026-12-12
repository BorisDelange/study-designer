import { useEffect, useState } from "react";
import { FileArchive, GitBranch, Library, Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogShell } from "@/components/ui/dialog-shell";
import { FileDropZone } from "@/components/ui/file-drop-zone";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { InstallableType } from "@/lib/study-designer/catalog-sources";
import { fetchRepositoryZip } from "@/lib/study-designer/git-import";
import { CatalogError, DEFAULT_CATALOG_BRANCH, parseGitUrl, type CatalogEntry } from "@/lib/study-designer/linkr-catalog";
import { pickFiles } from "../templates/pick-files";
import { FieldLabel } from "../ui/FormField";
import CatalogBrowser, { type EntryInstallState } from "./CatalogBrowser";
import { useCatalog } from "./use-catalog";

export type ImportSource = "zip" | "git" | "catalog";

interface ImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** The tab shown on opening. */
  initialSource?: ImportSource;
  /** The files offered by the picker (`.zip,.json`). */
  accept: string;
  /** What the file is, under the drop zone. */
  hint: string;
  /**
   * Imports a file: one picked or dropped, or a repository's files as a ZIP. Its failures and
   * conflicts are the caller's to show (its own dialogs); the dialog closes once it is done.
   */
  onFile: (file: File) => Promise<void>;
  /** The catalog tab, for a kind a Linkr catalog lists. */
  catalog?: {
    type: InstallableType;
    stateOf: (entry: CatalogEntry) => EntryInstallState;
    onInstall: (entry: CatalogEntry) => Promise<void>;
  };
  t: (key: string) => string;
  locale: string;
}

/**
 * Importing a protocol, a template or a data model, as Linkr's import dialog: from a ZIP file
 * (picked or dropped), from a git repository, or from a catalog. Unlike Linkr's client-only
 * mode, Git and the catalog work here with no server: a public GitLab repository is read as a
 * ZIP from its API (`git-import.ts`), then imported as a picked file is.
 */
export default function ImportDialog({ open, onOpenChange, title, initialSource = "zip", accept, hint, onFile, catalog, t, locale }: ImportDialogProps) {
  const [source, setSource] = useState<ImportSource>(initialSource);
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState("");
  const [branch, setBranch] = useState(DEFAULT_CATALOG_BRANCH);
  const [folder, setFolder] = useState("");
  const [gitError, setGitError] = useState<string | null>(null);
  const catalogState = useCatalog();

  useEffect(() => {
    if (!open) return;
    setSource(catalog || initialSource !== "catalog" ? initialSource : "zip");
    setGitError(null);
    setBusy(false);
  }, [open, initialSource, catalog]);

  async function importFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try {
      onOpenChange(false);
      await onFile(file);
    } finally {
      setBusy(false);
    }
  }

  async function importGit() {
    const git = parseGitUrl(url, branch);
    if (!git) {
      setGitError(t("sd.importFrom.badUrl"));
      return;
    }
    setBusy(true);
    setGitError(null);
    let file: File;
    try {
      file = await fetchRepositoryZip(git, folder);
    } catch (err) {
      const kind = err instanceof CatalogError ? err.kind : "network";
      setGitError(t(kind === "not-found" ? "sd.importFrom.notFound" : kind === "too-large" ? "sd.importFrom.tooLarge" : kind === "malformed" ? "sd.importFrom.malformed" : "sd.importFrom.network"));
      setBusy(false);
      return;
    }
    await importFile(file);
  }

  const wide = source === "catalog";
  return (
    <DialogShell
      open={open}
      onOpenChange={(next) => !busy && onOpenChange(next)}
      kind={wide ? "workbench" : "settings"}
      title={title}
      hideFooter
      noEnterSubmit
    >
      <Tabs value={source} onValueChange={(v) => setSource(v as ImportSource)} className={wide ? "flex min-h-0 flex-1 flex-col" : undefined}>
        <TabsList variant="line" className="self-start!">
          <TabsTrigger value="zip" className="gap-1.5">
            <FileArchive size={14} />
            {t("sd.importFrom.zip")}
          </TabsTrigger>
          <TabsTrigger value="git" className="gap-1.5">
            <GitBranch size={14} />
            {t("sd.importFrom.git")}
          </TabsTrigger>
          {catalog && (
            <TabsTrigger value="catalog" className="gap-1.5">
              <Library size={14} />
              {t("sd.importFrom.catalog")}
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="zip" className="pt-2">
          <FileDropZone
            icon={busy ? <Loader2 size={20} className="animate-spin text-muted-foreground" /> : <Upload size={20} className="text-muted-foreground" />}
            label={t("sd.importFrom.drop")}
            hint={hint}
            disabled={busy}
            onClick={async () => importFile((await pickFiles({ accept }))[0])}
            onDropFiles={(files) => importFile(files[0])}
          />
        </TabsContent>

        <TabsContent value="git" className="space-y-4 pt-2">
          <div className="space-y-1.5">
            <FieldLabel label={t("sd.importFrom.url")} htmlFor="sd-import-git-url" required />
            <Input id="sd-import-git-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://framagit.org/group/repository" disabled={busy} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <FieldLabel label={t("sd.importFrom.branch")} htmlFor="sd-import-git-branch" info={t("sd.importFrom.branchInfo")} />
              <Input id="sd-import-git-branch" value={branch} onChange={(e) => setBranch(e.target.value)} placeholder={DEFAULT_CATALOG_BRANCH} disabled={busy} />
            </div>
            <div className="space-y-1.5">
              <FieldLabel label={t("sd.importFrom.folder")} htmlFor="sd-import-git-folder" info={t("sd.importFrom.folderInfo")} />
              <Input id="sd-import-git-folder" value={folder} onChange={(e) => setFolder(e.target.value)} disabled={busy} />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">{t("sd.importFrom.gitInfo")}</p>
          {gitError && (
            <p role="alert" className="text-xs text-destructive">
              {gitError}
            </p>
          )}
          <div className="flex justify-end">
            <Button className="gap-1" onClick={importGit} disabled={busy || !url.trim()}>
              {busy ? <Loader2 size={14} className="animate-spin" /> : <GitBranch size={14} />}
              {busy ? t("sd.importFrom.reading") : t("sd.importFrom.gitImport")}
            </Button>
          </div>
        </TabsContent>

        {catalog && (
          <TabsContent value="catalog" className="min-h-0 flex-1 overflow-auto pt-2">
            <CatalogBrowser
              catalog={catalogState}
              types={[catalog.type]}
              stateOf={catalog.stateOf}
              onInstall={async (entry) => {
                await catalog.onInstall(entry);
                onOpenChange(false);
              }}
              t={t}
              locale={locale}
            />
          </TabsContent>
        )}
      </Tabs>
    </DialogShell>
  );
}
