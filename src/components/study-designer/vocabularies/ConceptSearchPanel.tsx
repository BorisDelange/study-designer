import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { FILTER_INPUT_CLASS } from "@/components/ui/data-table";
import { MultiSelectFilter } from "@/components/ui/multi-select-filter";
import { TooltipProvider } from "@/components/ui/tooltip";
import { TruncatedText } from "@/components/ui/truncated-text";
import type { ConceptSearch, ConceptSearchField } from "@/hooks/use-concept-search";
import type { AthenaConcept, StandardFilter } from "@/lib/study-designer/vocabularies/athena";
import { cn } from "@/lib/utils";
import { tableLabels } from "../ui/table-labels";
import { errorText } from "./labels";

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
 * A column's search field, run on Enter (Escape puts back what runs), as Linkr's concept tables:
 * a search reads the browser's store, so it waits to be asked. The ↵ mark says so.
 */
function EnterFilter({ value, onCommit, label, hint, mono, autoFocus }: { value: string; onCommit: (v: string) => void; label: string; hint: string; mono?: boolean; autoFocus?: boolean }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <div className="relative">
      <input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing) {
            e.preventDefault();
            e.stopPropagation();
            onCommit(draft);
          }
          if (e.key === "Escape" && draft !== value) {
            e.stopPropagation();
            setDraft(value);
          }
        }}
        placeholder="…"
        aria-label={label}
        title={hint}
        autoFocus={autoFocus}
        className={cn(FILTER_INPUT_CLASS, "pr-6", mono && "font-mono")}
      />
      <kbd aria-hidden className="pointer-events-none absolute top-1/2 right-1 -translate-y-1/2 rounded border bg-muted px-1 font-sans text-[10px] leading-tight text-muted-foreground">
        ↵
      </kbd>
    </div>
  );
}

const STANDARD_VALUES: StandardFilter[] = ["S", "C", "N"];

/**
 * The imported OHDSI concepts, as Linkr's concept tables: the searches and filters are the
 * columns' (the id, the name and the code run on Enter; the vocabulary, the domain and the
 * standard status picked from a dropdown), nothing outside the table. Used by the Vocabularies
 * page's Concepts tab and by the dialog that adds a concept to a protocol's set. The caller
 * handles the case where no vocabulary is imported.
 */
