import { AlertTriangle } from "lucide-react";
import { InfoTip } from "../ui/InfoTip";
import { conflictKey, conflictNames, type ArchiveConflict, type ImportChoice } from "@/lib/study-designer/archive-import";
import { cn } from "@/lib/utils";
import { KIND_META } from "./ArchiveSelectionList";

const CHOICES: ImportChoice[] = ["replace", "keep-both", "skip"];
const CHOICE_LABEL: Record<ImportChoice, string> = {
  replace: "sd.versioning.choice.replace",
  "keep-both": "sd.versioning.choice.keepBoth",
  skip: "sd.versioning.choice.skip",
};

interface ImportConflictsPanelProps {
  /** The elements of the selection already in this browser. */
  conflicts: ArchiveConflict[];
  choices: Record<string, ImportChoice>;
  onChoose: (keys: string[], choice: ImportChoice) => void;
  t: (key: string) => string;
}

/**
 * The elements of a file that are already here, listed before the import, each with what
 * to do: replace the local one, keep both, or leave it out. "For all" sets every one.
 */
export default function ImportConflictsPanel({ conflicts, choices, onChoose, t }: ImportConflictsPanelProps) {
  if (conflicts.length === 0) return null;
  const untitled = t("sd.project.untitled");
  const count = t(`sd.versioning.conflictsTitle.${conflicts.length === 1 ? "one" : "other"}`).replace("{n}", String(conflicts.length));

  return (
    <section aria-label={count} data-testid="import-conflicts" className="space-y-2.5 rounded-lg border border-warning/40 bg-warning/5 p-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <div className="flex items-center gap-1.5">
          <AlertTriangle size={14} className="shrink-0 text-warning" />
          <p className="text-sm font-medium text-foreground">{count}</p>
          <InfoTip label={t("sd.versioning.conflictsHelp")}>{t("sd.versioning.conflictsHint")}</InfoTip>
        </div>
        {/* With one element, its own choice says it all. */}
        {conflicts.length > 1 && <div className="ml-auto flex items-center gap-1 text-xs text-muted-foreground">
          <span>{t("sd.versioning.choiceAll")}</span>
          {CHOICES.map((choice) => (
            <button
              key={choice}
              type="button"
              onClick={() => onChoose(conflicts.map(conflictKey), choice)}
              aria-label={`${t("sd.versioning.choiceAll")} ${t(CHOICE_LABEL[choice])}`}
              className="rounded px-1.5 py-0.5 underline-offset-2 hover:bg-accent hover:text-foreground hover:underline"
            >
              {t(CHOICE_LABEL[choice])}
            </button>
          ))}
        </div>}
      </div>

      <ul className="space-y-1.5">
        {conflicts.map((c) => {
          const key = conflictKey(c);
          const names = conflictNames(c, untitled);
          const { icon: Icon, color } = KIND_META[c.kind];
          const chosen = choices[key];
          return (
            <li key={key} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-md bg-background px-2.5 py-1.5">
              <Icon size={14} className={cn("shrink-0", color)} />
              <div className="min-w-0 flex-1 text-xs">
                <span className="font-medium text-foreground">{names.incoming}</span>
                <span className="text-muted-foreground"> · {t(`sd.versioning.kind.${c.kind}`)}</span>
                {names.existing !== names.incoming && (
                  <span className="text-muted-foreground"> · {t("sd.versioning.conflictLocalName").replace("{name}", names.existing)}</span>
                )}
              </div>
              <div role="radiogroup" aria-label={names.incoming} className="inline-flex shrink-0 rounded-md border border-input bg-background p-0.5">
                {CHOICES.map((choice) => (
                  <button
                    key={choice}
                    type="button"
                    role="radio"
                    aria-checked={chosen === choice}
                    onClick={() => onChoose([key], choice)}
                    className={cn(
                      "rounded px-2 py-0.5 text-xs text-muted-foreground hover:text-foreground",
                      chosen === choice && (choice === "skip" ? "bg-muted text-foreground" : "bg-primary text-primary-foreground hover:text-primary-foreground"),
                    )}
                  >
                    {t(CHOICE_LABEL[choice])}
                  </button>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
