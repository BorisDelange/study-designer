import { DICTIONARY_SOURCES, type DictionarySource } from "@/lib/study-designer/concept-sets";
import { BookOpen } from "lucide-react";

interface DictionarySelectorProps {
  onSelectDictionary: (source: DictionarySource) => void;
  t: (key: string) => string;
}

export default function DictionarySelector({ onSelectDictionary, t }: DictionarySelectorProps) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t("sd.dictionary.selectDictionary")}</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {DICTIONARY_SOURCES.map((source) => (
          <button
            key={source.id}
            onClick={() => onSelectDictionary(source)}
            className="group flex flex-col items-start gap-3 rounded-lg border-2 border-dashed border-border p-5 text-left transition-colors hover:border-violet-400 hover:bg-violet-50/50 dark:hover:bg-violet-950/30"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-violet-100 text-violet-600 dark:bg-violet-900/50 dark:text-violet-400 group-hover:bg-violet-200 dark:group-hover:bg-violet-900 transition-colors">
              <BookOpen className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-foreground">{t(source.nameKey)}</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">{t(source.descKey)}</p>
            </div>
            <span className="mt-auto inline-flex items-center gap-1 text-xs font-medium text-violet-600 dark:text-violet-400 group-hover:underline">
              {t("sd.dictionary.browse")} →
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
