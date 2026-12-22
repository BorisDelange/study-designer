import { lazy, Suspense, useState, type ReactNode } from "react";
import { FileText, Info, ListChecks, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  getConceptSetCategory,
  getConceptSetOrganization,
  getConceptSetSubcategory,
} from "@/lib/study-designer/concept-sets";
import type { ColumnVisibility } from "@/lib/data-table";
import type { ConceptSet, ConceptSetItem } from "@/lib/study-designer/types";
import { tableLabels } from "../ui/table-labels";

// Its Markdown renderer drops raw HTML: the text comes from a repository the user named.
const ConceptSetDescription = lazy(() => import("../vocabularies/ConceptSetDescription"));

export type PickerDetailTab = "details" | "concepts" | "description";

interface ConceptSetPickerDetailProps {
  set: ConceptSet;
  locale: string;
  t: (key: string) => string;
  tab: PickerDetailTab;
  onTabChange: (tab: PickerDetailTab) => void;
  /** The set's concepts as it would be added: its resolved list, else its expression's items. */
  concepts: ConceptSetItem[];
  loading: boolean;
  error: boolean;
}

/** Older dictionary files put these at the set's top level rather than in `metadata`. */
type LooseSet = ConceptSet & { description?: string; createdBy?: string; createdDate?: string; modifiedDate?: string; metadata?: { longDescription?: string } };

function Fact({ label, children }: { label: string; children: ReactNode }) {
  if (children === undefined || children === null || children === "") return null;
  return (
    <div className="flex items-start gap-2 rounded border-l-[3px] border-slate-300 bg-muted/50 px-3 py-2 dark:border-slate-600">
      <span className="min-w-[100px] shrink-0 text-xs font-semibold text-muted-foreground">{label}</span>
      <div className="min-w-0 text-xs text-foreground">{children}</div>
    </div>
  );
}

/** A dictionary's set seen from the picker, before it is added: its facts, concepts and long description. */
export default function ConceptSetPickerDetail({ set, locale, t, tab, onTabChange, concepts, loading, error }: ConceptSetPickerDetailProps) {
  const loose = set as LooseSet;
  const trans = set.metadata?.translations;
  const localized = trans ? (locale === "fr" ? trans.fr : trans.en) : undefined;
  const longDesc = localized?.longDescription || loose.metadata?.longDescription || "";
  const desc = set.metadata?.description || loose.description || "";
  const author = set.metadata?.createdByDetails;

  const [visibility, setVisibility] = useState<ColumnVisibility>({ conceptId: true, conceptName: true, vocabularyId: true, domainId: true, conceptCode: true });
  const columns: DataTableColumn<ConceptSetItem>[] = [
    { id: "conceptId", header: t("sd.conceptSets.conceptId"), accessor: (i) => i.concept.conceptId, filter: true, width: 110, cellClassName: "font-mono text-muted-foreground" },
    { id: "conceptName", header: t("sd.conceptSets.conceptName"), accessor: (i) => i.concept.conceptName, filter: true },
    { id: "vocabularyId", header: t("sd.conceptSets.vocabularyId"), accessor: (i) => i.concept.vocabularyId, filter: "select", width: 130 },
    { id: "domainId", header: t("sd.conceptSets.domainId"), accessor: (i) => i.concept.domainId, filter: "select", width: 130 },
    { id: "conceptCode", header: t("sd.conceptSets.conceptCode"), accessor: (i) => i.concept.conceptCode ?? "", filter: true, width: 110, cellClassName: "font-mono text-muted-foreground" },
  ];

  return (
    <Tabs value={tab} onValueChange={(v) => onTabChange(v as PickerDetailTab)} className="h-full">
      <TabsList className="shrink-0">
        <TabsTrigger value="details" className="gap-1.5 px-3"><Info size={14} />{t("sd.conceptSets.detail.tabDetails")}</TabsTrigger>
        <TabsTrigger value="concepts" className="gap-1.5 px-3">
          <ListChecks size={14} />
          {t("sd.conceptSets.detail.tabConcepts")}
          {concepts.length > 0 && <Badge variant="secondary">{concepts.length}</Badge>}
        </TabsTrigger>
        {longDesc && (
          <TabsTrigger value="description" className="gap-1.5 px-3"><FileText size={14} />{t("sd.conceptSets.detail.tabDescription")}</TabsTrigger>
        )}
      </TabsList>

      <TabsContent value="details" className="space-y-4 pt-3">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Fact label={t("sd.conceptSets.category")}>{getConceptSetCategory(set, locale)}</Fact>
          <Fact label={t("sd.conceptSets.subcategory")}>{getConceptSetSubcategory(set, locale)}</Fact>
          {author ? (
            <Fact label={t("sd.conceptSets.detail.author")}>
              <span className="font-medium">{[author.firstName, author.lastName].filter(Boolean).join(" ")}</span>
              {author.orcid && <span className="ml-1.5 font-mono text-[10px] text-muted-foreground">({author.orcid})</span>}
              {author.affiliation && <p className="mt-0.5 text-muted-foreground">{author.affiliation}</p>}
            </Fact>
          ) : (
            <Fact label={t("sd.conceptSets.detail.author")}>{loose.createdBy}</Fact>
          )}
          <Fact label={t("sd.conceptSets.detail.organization")}>{getConceptSetOrganization(set)}</Fact>
          <Fact label={t("sd.conceptSets.detail.createdDate")}>{loose.createdDate}</Fact>
          <Fact label={t("sd.conceptSets.detail.modifiedDate")}>{loose.modifiedDate}</Fact>
        </div>

        {desc && (
          <div>
            <h4 className="mb-1 text-xs font-semibold text-muted-foreground">{t("sd.conceptSets.detail.description")}</h4>
            <p className="text-xs text-foreground">{desc}</p>
          </div>
        )}

        {set.metadata?.tags && set.metadata.tags.length > 0 && (
          <div>
            <h4 className="mb-1 text-xs font-semibold text-muted-foreground">{t("sd.conceptSets.detail.tags")}</h4>
            <div className="flex flex-wrap gap-1">
              {set.metadata.tags.map((tag) => <Badge key={tag} variant="outline">{tag}</Badge>)}
            </div>
          </div>
        )}
      </TabsContent>

      <TabsContent value="concepts" className="pt-3">
        {loading ? (
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            {t("sd.conceptSets.detail.loadingConcepts")}
          </div>
        ) : error ? (
          <p className="text-xs text-destructive">{t("sd.conceptSets.detail.errorLoading")}</p>
        ) : (
          <DataTable
            data={concepts}
            columns={columns}
            rowKey={(i) => `${i.concept.conceptId}-${concepts.indexOf(i)}`}
            columnVisibility={visibility}
            onColumnVisibilityChange={setVisibility}
            emptyMessage={t("sd.noResults")}
            labels={tableLabels(t)}
            pageSize={25}
          />
        )}
      </TabsContent>

      {longDesc && (
        <TabsContent value="description" className="pt-3">
          <Suspense fallback={<Loader2 size={16} className="animate-spin text-muted-foreground" />}>
            <ConceptSetDescription text={longDesc} />
          </Suspense>
        </TabsContent>
      )}
    </Tabs>
  );
}
