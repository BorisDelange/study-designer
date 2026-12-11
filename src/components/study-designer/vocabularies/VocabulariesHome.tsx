import { useEffect, useState, type MouseEvent } from "react";
import { ArrowRight, BookMarked, HardDrive, Library, type LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { PageContainer, PageHeader } from "@/components/ui/page-header";
import { cn } from "@/lib/utils";
import { listDictionaries, listVocabularies } from "@/lib/study-designer/vocabularies/vocab-db";
import { useVocabLabels } from "./labels";
import { goToSection, type VocabSection } from "./vocab-routes";

interface EntryCardProps {
  section: Exclude<VocabSection, "home">;
  icon: LucideIcon;
  /** Tinted icon square, one hue per kind (docs/ui-patterns.md). */
  tint: string;
  title: string;
  description: string;
  count: string | null;
  openLabel: string;
}

function EntryCard({ section, icon: Icon, tint, title, description, count, openLabel }: EntryCardProps) {
  const open = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    goToSection(section);
  };
  return (
    <a href={`?section=${section}`} onClick={open} className="group rounded-xl no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <Card className="h-full gap-0 px-5 py-5 transition-colors group-hover:bg-accent">
        <div className={cn("flex size-10 items-center justify-center rounded-lg", tint)}>
          <Icon size={20} />
        </div>
        <h2 className="mt-4 text-sm font-semibold text-card-foreground">{title}</h2>
        <p className="mt-1 flex-1 text-xs leading-5 text-muted-foreground">{description}</p>
        <div className="mt-4 flex items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">{count}</span>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-foreground">
            {openLabel}
            <ArrowRight size={14} className="transition-transform group-hover:translate-x-0.5" />
          </span>
        </div>
      </Card>
    </a>
  );
}

export default function VocabulariesHome() {
  const { t } = useVocabLabels();
  const [counts, setCounts] = useState<{ vocabularies: number; dictionaries: number } | null>(null);

  useEffect(() => {
    Promise.all([listVocabularies(), listDictionaries()])
      .then(([v, d]) => setCounts({ vocabularies: v.length, dictionaries: d.length }))
      .catch(() => setCounts(null));
  }, []);

  return (
    <PageContainer width="4xl">
      <PageHeader title={t("sd.vocabularies.title")} description={t("sd.vocabularies.description")} />

      <div className="mt-6 flex items-start gap-3 rounded-lg border bg-muted/40 px-4 py-3">
        <HardDrive size={16} className="mt-0.5 shrink-0 text-muted-foreground" />
        <p className="text-xs text-muted-foreground">{t("sd.vocabularies.localNotice")}</p>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <EntryCard
          section="ohdsi"
          icon={Library}
          tint="bg-sky-500/10 text-sky-600 dark:text-sky-400"
          title={t("sd.vocabularies.ohdsiTitle")}
          description={t("sd.vocabularies.ohdsiCardDesc")}
          count={counts ? t("sd.vocabularies.ohdsiCount", { count: counts.vocabularies }) : null}
          openLabel={t("sd.vocabularies.open")}
        />
        <EntryCard
          section="dictionaries"
          icon={BookMarked}
          tint="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
          title={t("sd.vocabularies.dictionariesTitle")}
          description={t("sd.vocabularies.dictionariesCardDesc")}
          count={counts ? t("sd.vocabularies.dictionariesCount", { count: counts.dictionaries }) : null}
          openLabel={t("sd.vocabularies.open")}
        />
      </div>
    </PageContainer>
  );
}
