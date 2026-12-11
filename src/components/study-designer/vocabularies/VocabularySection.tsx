import type { MouseEvent } from "react";
import { ArrowLeft, Database, ListTree, Search, Settings2 } from "lucide-react";
import { PageContainer, PageHeader } from "@/components/ui/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUrlTab } from "@/hooks/use-url-tab";
import { useVocabLabels } from "./labels";
import { goToSection, sectionHref } from "./vocab-routes";
import ConceptSetsBrowser from "./ConceptSetsBrowser";
import ConceptsBrowser from "./ConceptsBrowser";
import DictionariesPanel from "./DictionariesPanel";
import VocabularyLibraryPanel from "./VocabularyLibraryPanel";

const TABS = ["browse", "manage"] as const;
type SectionTab = (typeof TABS)[number];

interface VocabularySectionProps {
  section: "ohdsi" | "dictionaries";
}

/** One kind of terminology: browse what is installed, or manage it. */
export default function VocabularySection({ section }: VocabularySectionProps) {
  const { t } = useVocabLabels();
  const [tab, setTab] = useUrlTab<SectionTab>({ key: `vocabularies:${section}`, tabs: TABS, defaultTab: "browse" });
  const ohdsi = section === "ohdsi";

  const back = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    goToSection("home");
  };

  return (
    <PageContainer width="5xl">
      <PageHeader
        above={
          <a
            href={sectionHref("home")}
            onClick={back}
            className="inline-flex items-center gap-1 text-xs text-muted-foreground no-underline transition-colors hover:text-foreground"
          >
            <ArrowLeft size={13} />
            {t("sd.vocabularies.back")}
          </a>
        }
        title={ohdsi ? t("sd.vocabularies.ohdsiTitle") : t("sd.vocabularies.dictionariesTitle")}
      />

      <Tabs value={tab} onValueChange={(v) => setTab(v as SectionTab)} className="mt-6">
        <TabsList className="w-full">
          <TabsTrigger value="browse" className="flex-1">
            {ohdsi ? <Search size={14} /> : <ListTree size={14} />}
            {ohdsi ? t("sd.vocabularies.tabConcepts") : t("sd.vocabularies.tabConceptSets")}
          </TabsTrigger>
          <TabsTrigger value="manage" className="flex-1">
            {ohdsi ? <Database size={14} /> : <Settings2 size={14} />}
            {ohdsi ? t("sd.vocabularies.tabManageVocabularies") : t("sd.vocabularies.tabManageDictionaries")}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="browse" className="pt-4">
          {ohdsi ? <ConceptsBrowser onManage={() => setTab("manage")} /> : <ConceptSetsBrowser onManage={() => setTab("manage")} />}
        </TabsContent>
        <TabsContent value="manage" className="pt-4">
          {ohdsi ? <VocabularyLibraryPanel /> : <DictionariesPanel />}
        </TabsContent>
      </Tabs>
    </PageContainer>
  );
}
