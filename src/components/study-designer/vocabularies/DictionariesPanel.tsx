import { useCallback, useEffect, useState } from "react";
import { BookMarked, ExternalLink, Plus, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import ConfirmDialog from "@/components/study-designer/ui/ConfirmDialog";
import {
  DEFAULT_BRANCH,
  INDICATE_REPO,
  sameRepo,
  type DataDictionary,
} from "@/lib/study-designer/vocabularies/dictionary-content";
import { deleteDictionary, listDictionaries } from "@/lib/study-designer/vocabularies/vocab-db";
import { errorText, formatDate, useVocabLabels } from "./labels";
import DictionarySyncDialog, { type SyncTarget } from "./DictionarySyncDialog";

/**
 * The data dictionaries installed in this browser: concept sets, with their unit
 * conversions and recommended units, synced from a repository or a ZIP. The
 * protocol's concept set picker reads them.
 */
export default function DictionariesPanel() {
  const { t, locale } = useVocabLabels();
  const [dictionaries, setDictionaries] = useState<DataDictionary[] | null>(null);
  const [syncTarget, setSyncTarget] = useState<SyncTarget | null>(null);
  const [toDelete, setToDelete] = useState<DataDictionary | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    listDictionaries()
      .then(setDictionaries)
      .catch((err) => {
        setError(errorText(t, err));
        setDictionaries([]);
      });
  }, [t]);

  useEffect(reload, [reload]);

  const indicateInstalled = (dictionaries ?? []).some((d) => sameRepo(d.sourceRepo, INDICATE_REPO));

  const confirmDelete = () => {
    const d = toDelete;
    setToDelete(null);
    if (d) deleteDictionary(d.id).then(reload).catch((err) => setError(errorText(t, err)));
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-sm font-semibold text-foreground">{t("sd.vocabularies.dictionariesTitle")}</h2>
        <Button onClick={() => setSyncTarget({ kind: "new" })}>
          <Plus size={14} />
          {t("sd.dictionaries.add")}
        </Button>
      </div>

      {dictionaries !== null && !indicateInstalled && (
        <Card className="flex-row items-center gap-3 border-dashed px-4 py-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10">
            <Sparkles size={18} className="text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="truncate text-sm font-medium text-foreground">{t("sd.dictionary.indicateName")}</span>
              <Badge variant="secondary">{t("sd.dictionaries.suggested")}</Badge>
            </div>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">
              {t("sd.dictionary.indicateDesc")} · {INDICATE_REPO.replace(/^https:\/\//, "")}
            </p>
          </div>
          <Button variant="outline" onClick={() => setSyncTarget({ kind: "new", repo: { url: INDICATE_REPO, branch: DEFAULT_BRANCH } })}>
            {t("sd.dictionaries.install")}
          </Button>
        </Card>
      )}

      {dictionaries === null ? null : dictionaries.length === 0 ? (
        <Card>
          <EmptyState icon={BookMarked} title={t("sd.dictionaries.emptyTitle")} description={t("sd.dictionaries.emptyDesc")} />
        </Card>
      ) : (
        <div className="space-y-2">
          {dictionaries.map((d) => (
            <Card key={d.id} data-testid="dictionary-row" className="flex-row items-center gap-3 px-4 py-3">
              <BookMarked size={16} className="shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="truncate text-sm font-medium text-foreground">{d.name}</span>
                  {d.sourceRepo ? (
                    <a
                      href={d.sourceRepo.replace(/\.git$/, "")}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground no-underline hover:text-foreground"
                    >
                      <span className="truncate">{d.sourceRepo.replace(/^https?:\/\//, "")}{d.branch ? ` @ ${d.branch}` : ""}</span>
                      <ExternalLink size={11} className="shrink-0" />
                    </a>
                  ) : (
                    <span className="truncate text-xs text-muted-foreground">{t("sd.dictionaries.fromZip")}</span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {t("sd.dictionaries.counts", { sets: d.conceptSetCount, conversions: d.unitConversionCount, units: d.recommendedUnitCount })}
                  {" · "}
                  {t("sd.dictionaries.syncedOn", { date: formatDate(d.syncedAt, locale) })}
                  {d.commit && <span className="font-mono"> ({d.commit.slice(0, 7)})</span>}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Button size="sm-tight" variant="outline" onClick={() => setSyncTarget({ kind: "update", dictionary: d })}>
                  <RefreshCw size={12} />
                  {t("sd.dictionaries.update")}
                </Button>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="text-muted-foreground hover:text-destructive"
                      aria-label={t("sd.dictionaries.delete")}
                      onClick={() => setToDelete(d)}
                    >
                      <Trash2 size={14} />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{t("sd.dictionaries.delete")}</TooltipContent>
                </Tooltip>
              </div>
            </Card>
          ))}
        </div>
      )}

      {error && <p className="text-xs text-destructive">{error}</p>}

      <DictionarySyncDialog target={syncTarget} onClose={() => setSyncTarget(null)} onDone={reload} />

      <ConfirmDialog
        open={toDelete !== null}
        onClose={() => setToDelete(null)}
        onConfirm={confirmDelete}
        title={t("sd.dictionaries.deleteTitle", { name: toDelete?.name ?? "" })}
        message={t("sd.dictionaries.deleteDesc", { count: toDelete?.conceptSetCount ?? 0 })}
        confirmLabel={t("sd.dialog.confirmDelete")}
        cancelLabel={t("sd.dialog.cancel")}
        variant="destructive"
      />
    </div>
  );
}
