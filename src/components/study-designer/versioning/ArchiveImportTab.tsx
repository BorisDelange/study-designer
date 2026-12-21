import { useMemo, useState } from "react";
import { CheckCircle2, FileArchive, Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorDialog } from "@/components/ui/error-dialog";
import { FileDropZone } from "@/components/ui/file-drop-zone";
import { stampAuthored } from "@/lib/user-profile";
import {
  ARCHIVE_KINDS,
  ArchiveError,
  emptyContents,
  archiveItemKey,
  selectAll,
  selectContents,
  totalCount,
  type ArchiveContents,
  type ArchiveKind,
  type ArchiveProblem,
  type ArchiveSelection,
} from "@/lib/study-designer/archive";
import { readImportFile, type ImportedFile } from "@/lib/study-designer/archive-read";
import {
  conflictKey,
  importedCounts,
  planArchiveImport,
  resolveImport,
  type ImportChoice,
  type ImportTally,
} from "@/lib/study-designer/archive-import";
import { loadLocalContents, localAttachmentIds, writeLocalChanges } from "@/lib/study-designer/archive-store";
import ArchiveSelectionList from "./ArchiveSelectionList";
import ImportConflictsPanel from "./ImportConflictsPanel";

const ACCEPT = ".zip,.json,.docx,application/zip,application/json";

/** The word a kept copy's name takes, as on each kind's own page: "IMPACT (copie)". */
const COPY_LABEL: Record<ArchiveKind, string> = {
  protocols: "sd.project.copyLabel",
  authors: "sd.project.copyLabel",
  organizations: "sd.project.copyLabel",
  templates: "sd.templates.copyLabel",
  schemas: "sd.project.copyLabel",
  costReferences: "sd.project.copyLabel",
  badgeCategories: "sd.project.copyLabel",
};

interface ArchiveImportTabProps {
  /** What this browser holds; null while it is read. */
  local: ArchiveContents | null;
  t: (key: string) => string;
  locale: string;
  /** Called once an import has written everything, so the page reads the stores again. */
  onImported: () => void;
  onError: (err: unknown) => void;
}

/**
 * Pick or drop a file (the archive, or a file another page writes), see what it holds
 * by kind with everything ticked. The elements already here are listed under the file's
 * name, each waiting for a choice (replace, keep both, leave out): the import runs once
 * every ticked one has one, all at once, and ends with what was imported.
 */
