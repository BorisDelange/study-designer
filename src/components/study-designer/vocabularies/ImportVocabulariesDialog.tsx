import { useEffect, useMemo, useRef, useState } from "react";
import { FileArchive, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { DialogShell } from "@/components/ui/dialog-shell";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { ColumnVisibility } from "@/lib/data-table";
import {
  defaultSelection,
  importStatus,
  isConceptFile,
  isVocabularyFile,
  type AthenaVocabulary,
  type ImportStatus,
  type LibraryVocabulary,
} from "@/lib/study-designer/vocabularies/athena";
import { ATHENA_CANCELLED, importAthena, inspectAthena, type ImportProgress, type InspectResult } from "@/lib/study-designer/vocabularies/vocabulary-store";
import { isZipName } from "@/lib/study-designer/vocabularies/zip-reader";
import { tableLabels } from "../ui/table-labels";
import { describeError, formatNumber, useVocabLabels, VocabErrorLine, type VocabError } from "./labels";

interface ImportVocabulariesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  library: LibraryVocabulary[];
  onImported: () => void;
}

const STATUS_VARIANT = { new: "default", other: "secondary", same: "outline" } as const;
const STATUS_LABEL: Record<ImportStatus, string> = {
  new: "sd.vocabImport.statusNew",
  same: "sd.vocabImport.statusSame",
  other: "sd.vocabImport.statusOther",
};

type Phase = "source" | "inspecting" | "preview" | "importing";

/** A vocabulary of the download, as the dialog lists it. */
interface Choice extends AthenaVocabulary {
  /** Its rows in the CONCEPT table: none, and it is not in this download. */
  count: number;
  status: ImportStatus;
}

const cancelled = (err: unknown) => err instanceof Error && err.message === ATHENA_CANCELLED;

/**
 * Import an ATHENA download: pick it, see per vocabulary whether it is new, held
 * at this version or at another one, or not in the download at all (VOCABULARY.csv
 * lists every vocabulary, the CONCEPT table only those asked for on ATHENA), tick
 * what to bring in, then import (in a worker, streamed into IndexedDB). Reading
 * and importing can be stopped.
 */
