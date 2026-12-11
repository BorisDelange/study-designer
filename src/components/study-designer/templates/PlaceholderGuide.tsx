import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { TEMPLATE_DELIMITERS, TEMPLATE_PLACEHOLDERS } from "@/lib/study-designer/template-placeholders";

interface PlaceholderGuideProps {
  t: (key: string) => string;
  className?: string;
}

const written = (tag: string) => `${TEMPLATE_DELIMITERS.start}${tag}${TEMPLATE_DELIMITERS.end}`;

/**
 * The placeholders a Word template can use, on the templates page: where a
 * template is written. A click copies the placeholder, ready to paste in Word.
 */
export default function PlaceholderGuide({ t, className }: PlaceholderGuideProps) {
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy(tag: string) {
    try {
      await navigator.clipboard.writeText(written(tag));
      setCopied(tag);
    } catch {
      // No clipboard (an insecure context): the placeholder stays readable to copy by hand.
    }
  }

  return (
    <section aria-labelledby="sd-placeholders-title" className={className}>
      <h2 id="sd-placeholders-title" className="text-sm font-semibold text-foreground">{t("sd.export.templatePlaceholders")}</h2>
      <p className="mt-1 text-xs text-muted-foreground">{t("sd.templates.placeholdersIntro")}</p>
      <ul className="mt-3 grid grid-cols-1 gap-x-6 rounded-xl border bg-card p-3 shadow-sm lg:grid-cols-2" data-testid="placeholder-guide">
        {TEMPLATE_PLACEHOLDERS.map((p) => (
          <li key={p.tag} className="flex items-baseline gap-3 py-1">
            <button
              type="button"
              onClick={() => void copy(p.tag)}
              aria-label={t("sd.templates.copyPlaceholder").replace("{tag}", written(p.tag))}
              title={t("sd.templates.copyPlaceholder").replace("{tag}", written(p.tag))}
              className="group inline-flex w-56 shrink-0 items-center gap-1 rounded px-1 font-mono text-xs text-violet-600 hover:bg-violet-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-violet-400"
            >
              {written(p.tag)}
              {copied === p.tag ? (
                <Check size={12} className="text-emerald-600" aria-hidden />
              ) : (
                <Copy size={12} className="opacity-0 transition-opacity group-hover:opacity-60 group-focus-visible:opacity-60" aria-hidden />
              )}
            </button>
            <span className="min-w-0 text-xs text-muted-foreground">{t(p.descKey)}</span>
          </li>
        ))}
      </ul>
      <p className="sr-only" aria-live="polite">{copied ? t("sd.templates.placeholderCopied").replace("{tag}", written(copied)) : ""}</p>
    </section>
  );
}