export default function ArchiveImportTab({ local, t, locale, onImported, onError }: ArchiveImportTabProps) {
  const [file, setFile] = useState<{ name: string; imported: ImportedFile } | null>(null);
  const [selection, setSelection] = useState<ArchiveSelection | null>(null);
  const [reading, setReading] = useState(false);
  const [readError, setReadError] = useState<{ message: string; detail?: string } | null>(null);
  const [problems, setProblems] = useState<ArchiveProblem[]>([]);
  const [choices, setChoices] = useState<Record<string, ImportChoice>>({});
  const [importing, setImporting] = useState(false);
  const [summary, setSummary] = useState<ImportTally | null>(null);

  // Elements of the file already here, against what this browser holds.
  const allConflicts = useMemo(() => (local && file ? planArchiveImport(local, file.imported.contents).conflicts : []), [local, file]);
  const alreadyHere = useMemo(() => new Set(allConflicts.map(conflictKey)), [allConflicts]);
  // Only the ticked ones need a choice.
  const conflicts = selection ? allConflicts.filter((c) => selection[c.kind].includes(archiveItemKey(c.incoming))) : [];
  const pending = conflicts.filter((c) => !choices[conflictKey(c)]).length;

  function readErrorMessage(err: unknown): { message: string; detail?: string } {
    if (err instanceof ArchiveError) {
      return { message: t(`sd.versioning.error.${err.code}`).replace("{version}", err.detail ?? "") };
    }
    console.error("Reading an import file failed:", err);
    return { message: t("sd.versioning.error.unrecognized"), detail: err instanceof Error ? err.message : String(err) };
  }

  async function handleFiles(files: File[]) {
    const picked = files[0];
    if (!picked) return;
    setReading(true);
    setSummary(null);
    try {
      const imported = await readImportFile({ name: picked.name, data: await picked.arrayBuffer() }, { lang: locale, authored: stampAuthored(), held: await localAttachmentIds() });
      const readable = totalCount(imported.contents) > 0;
      setFile(readable ? { name: picked.name, imported } : null);
      setSelection(readable ? selectAll(imported.contents) : null);
      setChoices({});
      setProblems(imported.problems);
    } catch (err) {
      setFile(null);
      setReadError(readErrorMessage(err));
    } finally {
      setReading(false);
    }
  }

  function pick() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ACCEPT;
    input.onchange = () => void handleFiles(Array.from(input.files ?? []));
    input.click();
  }

  function choose(keys: string[], choice: ImportChoice) {
    setChoices((prev) => ({ ...prev, ...Object.fromEntries(keys.map((k) => [k, choice])) }));
  }

  async function handleImport() {
    if (!file || !selection || pending > 0) return;
    setImporting(true);
    try {
      // Against what is stored now: another tab may have changed it since the file was read.
      const current = await loadLocalContents();
      const { changes, tally } = resolveImport(current, selectContents(file.imported.contents, selection), choices, (kind) => t(COPY_LABEL[kind]));
      await writeLocalChanges(changes, file.imported.attachmentFiles, file.imported.templateFiles);
      setFile(null);
      setSelection(null);
      setChoices({});
      setSummary(tally);
      onImported();
    } catch (err) {
      onError(err);
    } finally {
      setImporting(false);
    }
  }

  function countText(kind: ArchiveKind, n: number): string {
    return t(`sd.versioning.count.${kind}.${n === 1 ? "one" : "other"}`).replace("{n}", String(n));
  }

  const imported = file?.imported;
  const pickedCount = imported && selection ? totalCount(selectContents(imported.contents, selection)) : 0;

  return (
    <div className="space-y-4">
      {summary && <ImportSummary summary={summary} t={t} countText={countText} />}

      {imported && selection ? (
        <Card className="gap-4">
          <CardHeader>
            <CardTitle className="flex min-w-0 items-center gap-2 text-sm">
              <FileArchive size={16} className="shrink-0 text-muted-foreground" />
              <span className="truncate">{file.name}</span>
            </CardTitle>
            <CardDescription className="text-xs">
              {t(`sd.versioning.source.${imported.source}`)}
              {imported.source === "archive" && imported.createdAt && (
                <>
                  {" · "}
                  {t("sd.versioning.archiveWritten")
                    .replace("{date}", new Date(imported.createdAt).toLocaleDateString(locale === "fr" ? "fr-FR" : "en-GB"))
                    .replace("{version}", imported.appVersion ?? "")}
                </>
              )}
            </CardDescription>
            <ImportConflictsPanel conflicts={conflicts} choices={choices} onChoose={choose} t={t} />
            <div className="flex items-center gap-2 pt-1 text-xs text-muted-foreground">
              <button type="button" className="underline hover:text-foreground" onClick={() => setSelection(selectAll(imported.contents))}>
                {t("sd.versioning.selectAll")}
              </button>
              <span>/</span>
              <button
                type="button"
                className="underline hover:text-foreground"
                onClick={() => setSelection(selectAll(emptyContents()))}
              >
                {t("sd.versioning.selectNone")}
              </button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <ArchiveSelectionList
              idPrefix="import"
              contents={imported.contents}
              selection={selection}
              onChange={setSelection}
              t={t}
              hideEmpty
              itemNote={(kind, key) => (alreadyHere.has(`${kind}:${key}`) ? t("sd.versioning.alreadyHere") : undefined)}
            />
          </CardContent>
          <div className="flex items-center justify-end gap-2 border-t px-6 pt-4">
            {pending > 0 && (
              <p role="status" className="mr-auto text-xs text-warning">
                {t(`sd.versioning.choicesMissing.${pending === 1 ? "one" : "other"}`).replace("{n}", String(pending))}
              </p>
            )}
            <Button variant="ghost" onClick={() => { setFile(null); setSelection(null); setChoices({}); }}>
              {t("sd.versioning.otherFile")}
            </Button>
            <Button onClick={handleImport} disabled={pickedCount === 0 || local === null || pending > 0 || importing} className="gap-1.5">
              {importing ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
              {t("sd.versioning.importSelection").replace("{n}", String(pickedCount))}
            </Button>
          </div>
        </Card>
      ) : (
        <Card className="gap-4">
          <CardHeader>
            <CardTitle className="text-sm">{t("sd.versioning.importTitle")}</CardTitle>
            <CardDescription className="text-xs">{t("sd.versioning.importDesc")}</CardDescription>
          </CardHeader>
          <CardContent>
            <FileDropZone
              icon={reading ? <Loader2 size={20} className="animate-spin text-muted-foreground" /> : <Upload size={20} className="text-muted-foreground" />}
              label={t("sd.versioning.drop")}
              hint={t("sd.versioning.dropHint")}
              onClick={pick}
              onDropFiles={(files) => void handleFiles(files)}
              disabled={reading || importing}
            />
          </CardContent>
        </Card>
      )}

      <ErrorDialog
        open={problems.length > 0}
        onClose={() => setProblems([])}
        title={t("sd.versioning.problemsTitle")}
        message={imported && totalCount(imported.contents) > 0 ? t("sd.versioning.problemsDesc") : undefined}
      >
        <ul className="space-y-1 text-sm">
          {problems.map((p, i) => (
            <li key={`${p.kind}-${p.name}-${i}`} className="break-words">
              <span className="text-muted-foreground">{t(`sd.versioning.kind.${p.kind}`)} · </span>
              <span className="font-medium text-foreground">{p.name}</span>
              <span className="text-destructive"> — {t(`sd.versioning.problem.${p.problem}`)}</span>
            </li>
          ))}
        </ul>
      </ErrorDialog>

      <ErrorDialog
        open={readError !== null}
        onClose={() => setReadError(null)}
        title={t("sd.versioning.readErrorTitle")}
        message={readError?.message}
        detail={readError?.detail}
      />
    </div>
  );
}

interface ImportSummaryProps {
  summary: ImportTally;
  t: (key: string) => string;
  countText: (kind: ArchiveKind, n: number) => string;
}

/** What the import wrote, kind by kind, and what it left as it was. */
function ImportSummary({ summary, t, countText }: ImportSummaryProps) {
  const counts = importedCounts(summary);
  const written = ARCHIVE_KINDS.filter((k) => counts[k] > 0).map((k) => countText(k, counts[k]));
  const skipped = ARCHIVE_KINDS.reduce((n, k) => n + summary.skipped[k], 0);
  return (
    <div role="status" data-testid="import-summary" className="flex items-start gap-3 rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-4 py-3">
      <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
      <div className="min-w-0 space-y-0.5 text-sm">
        <p className="font-medium text-foreground">{t("sd.versioning.doneTitle")}</p>
        <p className="text-xs text-muted-foreground">
          {written.length ? `${t("sd.versioning.doneImported")} ${written.join(", ")}.` : t("sd.versioning.doneNothing")}
        </p>
        {skipped > 0 && (
          <p className="text-xs text-muted-foreground">
            {t(skipped === 1 ? "sd.versioning.doneSkippedOne" : "sd.versioning.doneSkippedOther").replace("{n}", String(skipped))}
          </p>
        )}
      </div>
    </div>
  );
}
