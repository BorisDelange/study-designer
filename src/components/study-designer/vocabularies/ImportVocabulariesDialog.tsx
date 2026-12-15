import { useEffect, useRef, useState } from "react";
import { FileArchive, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DialogShell } from "@/components/ui/dialog-shell";
import {
  defaultSelection,
  importStatus,
  isConceptFile,
  isVocabularyFile,
  type ImportStatus,
  type LibraryVocabulary,
} from "@/lib/study-designer/vocabularies/athena";
import { importAthena, inspectAthena, type ImportProgress, type InspectResult } from "@/lib/study-designer/vocabularies/athena-client";
import { isZipName } from "@/lib/study-designer/vocabularies/zip-reader";
import { errorText, formatNumber, useVocabLabels } from "./labels";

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

/**
 * Import an ATHENA download: pick it, see per vocabulary whether it is new, held
 * at this version or at another one, tick what to bring in, then import (in a
 * worker, streamed into IndexedDB).
 */
export default function ImportVocabulariesDialog({ open, onOpenChange, library, onImported }: ImportVocabulariesDialogProps) {
  const { t, locale } = useVocabLabels();
  const fileInput = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<Phase>("source");
  const [files, setFiles] = useState<File[]>([]);
  const [inspected, setInspected] = useState<InspectResult | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [progress, setProgress] = useState<ImportProgress | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setPhase("source");
    setFiles([]);
    setInspected(null);
    setSelected(new Set());
    setProgress(null);
    setError(null);
  }, [open]);

  const inspect = async (picked: File[]) => {
    const usable = picked.filter((f) => isZipName(f.name) || isConceptFile(f.name) || isVocabularyFile(f.name));
    if (usable.length === 0) {
      setError(t("sd.vocabularies.errors.noConcept"));
      return;
    }
    setPhase("inspecting");
    setError(null);
    try {
      const result = await inspectAthena(usable);
      setFiles(usable);
      setInspected(result);
      setSelected(defaultSelection(result.vocabularies, library));
      setPhase("preview");
    } catch (err) {
      setError(errorText(t, err));
      setPhase("source");
    }
  };

  const runImport = async () => {
    if (!inspected) return;
    setPhase("importing");
    setError(null);
    try {
      await importAthena(
        {
          files,
          selected: inspected.vocabularies.length > 0 ? [...selected] : null,
          vocabularies: inspected.vocabularies,
          release: inspected.release,
          sourceName: files.map((f) => f.name).join(", "),
        },
        setProgress,
      );
      onImported();
      onOpenChange(false);
    } catch (err) {
      setError(errorText(t, err));
      setPhase("preview");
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

  return (
    <DialogShell
      open={open}
      onOpenChange={(next) => { if (!next && phase !== "importing" && phase !== "inspecting") onOpenChange(false); }}
      kind="workbench"
      title={t("sd.vocabImport.title")}
      description={t("sd.vocabImport.desc")}
      onConfirm={phase === "preview" || phase === "importing" ? () => { void runImport(); } : undefined}
      confirmLabel={t("sd.vocabImport.start")}
      confirmDisabled={phase !== "preview" || (vocabularies.length > 0 && selected.size === 0)}
      busy={phase === "importing"}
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
                <Button size="xs" variant="ghost" onClick={() => setSelected(new Set(vocabularies.map((v) => v.vocabularyId)))}>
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
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-xs">
                <thead className="bg-muted/50 text-left text-muted-foreground">
                  <tr>
                    <th className="w-8 px-3 py-2" />
                    <th className="px-3 py-2 font-medium">{t("sd.vocabLibrary.colVocabulary")}</th>
                    <th className="px-3 py-2 font-medium">{t("sd.vocabLibrary.colName")}</th>
                    <th className="px-3 py-2 font-medium">{t("sd.vocabLibrary.colVersion")}</th>
                    <th className="px-3 py-2 text-center font-medium">{t("sd.dictionaries.colStatus")}</th>
                  </tr>
                </thead>
                <tbody>
                  {vocabularies.map((v) => {
                    const status = importStatus(v, library);
                    const id = `vocab-import-${v.vocabularyId}`;
                    return (
                      <tr key={v.vocabularyId} className="border-t">
                        <td className="px-3 py-1.5">
                          <input
                            id={id}
                            type="checkbox"
                            className="size-3.5 accent-primary"
                            checked={selected.has(v.vocabularyId)}
                            disabled={phase === "importing"}
                            onChange={() => toggle(v.vocabularyId)}
                          />
                        </td>
                        <td className="px-3 py-1.5 font-mono"><label htmlFor={id} className="cursor-pointer">{v.vocabularyId}</label></td>
                        <td className="px-3 py-1.5">{v.vocabularyName}</td>
                        <td className="px-3 py-1.5 text-muted-foreground">{v.vocabularyVersion}</td>
                        <td className="px-3 py-1.5 text-center"><Badge variant={STATUS_VARIANT[status]}>{t(STATUS_LABEL[status])}</Badge></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {error && <p className="mt-3 text-xs text-destructive">{error}</p>}
    </DialogShell>
  );
}