export default function ImportVocabulariesDialog({ open, onOpenChange, library, onImported }: ImportVocabulariesDialogProps) {
  const { t, locale } = useVocabLabels();
  const fileInput = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<Phase>("source");
  const [files, setFiles] = useState<File[]>([]);
  const [inspected, setInspected] = useState<InspectResult | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [progress, setProgress] = useState<ImportProgress | null>(null);
  const [error, setError] = useState<VocabError | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [visibility, setVisibility] = useState<ColumnVisibility>({});
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) return;
    setPhase("source");
    setFiles([]);
    setInspected(null);
    setSelected(new Set());
    setProgress(null);
    setError(null);
    setNotice(null);
  }, [open]);

  // The dialog unmounted (the page left) while a worker runs: stop it.
  useEffect(() => () => abort.current?.abort(), []);

  const stop = () => abort.current?.abort();

  const inspect = async (picked: File[]) => {
    const usable = picked.filter((f) => isZipName(f.name) || isConceptFile(f.name) || isVocabularyFile(f.name));
    if (usable.length === 0) {
      setError({ message: t("sd.vocabularies.errors.noConcept") });
      return;
    }
    setPhase("inspecting");
    setError(null);
    setNotice(null);
    const controller = (abort.current = new AbortController());
    try {
      const result = await inspectAthena(usable, controller.signal);
      setFiles(usable);
      setInspected(result);
      setSelected(defaultSelection(result.vocabularies, library, result.conceptCounts));
      setPhase("preview");
    } catch (err) {
      if (!cancelled(err)) setError(describeError(t, err));
      setPhase("source");
    } finally {
      if (abort.current === controller) abort.current = null;
    }
  };

  const runImport = async () => {
    if (!inspected) return;
    setPhase("importing");
    setError(null);
    setNotice(null);
    const controller = (abort.current = new AbortController());
    try {
      await importAthena(
        {
          files,
          selected: inspected.vocabularies.length > 0 ? [...selected] : null,
          conceptCounts: inspected.conceptCounts,
          vocabularies: inspected.vocabularies,
          release: inspected.release,
          sourceName: files.map((f) => f.name).join(", "),
        },
        setProgress,
        controller.signal,
      );
      onImported();
      onOpenChange(false);
    } catch (err) {
      if (cancelled(err)) setNotice(t("sd.vocabImport.cancelled"));
      else setError(describeError(t, err));
      setProgress(null);
      setPhase("preview");
      // What was written before it stopped shows in the library (marked incomplete).
      onImported();
    } finally {
      if (abort.current === controller) abort.current = null;
    }
  };

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const vocabularies = inspected?.vocabularies ?? [];
  const percent = progress && progress.totalBytes > 0 ? Math.min(100, Math.round((progress.bytesRead / progress.totalBytes) * 100)) : 0;
  const busy = phase === "importing" || phase === "inspecting";

  const choices = useMemo<Choice[]>(
    () => vocabularies.map((v) => ({ ...v, count: inspected?.conceptCounts[v.vocabularyId] ?? 0, status: importStatus(v, library) })),
    [vocabularies, inspected, library],
  );
  const pickable = choices.filter((c) => c.count > 0);

  const columns: DataTableColumn<Choice>[] = [
    {
      id: "pick",
      header: "",
      width: 36,
      align: "center",
      cell: (c) => (
        <Checkbox
          aria-label={t("sd.vocabImport.pickVocabulary", { vocabulary: c.vocabularyId })}
          checked={c.count > 0 && selected.has(c.vocabularyId)}
          disabled={c.count === 0 || phase === "importing"}
          onCheckedChange={() => toggle(c.vocabularyId)}
        />
      ),
    },
    { id: "vocabularyId", header: t("sd.vocabLibrary.colVocabulary"), accessor: (c) => c.vocabularyId, sortable: true, cellClassName: "font-mono" },
    { id: "vocabularyName", header: t("sd.vocabLibrary.colName"), accessor: (c) => c.vocabularyName ?? "", sortable: true },
    { id: "vocabularyVersion", header: t("sd.vocabLibrary.colVersion"), accessor: (c) => c.vocabularyVersion ?? "", cellClassName: "text-muted-foreground" },
    { id: "count", header: t("sd.vocabImport.colInDownload"), accessor: (c) => c.count, sortable: true, align: "right", cell: (c) => (c.count > 0 ? formatNumber(c.count, locale) : "") },
    {
      id: "status",
      header: t("sd.dictionaries.colStatus"),
      align: "center",
      accessor: (c) => (c.count > 0 ? c.status : "absent"),
      cell: (c) =>
        c.count > 0 ? (
          <Badge variant={STATUS_VARIANT[c.status]}>{t(STATUS_LABEL[c.status])}</Badge>
        ) : (
          <Tooltip>
            <TooltipTrigger asChild>
              <Badge variant="outline" tabIndex={0} className="text-muted-foreground">{t("sd.vocabImport.statusAbsent")}</Badge>
            </TooltipTrigger>
            <TooltipContent className="max-w-xs">{t("sd.vocabImport.absentHint")}</TooltipContent>
          </Tooltip>
        ),
    },
  ];

  return (
    <DialogShell
      open={open}
      onOpenChange={(next) => { if (!next && !busy) onOpenChange(false); }}
      kind="workbench"
      title={t("sd.vocabImport.title")}
      description={t("sd.vocabImport.desc")}
      onConfirm={phase === "preview" || phase === "importing" ? () => { void runImport(); } : undefined}
      confirmLabel={t("sd.vocabImport.start")}
      confirmDisabled={phase !== "preview" || (vocabularies.length > 0 && selected.size === 0)}
      busy={phase === "importing"}
      hideCancel={busy}
      footerExtra={busy ? <Button variant="outline" onClick={stop}>{t("sd.vocabImport.cancel")}</Button> : undefined}
    >
      {(phase === "source" || phase === "inspecting") && (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed px-4 py-10 text-center">
          <FileArchive size={24} className="text-muted-foreground" />
          <Button variant="outline" disabled={phase === "inspecting"} onClick={() => fileInput.current?.click()}>
            {t("sd.vocabImport.pick")}
          </Button>
          <p className="max-w-md text-xs text-muted-foreground">{t("sd.vocabLibrary.intro")}</p>
          {phase === "inspecting" && (
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 size={14} className="animate-spin" />
              {t("sd.vocabImport.inspecting")}
            </p>
          )}
          <input
            ref={fileInput}
            type="file"
            multiple
            accept=".zip,.csv,.tsv,.txt,.parquet"
            className="hidden"
            onChange={(e) => {
              const picked = Array.from(e.target.files ?? []);
              e.target.value = "";
              if (picked.length > 0) void inspect(picked);
            }}
          />
        </div>
      )}

      {(phase === "preview" || phase === "importing") && inspected && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              <span className="font-mono">{inspected.conceptFile}</span>
              {inspected.release && <> · {t("sd.vocabImport.release", { release: inspected.release })}</>}
            </p>
            {vocabularies.length > 0 && phase === "preview" && (
              <div className="flex items-center gap-1">
                <span className="mr-2 text-xs text-muted-foreground">{t("sd.vocabImport.selected", { count: selected.size })}</span>
                <Button size="xs" variant="ghost" onClick={() => setSelected(new Set(pickable.map((v) => v.vocabularyId)))}>
                  {t("sd.vocabImport.selectAll")}
                </Button>
                <Button size="xs" variant="ghost" onClick={() => setSelected(new Set())}>
                  {t("sd.vocabImport.selectNone")}
                </Button>
              </div>
            )}
          </div>
          <p className="rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground">{t("sd.vocabImport.sizeWarning")}</p>

          {phase === "importing" && (
            <div className="space-y-1.5">
              <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-full bg-primary transition-[width]" style={{ width: `${percent}%` }} />
              </div>
              <p className="text-xs text-muted-foreground">
                {t("sd.vocabImport.importing", { rows: formatNumber(progress?.rows ?? 0, locale) })} · {percent} % · {t("sd.vocabImport.keepOpen")}
              </p>
            </div>
          )}

          {vocabularies.length === 0 ? (
            <p className="text-xs text-muted-foreground">{t("sd.vocabImport.noVocabularyFile")}</p>
          ) : (
            <DataTable
              data={choices}
              columns={columns}
              rowKey={(c) => c.vocabularyId}
              columnVisibility={visibility}
              onColumnVisibilityChange={setVisibility}
              emptyMessage={t("sd.noResults")}
              labels={tableLabels(t)}
              rowClassName={(c) => (c.count === 0 ? "text-muted-foreground" : undefined)}
            />
          )}
        </div>
      )}

      {notice && <p role="status" className="mt-3 text-xs text-muted-foreground">{notice}</p>}
      <VocabErrorLine error={error} className="mt-3 text-xs text-destructive" />
    </DialogShell>
  );
}