export default function ConceptSearchPanel({ search, t, onPick, pickedId, unavailableIds, unavailableLabel, resultsClassName, autoFocus }: ConceptSearchPanelProps) {
  const { vocabularies, result, searching, error } = search;
  const labels = tableLabels(t);
  const pickable = (c: AthenaConcept) => !!onPick && !unavailableIds?.has(c.conceptId);
  const hint = t("sd.concepts.enterHint");
  const field = (f: ConceptSearchField, header: string, mono?: boolean, focus?: boolean) => (
    <EnterFilter value={search.terms[f]} onCommit={(v) => search.setTerm(f, v)} label={`${labels.filterPlaceholder} ${header}`} hint={hint} mono={mono} autoFocus={focus} />
  );
  const select = (header: string, value: string[], options: { value: string; label: string }[], onChange: (v: string[]) => void) => (
    <MultiSelectFilter value={value} options={options} placeholder={`${labels.filterPlaceholder} ${header}`} onChange={onChange} labels={labels.select!} triggerClass={FILTER_INPUT_CLASS} />
  );
  const concepts = result?.concepts ?? [];

  const H = {
    id: t("sd.concepts.colId"),
    name: t("sd.conceptSets.conceptName"),
    code: t("sd.conceptSets.conceptCode"),
    vocabulary: t("sd.conceptSets.vocabularyId"),
    domain: t("sd.conceptSets.domainId"),
    cls: t("sd.concepts.colClass"),
    standard: t("sd.concepts.colStandard"),
  };

  return (
    <TooltipProvider delayDuration={300}>
      {/* Enter in a field searches; it must not confirm a dialog. */}
      <div className="overflow-hidden rounded-lg border border-border bg-card" data-slot="data-table" data-no-enter-submit>
        <div className={cn("overflow-auto", resultsClassName)}>
          <table className="w-full min-w-[760px] table-fixed text-xs">
            {/* Linkr's order (ConceptSearchTable): the vocabulary first, then the concept. */}
            <colgroup>
              <col style={{ width: 120 }} />
              <col style={{ width: 110 }} />
              <col />
              <col style={{ width: 120 }} />
              <col style={{ width: 120 }} />
              <col style={{ width: 120 }} />
              <col style={{ width: 96 }} />
            </colgroup>
            <thead className="sticky top-0 z-10 bg-muted">
              <tr className="border-b border-border">
                {[H.vocabulary, H.id, H.name, H.code, H.domain, H.cls, H.standard].map((h, i) => (
                  <th key={h} scope="col" className={cn("h-9 overflow-hidden px-2 text-left align-middle font-medium whitespace-nowrap text-foreground", i === 6 && "text-center")}>
                    <span className="block truncate">{h}</span>
                  </th>
                ))}
              </tr>
              <tr className="border-b border-border">
                <th className="px-1 py-1 font-normal">
                  {select(H.vocabulary, search.vocabularyIds, (vocabularies ?? []).map((v) => ({ value: v.vocabularyId, label: v.vocabularyId })), search.setVocabularyIds)}
                </th>
                <th className="px-1 py-1 font-normal">{field("id", H.id, true)}</th>
                <th className="px-1 py-1 font-normal">{field("name", H.name, false, autoFocus)}</th>
                <th className="px-1 py-1 font-normal">{field("code", H.code, true)}</th>
                <th className="px-1 py-1 font-normal">{select(H.domain, search.domainIds, search.domains.map((d) => ({ value: d, label: d })), search.setDomainIds)}</th>
                <th />
                <th className="px-1 py-1 font-normal">
                  {select(H.standard, search.standards, STANDARD_VALUES.map((v) => ({ value: v, label: t(`sd.concepts.standard${v}`) })), (v) => search.setStandards(v as StandardFilter[]))}
                </th>
              </tr>
            </thead>
            <tbody>
              {result && concepts.length === 0 && !searching && (
                <tr>
                  <td colSpan={7} className="h-16 px-2 text-center text-xs text-muted-foreground">
                    {t("sd.concepts.none")}
                  </td>
                </tr>
              )}
              {concepts.map((c) => {
                const canPick = pickable(c);
                const picked = pickedId === c.conceptId;
                const unavailable = !!onPick && !canPick;
                return (
                  <tr
                    key={c.conceptId}
                    data-testid="concept-row"
                    aria-selected={onPick ? picked : undefined}
                    onClick={canPick ? () => onPick!(c) : undefined}
                    className={cn(
                      "border-b border-border transition-colors last:border-b-0 hover:bg-muted/50",
                      canPick && "cursor-pointer",
                      picked && "bg-primary/10 hover:bg-primary/10",
                      unavailable && "text-muted-foreground",
                    )}
                  >
                    <td className="overflow-hidden px-2 py-1 whitespace-nowrap">{c.vocabularyId}</td>
                    <td className="overflow-hidden px-2 py-1 font-mono whitespace-nowrap tabular-nums">{c.conceptId}</td>
                    <td className="overflow-hidden px-2 py-1 whitespace-nowrap">
                      <span className="flex min-w-0 items-center gap-1.5">
                        {canPick ? (
                          // The name is the row's keyboard handle; a click on the row does the same.
                          <button
                            type="button"
                            aria-pressed={picked}
                            onClick={(e) => {
                              e.stopPropagation();
                              onPick!(c);
                            }}
                            className={cn("min-w-0 truncate text-left", c.invalidReason ? "text-muted-foreground line-through" : "text-foreground", picked && "font-medium")}
                          >
                            {c.conceptName}
                          </button>
                        ) : (
                          <span className={cn("min-w-0", c.invalidReason && "text-muted-foreground line-through")}>
                            <TruncatedText text={c.conceptName} className="text-xs" />
                          </span>
                        )}
                        {c.invalidReason && <Badge variant="outline" className="shrink-0">{t("sd.concepts.invalid")}</Badge>}
                        {unavailable && unavailableLabel && <Badge variant="secondary" className="shrink-0">{unavailableLabel}</Badge>}
                      </span>
                    </td>
                    <td className="overflow-hidden px-2 py-1 font-mono whitespace-nowrap">
                      <TruncatedText text={c.conceptCode} className="font-mono text-xs" />
                    </td>
                    <td className="overflow-hidden px-2 py-1 whitespace-nowrap text-muted-foreground">{c.domainId}</td>
                    <td className="overflow-hidden px-2 py-1 whitespace-nowrap text-muted-foreground">
                      <TruncatedText text={c.conceptClassId} className="text-xs" />
                    </td>
                    <td className="px-2 py-1 text-center">
                      {c.standardConcept === "S" && <Badge variant="secondary">{t("sd.concepts.standardS")}</Badge>}
                      {c.standardConcept === "C" && <Badge variant="outline">{t("sd.concepts.standardC")}</Badge>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="flex items-center gap-2 border-t border-border px-3 py-1 text-[10px] text-muted-foreground" data-testid="data-table-count">
          {searching ? (
            <>
              <Loader2 size={11} className="animate-spin" />
              {t("sd.concepts.searching")}
            </>
          ) : (
            <>
              {concepts.length} {labels.results}
              {result?.more && <span>· {t("sd.concepts.more").replace("{count}", String(search.limit))}</span>}
            </>
          )}
          {error != null && <span className="text-destructive">{errorText(t, error)}</span>}
        </div>
      </div>
    </TooltipProvider>
  );
}
