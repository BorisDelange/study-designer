import { useEffect, useState } from "react";
import { ArrowRight, BookMarked } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CardGrid } from "@/components/ui/card-grid";
import { EmptyState } from "@/components/ui/empty-state";
import type { DataDictionary } from "@/lib/study-designer/vocabularies/dictionary-content";
import { listDictionaries } from "@/lib/study-designer/vocabularies/vocabulary-store";
import { localeBase } from "@/lib/study-designer/routes";

interface DictionarySelectorProps {
  onSelectDictionary: (dictionary: DataDictionary) => void;
  t: (key: string) => string;
  locale: string;
}

/** The Vocabularies page's dictionaries section, manage tab. */
function manageHref(locale: string): string {
  return `${localeBase(locale)}/vocabularies?section=dictionaries&tab=manage`;
}

/**
 * The data dictionaries installed in this browser (Vocabularies page), to pick
 * concept sets from. Installing, updating and deleting them happens there.
 */
export default function DictionarySelector({ onSelectDictionary, t, locale }: DictionarySelectorProps) {
  const [dictionaries, setDictionaries] = useState<DataDictionary[] | null>(null);

  useEffect(() => {
    listDictionaries().then(setDictionaries).catch(() => setDictionaries([]));
  }, []);

  if (dictionaries === null) return null;

  const manageLink = (
    <Button asChild variant="outline">
      {/* Same tab: a second one would hold its own copy of the protocols, out of step. */}
      <a href={manageHref(locale)} className="no-underline">
        {t("sd.dictionary.manage")}
        <ArrowRight size={14} />
      </a>
    </Button>
  );

  if (dictionaries.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={BookMarked}
          title={t("sd.dictionary.noneInstalled")}
          description={t("sd.dictionary.noneInstalledDesc")}
          action={manageLink}
        />
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-muted-foreground">{t("sd.dictionary.selectDictionary")}</p>
        {manageLink}
      </div>
      <CardGrid>
        {dictionaries.map((d) => (
          <button
            key={d.id}
            type="button"
            onClick={() => onSelectDictionary(d)}
            className="group rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Card className="h-full gap-0 px-5 py-5 transition-colors group-hover:bg-accent">
              <div className="flex size-10 items-center justify-center rounded-lg bg-emerald-500/10">
                <BookMarked size={20} className="text-emerald-600 dark:text-emerald-400" />
              </div>
              <h3 className="mt-3 text-sm font-semibold text-card-foreground">{d.name}</h3>
              <p className="mt-1 truncate text-xs text-muted-foreground">
                {d.sourceRepo ? d.sourceRepo.replace(/^https?:\/\//, "") : ""}
              </p>
              <p className="mt-2 text-xs text-muted-foreground">
                {t("sd.dictionary.setsCount").replace("{count}", String(d.conceptSetCount))}
              </p>
              <span className="mt-3 text-xs font-medium text-foreground group-hover:underline">
                {t("sd.dictionary.browse")} →
              </span>
            </Card>
          </button>
        ))}
      </CardGrid>
    </div>
  );
}
