import { Loader2, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { SearchInput } from "@/components/ui/search-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ALL, type ConceptSearch } from "@/hooks/use-concept-search";
import type { AthenaConcept } from "@/lib/study-designer/vocabularies/athena";
import { cn } from "@/lib/utils";
import { errorText } from "./labels";

const STANDARD_OPTIONS = [
  { value: ALL, label: "sd.concepts.standardAll" },
  { value: "S", label: "sd.concepts.standardS" },
  { value: "C", label: "sd.concepts.standardC" },
  { value: "N", label: "sd.concepts.standardN" },
] as const;

interface ConceptSearchPanelProps {
  search: ConceptSearch;
  t: (key: string) => string;
  /** Rows become choices: a click picks one. Without it, the table is read only. */
  onPick?: (concept: AthenaConcept) => void;
  pickedId?: number | null;
  /** Concepts that cannot be picked, marked with `unavailableLabel` (already in the set). */
  unavailableIds?: Set<number>;
  unavailableLabel?: string;
  /** Height of the results, which then scroll on their own (in a dialog). */
  resultsClassName?: string;
  autoFocus?: boolean;
}

/**
 * The search of the imported OHDSI concepts: the search box and filters, then
 * the results. Used by the Vocabularies page's Concepts tab and by the dialog
 * that adds a concept to a protocol's concept set. The caller handles the case
 * where no vocabulary is imported.
 */
export default function ConceptSearchPanel({
  search,
  t,
  onPick,
  pickedId,
  unavailableIds,
  unavailableLabel,
  resultsClassName,
  autoFocus,
}: ConceptSearchPanelProps) {
  const { vocabularies, result, searching, error } = search;
  const pickable = (c: AthenaConcept) => !!onPick && !unavailableIds?.has(c.conceptId);

  return (
    <div className="space-y-3">
      {/* Enter in the box searches as you type already; it must not confirm a dialog. */}
      <div className="flex flex-wrap items-center gap-2" data-no-enter-submit>
        <SearchInput
          value={search.query}
          onChange={search.setQuery}
          placeholder={t("sd.concepts.search")}
          clearLabel={t("sd.common.clear")}
          className="min-w-60 flex-1"
          autoFocus={autoFocus}
        />
        <Select value={search.vocabularyId} onValueChange={search.setVocabularyId}>
          <SelectTrigger className="w-44" aria-label={t("sd.conceptSets.vocabularyId")}><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t("sd.concepts.allVocabularies")}</SelectItem>
            {(vocabularies ?? []).map((v) => <SelectItem key={v.vocabularyId} value={v.vocabularyId}>{v.vocabularyId}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={search.domainId} onValueChange={search.setDomainId}>
          <SelectTrigger className="w-40" aria-label={t("sd.conceptSets.domainId")}><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t("sd.concepts.allDomains")}</SelectItem>
            {search.domains.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={search.standard} onValueChange={search.setStandard}>
          <SelectTrigger className="w-40" aria-label={t("sd.concepts.colStandard")}><SelectValue /></SelectTrigger>
          <SelectContent>
            {STANDARD_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{t(o.label)}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <div className="flex h-4 items-center gap-2 text-xs text-muted-foreground">
        {searching && <><Loader2 size={12} className="animate-spin" />{t("sd.concepts.searching")}</>}
        {!searching && result?.more && t("sd.concepts.more").replace("{count}", String(search.limit))}
      </div>

      {error != null && <p className="text-xs text-destructive">{errorText(t, error)}</p>}

      {result && result.concepts.length === 0 && !searching ? (
        <EmptyState icon={Search} title={t("sd.concepts.none")} variant="filtered" />
      ) : result && (
        <div className={cn("overflow-auto rounded-lg border", resultsClassName)}>
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-muted text-left text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">{t("sd.concepts.colId")}</th>
                <th className="px-3 py-2 font-medium">{t("sd.conceptSets.conceptName")}</th>
                <th className="px-3 py-2 font-medium">{t("sd.conceptSets.conceptCode")}</th>
                <th className="px-3 py-2 font-medium">{t("sd.conceptSets.vocabularyId")}</th>
                <th className="px-3 py-2 font-medium">{t("sd.conceptSets.domainId")}</th>
                <th className="px-3 py-2 font-medium">{t("sd.concepts.colClass")}</th>
                <th className="px-3 py-2 text-center font-medium">{t("sd.concepts.colStandard")}</th>
              </tr>
            </thead>
            <tbody>
              {result.concepts.map((c) => {
                const canPick = pickable(c);
                const picked = pickedId === c.conceptId;
                const unavailable = !!onPick && !canPick;
                return (
                  <tr
                    key={c.conceptId}
                    aria-selected={onPick ? picked : undefined}
                    onClick={canPick ? () => onPick!(c) : undefined}
                    className={cn(
                      "border-t",
                      canPick && "cursor-pointer hover:bg-accent/50",
                      picked && "bg-primary/10 hover:bg-primary/10",
                      unavailable && "text-muted-foreground",
                    )}
                  >
                    <td className="px-3 py-1.5 font-mono tabular-nums">{c.conceptId}</td>
                    <td className="px-3 py-1.5">
                      {canPick ? (
                        // The name is the row's keyboard handle; a click on the row does the same.
                        <button
                          type="button"
                          aria-pressed={picked}
                          onClick={(e) => { e.stopPropagation(); onPick!(c); }}
                          className={cn("text-left hover:underline", c.invalidReason ? "text-muted-foreground line-through" : "text-foreground", picked && "font-medium")}
                        >
                          {c.conceptName}
                        </button>
                      ) : (
                        <span className={c.invalidReason ? "text-muted-foreground line-through" : unavailable ? undefined : "text-foreground"}>{c.conceptName}</span>
                      )}
                      {c.invalidReason && <Badge variant="outline" className="ml-2">{t("sd.concepts.invalid")}</Badge>}
                      {unavailable && unavailableLabel && <Badge variant="secondary" className="ml-2">{unavailableLabel}</Badge>}
                    </td>
                    <td className="px-3 py-1.5 font-mono">{c.conceptCode}</td>
                    <td className="px-3 py-1.5">{c.vocabularyId}</td>
                    <td className="px-3 py-1.5 text-muted-foreground">{c.domainId}</td>
                    <td className="px-3 py-1.5 text-muted-foreground">{c.conceptClassId}</td>
                    <td className="px-3 py-1.5 text-center">
                      {c.standardConcept === "S" && <Badge variant="secondary">{t("sd.concepts.standardS")}</Badge>}
                      {c.standardConcept === "C" && <Badge variant="outline">{t("sd.concepts.standardC")}</Badge>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
