import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { Check, FileText, Info, ListChecks, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { DialogShell } from "@/components/ui/dialog-shell";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { useColumnVisibility } from "@/hooks/use-column-visibility";
import { tableLabels } from "../ui/table-labels";
import {
  getConceptSetCategory,
  getConceptSetName,
  getConceptSetOrganization,
  getConceptSetSubcategory,
} from "@/lib/study-designer/concept-sets";
import type { StoredConceptSet } from "@/lib/study-designer/vocabularies/dictionary-content";
import { formatDate, useVocabLabels } from "./labels";
import ReviewStatusBadge, { reviewStatusLabel } from "./ReviewStatusBadge";

const ConceptSetDescription = lazy(() => import("./ConceptSetDescription"));

type DetailTab = "details" | "concepts" | "description";

interface ConceptSetDetailDialogProps {
  stored: StoredConceptSet | null;
  dictionaryName: string;
  onClose: () => void;
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  if (children === undefined || children === null || children === "") return null;
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 truncate text-sm text-foreground">{children}</dd>
    </div>
  );
}

/** A concept set of a dictionary: what it is, its concepts, its long description. */
export default function ConceptSetDetailDialog({ stored, dictionaryName, onClose }: ConceptSetDetailDialogProps) {
  const { t, locale } = useVocabLabels();
  const [tab, setTab] = useState<DetailTab>("details");

  useEffect(() => {
    if (stored) setTab("details");
  }, [stored]);

  const set = stored?.set;
  const meta = set?.metadata;
  const translation = locale === "fr" ? meta?.translations?.fr : meta?.translations?.en;
  const longDescription = translation?.longDescription ?? meta?.translations?.en?.longDescription;
  const description = translation?.shortDescription ?? meta?.description;
  const items = set?.expression.items ?? [];
  const [visibility, setVisibility] = useColumnVisibility("linkr-sd-dictionary-concept-columns", {
    conceptId: true, conceptName: true, conceptCode: true, vocabularyId: true, domainId: true, excluded: true, descendants: true, mapped: true,
  });
  type Item = (typeof items)[number];
  const flag = (on: boolean) => (on ? <Check size={12} className="inline" /> : null);
  const conceptColumns: DataTableColumn<Item>[] = [
    { id: "conceptId", header: t("sd.conceptSets.conceptId"), accessor: (i) => i.concept.conceptId, filter: true, width: 110, cellClassName: "font-mono" },
    { id: "conceptName", header: t("sd.conceptSets.conceptName"), accessor: (i) => i.concept.conceptName, filter: true },
    { id: "conceptCode", header: t("sd.conceptSets.conceptCode"), accessor: (i) => i.concept.conceptCode, filter: true, width: 110, cellClassName: "font-mono" },
    { id: "vocabularyId", header: t("sd.conceptSets.vocabularyId"), accessor: (i) => i.concept.vocabularyId, filter: true, width: 110 },
    { id: "domainId", header: t("sd.conceptSets.domainId"), accessor: (i) => i.concept.domainId, filter: true, width: 110 },
    { id: "excluded", header: t("sd.conceptSets.excluded"), accessor: (i) => !!i.isExcluded, align: "center", width: 80, cell: (i) => flag(!!i.isExcluded) },
    { id: "descendants", header: t("sd.dictionaries.descendants"), accessor: (i) => !!i.includeDescendants, align: "center", width: 90, cell: (i) => flag(!!i.includeDescendants) },
    { id: "mapped", header: t("sd.dictionaries.mapped"), accessor: (i) => !!i.includeMapped, align: "center", width: 80, cell: (i) => flag(!!i.includeMapped) },
  ];
  const category = set ? [getConceptSetCategory(set, locale), getConceptSetSubcategory(set, locale)].filter(Boolean).join(" › ") : "";

  return (
    <DialogShell
      open={stored !== null}
      onOpenChange={(open) => { if (!open) onClose(); }}
      kind="workbench"
      title={set ? getConceptSetName(set, locale) : ""}
      description={category || undefined}
    >
      {set && stored && (
        <Tabs value={tab} onValueChange={(v) => setTab(v as DetailTab)} className="h-full">
          <TabsList className="shrink-0">
            <TabsTrigger value="details" className="gap-1.5 px-3"><Info size={14} />{t("sd.conceptSets.detail.tabDetails")}</TabsTrigger>
            <TabsTrigger value="concepts" className="gap-1.5 px-3">
              <ListChecks size={14} />
              {t("sd.conceptSets.detail.tabConcepts")}
              <Badge variant="secondary">{items.length}</Badge>
            </TabsTrigger>
            {longDescription && (
              <TabsTrigger value="description" className="gap-1.5 px-3"><FileText size={14} />{t("sd.conceptSets.detail.tabDescription")}</TabsTrigger>
            )}
          </TabsList>

          <TabsContent value="details" className="space-y-5 pt-3">
            {description && <p className="text-sm leading-7 text-foreground">{description}</p>}
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <Fact label={t("sd.dictionaries.colDictionary")}>{dictionaryName}</Fact>
              <Fact label={t("sd.conceptSets.detail.version")}>{meta?.version}</Fact>
              <Fact label={t("sd.conceptSets.detail.reviewStatus")}>
                {meta?.reviewStatus ? (
                  <ReviewStatusBadge status={meta.reviewStatus} label={reviewStatusLabel(meta.reviewStatus, t)} />
                ) : undefined}
              </Fact>
              <Fact label={t("sd.conceptSets.detail.organization")}>{getConceptSetOrganization(set)}</Fact>
              <Fact label={t("sd.conceptSets.detail.author")}>{meta?.createdBy}</Fact>
              <Fact label={t("sd.conceptSets.detail.createdDate")}>{formatDate(meta?.createdDate, locale)}</Fact>
              <Fact label={t("sd.conceptSets.detail.modifiedDate")}>{formatDate(meta?.modifiedDate, locale)}</Fact>
              <Fact label={t("sd.dictionaries.file")}><span className="font-mono text-xs">{stored.sourcePath}</span></Fact>
            </dl>
            {meta?.tags && meta.tags.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {meta.tags.map((tag) => <Badge key={tag} variant="outline">{tag}</Badge>)}
              </div>
            )}
          </TabsContent>

          <TabsContent value="concepts" className="pt-3">
            <DataTable
              data={items}
              columns={conceptColumns}
              rowKey={(i) => `${i.concept.conceptId}-${items.indexOf(i)}`}
              columnVisibility={visibility}
              onColumnVisibilityChange={setVisibility}
              emptyMessage={t("sd.noResults")}
              labels={tableLabels(t)}
              pageSize={25}
            />
          </TabsContent>

          {longDescription && (
            <TabsContent value="description" className="pt-3">
              <Suspense fallback={<Loader2 size={16} className="animate-spin text-muted-foreground" />}>
                <ConceptSetDescription text={longDescription} />
              </Suspense>
            </TabsContent>
          )}
        </Tabs>
      )}
    </DialogShell>
  );
}
