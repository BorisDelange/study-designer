import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Database, Download, Loader2, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useCan } from "@/hooks/use-session";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import ConfirmDialog from "@/components/study-designer/ui/ConfirmDialog";
import { libraryReleases, type LibraryVocabulary } from "@/lib/study-designer/vocabularies/athena";
import { listVocabularies, removeVocabulary, storageEstimate } from "@/lib/study-designer/vocabularies/vocabulary-store";
import { describeError, formatBytes, formatDate, formatNumber, useVocabLabels, VocabErrorLine, type VocabError } from "./labels";
import ImportVocabulariesDialog from "./ImportVocabulariesDialog";

/**
 * The OHDSI vocabularies imported in this browser, from ATHENA downloads. One
 * version of each vocabulary at a time: importing one again replaces it.
 */
export default function VocabularyLibraryPanel() {
  const { t, locale } = useVocabLabels();
  const [vocabularies, setVocabularies] = useState<LibraryVocabulary[] | null>(null);
  const [storage, setStorage] = useState<{ usage: number; quota: number } | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [toRemove, setToRemove] = useState<LibraryVocabulary | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [error, setError] = useState<VocabError | null>(null);
  // In server mode, the instance's vocabularies: the admin imports and removes them.
  const canImport = useCan()("vocabulary:import");

  const reload = useCallback(() => {
    listVocabularies()
      .then(setVocabularies)
      .catch((err) => {
        setError(describeError(t, err));
        setVocabularies([]);
      });
    storageEstimate().then(setStorage).catch(() => setStorage(null));
  }, [t]);

  useEffect(reload, [reload]);

  const confirmRemove = () => {
    const v = toRemove;
    setToRemove(null);
    if (!v) return;
    setRemoving(v.vocabularyId);
    setError(null);
    removeVocabulary(v.vocabularyId)
      .then(reload)
      .catch((err) => setError(describeError(t, err)))
      .finally(() => setRemoving(null));
  };

  const releases = libraryReleases(vocabularies ?? []);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-sm font-semibold text-foreground">{t("sd.vocabularies.ohdsiTitle")}</h2>
        {canImport && (
          <Button onClick={() => setImportOpen(true)} disabled={removing !== null}>
            <Download size={14} />
            {t("sd.vocabLibrary.import")}
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">{t("sd.vocabLibrary.intro")}</p>

      {releases.length > 1 && (
        <div className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-foreground">
          <AlertTriangle size={14} className="mt-0.5 shrink-0 text-warning" />
          {t("sd.vocabLibrary.mixedReleases", { releases: releases.join(", ") })}
        </div>
      )}

      {vocabularies === null ? null : vocabularies.length === 0 ? (
        <Card>
          <EmptyState icon={Database} title={t("sd.vocabLibrary.emptyTitle")} description={t("sd.vocabLibrary.emptyDesc")} />
        </Card>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-xs">
            <thead className="bg-muted/50 text-left text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">{t("sd.vocabLibrary.colVocabulary")}</th>
                <th className="px-3 py-2 font-medium">{t("sd.vocabLibrary.colName")}</th>
                <th className="px-3 py-2 font-medium">{t("sd.vocabLibrary.colVersion")}</th>
                <th className="px-3 py-2 font-medium">{t("sd.vocabLibrary.colRelease")}</th>
                <th className="px-3 py-2 text-right font-medium">{t("sd.vocabLibrary.colConcepts")}</th>
                <th className="px-3 py-2 font-medium">{t("sd.vocabLibrary.colImported")}</th>
                <th className="w-10 px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {vocabularies.map((v) => (
                <tr key={v.vocabularyId} className="border-t">
                  <td className="px-3 py-1.5 font-mono">{v.vocabularyId}</td>
                  <td className="px-3 py-1.5">{v.vocabularyName}</td>
                  <td className="px-3 py-1.5 text-muted-foreground">{v.vocabularyVersion}</td>
                  <td className="px-3 py-1.5 text-muted-foreground">{v.release}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">
                    {v.incomplete ? (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Badge variant="outline" tabIndex={0} className="border-warning/40 text-warning">{t("sd.vocabLibrary.incomplete")}</Badge>
                        </TooltipTrigger>
                        <TooltipContent side="left" className="max-w-xs">{t("sd.vocabLibrary.incompleteHint")}</TooltipContent>
                      </Tooltip>
                    ) : (
                      formatNumber(v.conceptCount, locale)
                    )}
                  </td>
                  <td className="px-3 py-1.5 text-muted-foreground">{formatDate(v.importedAt, locale)}</td>
                  <td className="px-3 py-1.5 text-right">
                    {!canImport ? null : removing === v.vocabularyId ? (
                      <Loader2 size={12} className="inline animate-spin text-muted-foreground" aria-label={t("sd.vocabLibrary.removing", { vocabulary: v.vocabularyId })} />
                    ) : (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            className="text-muted-foreground hover:text-destructive"
                            aria-label={t("sd.vocabLibrary.remove")}
                            disabled={removing !== null}
                            onClick={() => setToRemove(v)}
                          >
                            <Trash2 size={12} />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent side="left">{t("sd.vocabLibrary.remove")}</TooltipContent>
                      </Tooltip>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {removing && (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 size={12} className="animate-spin" />
          {t("sd.vocabLibrary.removing", { vocabulary: removing })}
        </p>
      )}
      {storage && (
        <p className="text-xs text-muted-foreground">
          {t("sd.vocabLibrary.storage", { usage: formatBytes(storage.usage, locale), quota: formatBytes(storage.quota, locale) })}
        </p>
      )}
      <VocabErrorLine error={error} />

      <ImportVocabulariesDialog open={importOpen} onOpenChange={setImportOpen} library={vocabularies ?? []} onImported={reload} />

      <ConfirmDialog
        open={toRemove !== null}
        onClose={() => setToRemove(null)}
        onConfirm={confirmRemove}
        title={t("sd.vocabLibrary.removeTitle", { vocabulary: toRemove?.vocabularyId ?? "" })}
        message={t("sd.vocabLibrary.removeDesc", { count: formatNumber(toRemove?.conceptCount ?? 0, locale) })}
        confirmLabel={t("sd.dialog.confirmDelete")}
        cancelLabel={t("sd.dialog.cancel")}
        variant="destructive"
      />
    </div>
  );
}
