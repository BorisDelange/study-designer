import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, FileArchive, Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorDialog } from "@/components/ui/error-dialog";
import { FileDropZone } from "@/components/ui/file-drop-zone";
import { ImportConflictDialog } from "@/components/ui/import-conflict-dialog";
import { stampAuthored } from "@/lib/user-profile";
import {
  ARCHIVE_KINDS,
  ArchiveError,
  emptyContents,
  archiveItemKey,
  readImportFile,
  selectAll,
  selectContents,
  totalCount,
  type ArchiveContents,
  type ArchiveKind,
  type ArchiveProblem,
  type ArchiveSelection,
  type ImportedFile,
} from "@/lib/study-designer/archive";
import {
  conflictNames,
  importedCounts,
  newTally,
  planArchiveImport,
  resolveArchiveConflict,
  tallyConflict,
  upsertContents,
  type ArchiveConflict,
  type ConflictChoice,
  type ImportTally,
} from "@/lib/study-designer/archive-import";
import { loadLocalContents, writeLocalChanges } from "@/lib/study-designer/archive-store";
import ArchiveSelectionList from "./ArchiveSelectionList";

const ACCEPT = ".zip,.json,.docx,application/zip,application/json";

/** Each kind's conflict dialog, worded as on its own page. */
const CONFLICT_KEYS: Record<ArchiveKind, { title: string; desc: string; renamed?: string; copyLabel: string }> = {
  protocols: { title: "sd.import.conflictTitle", desc: "sd.import.conflictDesc", renamed: "sd.import.conflictRenamed", copyLabel: "sd.project.copyLabel" },
  authors: { title: "sd.authors.conflictTitle", desc: "sd.authors.conflictDesc", renamed: "sd.authors.conflictRenamed", copyLabel: "sd.project.copyLabel" },
  templates: { title: "sd.templates.conflictTitle", desc: "sd.templates.conflictDesc", renamed: "sd.templates.conflictRenamed", copyLabel: "sd.templates.copyLabel" },
  schemas: { title: "sd.schema.conflictTitle", desc: "sd.schema.conflictDesc", copyLabel: "sd.project.copyLabel" },
  badgeCategories: { title: "sd.badgeCategories.conflictTitle", desc: "sd.badgeCategories.conflictDesc", copyLabel: "sd.project.copyLabel" },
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
 * by kind with everything ticked, import the selection. Elements already here go
 * through one queue of conflicts across kinds; the end shows what was imported.
 */
export default function ArchiveImportTab({ local, t, locale, onImported, onError }: ArchiveImportTabProps) {
  const [file, setFile] = useState<{ name: string; imported: ImportedFile } | null>(null);
  const [selection, setSelection] = useState<ArchiveSelection | null>(null);
  const [reading, setReading] = useState(false);
  const [readError, setReadError] = useState<{ message: string; detail?: string } | null>(null);
  const [problems, setProblems] = useState<ArchiveProblem[]>([]);
  const [queue, setQueue] = useState<ArchiveConflict[]>([]);
  const [tally, setTally] = useState<ImportTally | null>(null);
  const [summary, setSummary] = useState<ImportTally | null>(null);
  // What is stored as the import goes: "Keep both" names its copy against it.
  const working = useRef<ArchiveContents | null>(null);
  // Writes run one after the other; the summary waits for the last one.
  const writes = useRef<Promise<void>>(Promise.resolve());
  const conflict = queue[0];

  // Elements of the file already here, marked before the import.
  const alreadyHere = useMemo(() => {
    const keys = new Set<string>();
    if (local && file) for (const c of planArchiveImport(local, file.imported.contents).conflicts) keys.add(`${c.kind}:${archiveItemKey(c.incoming)}`);
    return keys;
  }, [local, file]);

  useEffect(() => {
    if (!tally || queue.length > 0) return;
    const done = tally;
    setTally(null);
    void writes.current.then(() => {
      setSummary(done);
      onImported();
    });
  }, [tally, queue, onImported]);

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
      const imported = await readImportFile({ name: picked.name, data: await picked.arrayBuffer() }, { lang: locale, authored: stampAuthored() });
      const readable = totalCount(imported.contents) > 0;
      setFile(readable ? { name: picked.name, imported } : null);
      setSelection(readable ? selectAll(imported.contents) : null);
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

  function enqueueWrite(changes: ArchiveContents) {
    writes.current = writes.current.then(() => writeLocalChanges(changes)).catch(onError);
  }

  async function handleImport() {
    if (!file || !selection) return;
    const incoming = selectContents(file.imported.contents, selection);
    let current: ArchiveContents;
    try {
      current = await loadLocalContents();
    } catch (err) {
      onError(err);
      return;
    }
    const plan = planArchiveImport(current, incoming);
    working.current = upsertContents(current, plan.fresh);
    if (totalCount(plan.fresh) > 0) enqueueWrite(plan.fresh);
    setFile(null);
    setSelection(null);
    setQueue(plan.conflicts);
    setTally(newTally(plan.fresh, plan.conflicts));
  }

  function settle(c: ArchiveConflict, choice: ConflictChoice) {
    const base = working.current;
    if (!base) return;
    const changes = resolveArchiveConflict(c, choice, base, t(CONFLICT_KEYS[c.kind].copyLabel));
    working.current = upsertContents(base, changes);
    enqueueWrite(changes);
    setTally((prev) => (prev ? tallyConflict(prev, c.kind, choice) : prev));
  }

  function conflictDescription(c: ArchiveConflict | undefined): string {
    if (!c) return "";
    const keys = CONFLICT_KEYS[c.kind];
    const names = conflictNames(c, t("sd.project.untitled"));
    // The schemas page names the saved schema in its question.
    const text = t(keys.desc).replace("{name}", c.kind === "schemas" ? names.existing : names.incoming);
    return keys.renamed && names.existing !== names.incoming ? `${text} ${t(keys.renamed).replace("{name}", names.existing)}` : text;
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
            {alreadyHere.size > 0 && <p className="text-xs text-muted-foreground">{t("sd.versioning.conflictHint")}</p>}
          </CardContent>
          <div className="flex justify-end gap-2 border-t px-6 pt-4">
            <Button variant="ghost" onClick={() => { setFile(null); setSelection(null); }}>
              {t("sd.versioning.otherFile")}
            </Button>
            <Button onClick={handleImport} disabled={pickedCount === 0 || local === null} className="gap-1.5">
              <Upload size={14} />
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
              disabled={reading || tally !== null}
            />
          </CardContent>
        </Card>
      )}

      <ImportConflictDialog
        open={conflict !== undefined && problems.length === 0}
        onOpenChange={(open) => { if (!open) setQueue((q) => q.slice(1)); }}
        title={conflict ? t(CONFLICT_KEYS[conflict.kind].title) : ""}
        description={conflictDescription(conflict)}
        cancelLabel={t("sd.dialog.cancel")}
        duplicateLabel={t("sd.import.keepBoth")}
        overwriteLabel={t("sd.import.overwrite")}
        onDuplicate={() => { if (conflict) settle(conflict, "keep-both"); }}
        onOverwrite={() => { if (conflict) settle(conflict, "replace"); }}
      />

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
