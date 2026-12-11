import { LABEL_LANGUAGES, type LabelLanguage } from "@/lib/study-designer/localized-labels";
import { cn } from "@/lib/utils";

interface LanguageSwitchProps {
  value: LabelLanguage;
  onChange: (lang: LabelLanguage) => void;
  /** Whether a language still lacks what it must have (a name): an orange dot on it. */
  missing?: (lang: LabelLanguage) => boolean;
  t: (key: string) => string;
  className?: string;
}

/**
 * FR / EN, for the labels written in each language (a concept set's, a variable's): the
 * fields beside it show the language picked. A dot marks a language not written yet.
 */
export function LanguageSwitch({ value, onChange, missing, t, className }: LanguageSwitchProps) {
  return (
    <div role="group" aria-label={t("sd.labels.language")} className={cn("inline-flex rounded-md border border-input p-0.5", className)}>
      {LABEL_LANGUAGES.map((l) => {
        const isMissing = missing?.(l) ?? false;
        return (
          <button
            key={l}
            type="button"
            aria-pressed={value === l}
            aria-label={t(`sd.labels.language.${l}`)}
            title={isMissing ? t("sd.labels.missing") : t(`sd.labels.language.${l}`)}
            onClick={() => onChange(l)}
            className={cn(
              "relative rounded px-2.5 py-0.5 text-xs font-medium text-muted-foreground hover:text-foreground",
              value === l && "bg-accent text-foreground",
            )}
          >
            {l.toUpperCase()}
            {isMissing && <span aria-hidden className="absolute top-0.5 right-0.5 size-1.5 rounded-full bg-amber-500" />}
          </button>
        );
      })}
    </div>
  );
}
