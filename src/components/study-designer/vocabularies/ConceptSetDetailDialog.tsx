import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { Check, FileText, Info, ListChecks, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { DialogShell } from "@/components/ui/dialog-shell";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-xs">
                <thead className="bg-muted/50 text-left text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-medium">{t("sd.conceptSets.conceptId")}</th>
                    <th className="px-3 py-2 font-medium">{t("sd.conceptSets.conceptName")}</th>
                    <th className="px-3 py-2 font-medium">{t("sd.conceptSets.conceptCode")}</th>
                    <th className="px-3 py-2 font-medium">{t("sd.conceptSets.vocabularyId")}</th>
                    <th className="px-3 py-2 font-medium">{t("sd.conceptSets.domainId")}</th>
                    <th className="px-3 py-2 text-center font-medium">{t("sd.conceptSets.excluded")}</th>
                    <th className="px-3 py-2 text-center font-medium">{t("sd.dictionaries.descendants")}</th>
                    <th className="px-3 py-2 text-center font-medium">{t("sd.dictionaries.mapped")}</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, i) => (
                    <tr key={`${item.concept.conceptId}-${i}`} className="border-t">
                      <td className="px-3 py-1.5 font-mono">{item.concept.conceptId}</td>
                      <td className="px-3 py-1.5">{item.concept.conceptName}</td>
                      <td className="px-3 py-1.5 font-mono">{item.concept.conceptCode}</td>
                      <td className="px-3 py-1.5">{item.concept.vocabularyId}</td>
                      <td className="px-3 py-1.5">{item.concept.domainId}</td>
                      <td className="px-3 py-1.5 text-center">{item.isExcluded && <Check size={12} className="inline" />}</td>
                      <td className="px-3 py-1.5 text-center">{item.includeDescendants && <Check size={12} className="inline" />}</td>
                      <td className="px-3 py-1.5 text-center">{item.includeMapped && <Check size={12} className="inline" />}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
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
