import type { ConceptSet } from "@/lib/study-designer/types";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { getConceptSetName } from "@/lib/study-designer/concept-sets";
import { cn } from "@/lib/utils";
import { X, Eye, EyeOff } from "lucide-react";

interface ConceptSetDetailProps {
  conceptSet: ConceptSet;
  excludedIds: string[];
  onToggleConcept: (conceptId: string) => void;
  onClose: () => void;
  locale: string;
}

export default function ConceptSetDetail({
  conceptSet,
  excludedIds,
  onToggleConcept,
  onClose,
  locale,
}: ConceptSetDetailProps) {
  const { t } = useStudyDesigner();
  const excludedSet = new Set(excludedIds);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative w-full max-w-lg mx-4 max-h-[80vh] flex flex-col rounded-lg border border-border bg-card shadow-xl">
        <div className="flex items-center justify-between px-4 py-3 border-b border-border shrink-0">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              {t("sd.variables.conceptDetail")}
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              {getConceptSetName(conceptSet, locale)} ({conceptSet.expression.items.length} concepts)
            </p>
          </div>
          <button onClick={onClose} className="rounded p-1 text-muted-foreground hover:text-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-4 py-2 border-b border-border text-xs text-muted-foreground shrink-0">
          {excludedSet.size > 0 && (
            <span className="text-red-600 dark:text-red-400">
              {excludedSet.size} excluded
            </span>
          )}
          {excludedSet.size > 0 && " · "}
          {conceptSet.expression.items.length - excludedSet.size} included
        </div>

        <div className="flex-1 overflow-y-auto">
          {conceptSet.expression.items.map((item) => {
            const id = item.concept.conceptId;
            const isExcluded = excludedSet.has(id);

            return (
              <button
                key={id}
                onClick={() => onToggleConcept(id)}
                className={cn(
                  "flex w-full items-center gap-3 px-4 py-2 text-left border-b border-border last:border-b-0 transition-colors",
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
                      isExcluded
                        ? "text-red-600/70 dark:text-red-400/70 line-through"
                        : "text-foreground",
                    )}
                  >
                    {item.concept.conceptName}
                  </span>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-[10px] text-muted-foreground">
                      {item.concept.vocabularyId}
                    </span>
                    <span className="text-[10px] text-muted-foreground">
                      ID: {id}
                    </span>
                    {item.concept.domainId && (
                      <span className="text-[10px] text-muted-foreground">
                        {item.concept.domainId}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
