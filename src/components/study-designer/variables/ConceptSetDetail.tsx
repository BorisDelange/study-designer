import type { ConceptSet } from "@/lib/study-designer/types";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { getConceptSetName } from "@/lib/study-designer/concept-sets";
import { DialogShell } from "@/components/ui/dialog-shell";
import { cn } from "@/lib/utils";
import { Eye, EyeOff } from "lucide-react";

interface ConceptSetDetailProps {
  conceptSet: ConceptSet;
  excludedIds: string[];
  onToggleConcept: (conceptId: string) => void;
  onClose: () => void;
  locale: string;
}

/** A variable's concept set, each concept included or excluded from the variable by a click. */
export default function ConceptSetDetail({
  conceptSet,
  excludedIds,
  onToggleConcept,
  onClose,
  locale,
}: ConceptSetDetailProps) {
  const { t } = useStudyDesigner();
  const excludedSet = new Set(excludedIds);
  const items = conceptSet.expression.items;
  const count = (key: string, n: number) => t(key).replace("{count}", String(n));

  return (
    <DialogShell
      open
      onOpenChange={(open) => { if (!open) onClose(); }}
      kind="form"
      className="sm:max-w-lg"
      contentClassName="flex max-h-[60vh] flex-col"
      title={t("sd.variables.conceptDetail")}
      description={t("sd.variables.conceptDetailSummary")
        .replace("{name}", getConceptSetName(conceptSet, locale))
        .replace("{count}", String(items.length))}
    >
      <div className="shrink-0 border-b border-border pb-2 text-xs text-muted-foreground">
        {excludedSet.size > 0 && (
          <span className="text-red-600 dark:text-red-400">{count("sd.variables.conceptDetailExcluded", excludedSet.size)}</span>
        )}
        {excludedSet.size > 0 && " · "}
        {count("sd.variables.conceptDetailIncluded", items.length - excludedSet.size)}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {items.map((item) => {
          const id = item.concept.conceptId;
          const isExcluded = excludedSet.has(id);

          return (
            <button
              key={id}
              type="button"
              aria-pressed={!isExcluded}
              onClick={() => onToggleConcept(id)}
              className={cn(
                "flex w-full items-center gap-3 px-2 py-2 text-left border-b border-border last:border-b-0 transition-colors",
                isExcluded
                  ? "bg-red-50/50 dark:bg-red-950/10 hover:bg-red-100/50 dark:hover:bg-red-950/20"
                  : "hover:bg-accent",
              )}
            >
              <div className="shrink-0">
                {isExcluded ? (
                  <EyeOff className="h-3.5 w-3.5 text-red-500" />
                ) : (
                  <Eye className="h-3.5 w-3.5 text-green-600 dark:text-green-400" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <span
                  className={cn(
                    "text-sm",
                    isExcluded ? "text-red-600/70 dark:text-red-400/70 line-through" : "text-foreground",
                  )}
                >
                  {item.concept.conceptName}
                </span>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-[10px] text-muted-foreground">{item.concept.vocabularyId}</span>
                  <span className="text-[10px] text-muted-foreground font-mono">
                    {t("sd.conceptSets.conceptId")} {id}
                  </span>
                  {item.concept.domainId && (
                    <span className="text-[10px] text-muted-foreground">{item.concept.domainId}</span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </DialogShell>
  );
}
