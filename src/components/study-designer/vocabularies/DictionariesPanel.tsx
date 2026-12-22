import { useCallback, useEffect, useState } from "react";
import { BookMarked, CalendarSync, ExternalLink, FileArchive, ListTree, MoreHorizontal, Plus, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useCan } from "@/hooks/use-session";
import { Card } from "@/components/ui/card";
import { CardGrid } from "@/components/ui/card-grid";
import { EmptyState } from "@/components/ui/empty-state";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { TruncatedText } from "@/components/ui/truncated-text";
import { cardMenuTriggerClass } from "@/lib/utils";
import ConfirmDialog from "@/components/study-designer/ui/ConfirmDialog";
import {
  DEFAULT_BRANCH,
  INDICATE_REPO,
  sameRepo,
  type DataDictionary,
} from "@/lib/study-designer/vocabularies/dictionary-content";
import { deleteDictionary, listDictionaries } from "@/lib/study-designer/vocabularies/vocabulary-store";
import { describeError, formatDate, useVocabLabels, VocabErrorLine, type VocabError } from "./labels";
import DictionarySyncDialog, { type SyncTarget } from "./DictionarySyncDialog";

interface DictionaryCardProps {
  dictionary: DataDictionary;
  onBrowse: () => void;
  onUpdate: () => void;
  onDelete: () => void;
}

/** An installed dictionary, as the app's other cards: a click lists its concept sets, the "…" menu updates or deletes it. */
function DictionaryCard({ dictionary: d, onBrowse, onUpdate, onDelete }: DictionaryCardProps) {
  const { t, locale } = useVocabLabels();
  const canEdit = useCan()("vocabulary:import");
  const repo = d.sourceRepo?.replace(/\.git$/, "");
  const line = (Icon: typeof ListTree, text: string) => (
    <div className="flex min-w-0 items-center gap-1.5">
      <Icon size={12} className="shrink-0" />
      <span className="truncate">{text}</span>
    </div>
  );
  return (
    <Card
      data-testid="dictionary-row"
      role="button"
      tabIndex={0}
      aria-label={d.name}
      className="relative flex min-h-40 cursor-pointer flex-col gap-0 py-0 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      onClick={onBrowse}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onBrowse();
        }
      }}
    >
      <div className="flex flex-1 flex-col px-4 py-5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <BookMarked size={20} />
            </div>
            <div className="min-w-0 flex-1">
              <TruncatedText text={d.name} className="text-sm font-medium text-card-foreground" />
              <div className="mt-0.5 flex flex-wrap gap-1">
                {d.branch && <Badge variant="outline">{d.branch}</Badge>}
                {d.commit && <Badge variant="outline" className="font-mono">{d.commit.slice(0, 7)}</Badge>}
              </div>
            </div>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" className={cardMenuTriggerClass} aria-label={t("sd.common.actions")} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                <MoreHorizontal size={14} />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
              <DropdownMenuItem onClick={onBrowse} className="cursor-pointer">
                <ListTree size={14} />
                {t("sd.dictionaries.browse")}
              </DropdownMenuItem>
              {canEdit && (
                <>
                  <DropdownMenuItem onClick={onUpdate} className="cursor-pointer">
                    <RefreshCw size={14} />
                    {t("sd.dictionaries.update")}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={onDelete} className="cursor-pointer text-destructive focus:text-destructive">
                    <Trash2 size={14} className="text-destructive" />
                    {t("sd.dictionaries.delete")}
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <div className="mt-3 flex-1 space-y-1 text-xs text-muted-foreground">
          {repo ? (
            <a
              href={repo}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="flex min-w-0 items-center gap-1.5 text-muted-foreground no-underline hover:text-foreground"
            >
              <ExternalLink size={12} className="shrink-0" />
              <span className="truncate">{repo.replace(/^https?:\/\//, "")}</span>
            </a>
          ) : (
            line(FileArchive, t("sd.dictionaries.fromZip"))
          )}
          {line(ListTree, t("sd.dictionaries.setCount", { count: d.conceptSetCount }))}
          {d.syncedAt && line(CalendarSync, t("sd.dictionaries.syncedOnCap", { date: formatDate(d.syncedAt, locale) }))}
        </div>
      </div>
    </Card>
  );
}

/**
 * The data dictionaries installed in this browser: concept sets, with their unit
 * conversions and recommended units, synced from a repository or a ZIP. The
 * protocol's concept set picker reads them. Shown as cards, as the app's other lists.
 */
export default function DictionariesPanel({ onBrowse }: { onBrowse: (dictionary: DataDictionary) => void }) {
  const { t } = useVocabLabels();
  const [dictionaries, setDictionaries] = useState<DataDictionary[] | null>(null);
  const [syncTarget, setSyncTarget] = useState<SyncTarget | null>(null);
  const [toDelete, setToDelete] = useState<DataDictionary | null>(null);
  const [error, setError] = useState<VocabError | null>(null);
  // In server mode, the instance's dictionaries: the admin installs, updates and removes them.
  const canEdit = useCan()("vocabulary:import");

  const reload = useCallback(() => {
    listDictionaries()
      .then(setDictionaries)
      .catch((err) => {
        setError(describeError(t, err));
        setDictionaries([]);
      });
  }, [t]);

  useEffect(reload, [reload]);

  const indicateInstalled = (dictionaries ?? []).some((d) => sameRepo(d.sourceRepo, INDICATE_REPO));

  const confirmDelete = () => {
    const d = toDelete;
    setToDelete(null);
    if (d) deleteDictionary(d.id).then(reload).catch((err) => setError(describeError(t, err)));
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-sm font-semibold text-foreground">{t("sd.vocabularies.dictionariesTitle")}</h2>
        {canEdit && (
          <Button onClick={() => setSyncTarget({ kind: "new" })}>
            <Plus size={14} />
            {t("sd.dictionaries.add")}
          </Button>
        )}
      </div>

      {canEdit && dictionaries !== null && !indicateInstalled && (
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
        <CardGrid>
          {dictionaries.map((d) => (
            <DictionaryCard
              key={d.id}
              dictionary={d}
              onBrowse={() => onBrowse(d)}
              onUpdate={() => setSyncTarget({ kind: "update", dictionary: d })}
              onDelete={() => setToDelete(d)}
            />
          ))}
        </CardGrid>
      )}

      <VocabErrorLine error={error} />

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
