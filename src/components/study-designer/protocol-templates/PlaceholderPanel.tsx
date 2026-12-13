import { useEffect, useMemo, useState } from "react";
import { Check, Copy, CornerDownLeft } from "lucide-react";
import { SearchInput } from "@/components/ui/search-input";
import { cn } from "@/lib/utils";
import { localizedText, templateFields, type ProtocolTemplate } from "@/lib/study-designer/protocol-template";
import { isOwnField } from "@/lib/study-designer/template-fields";
import { TEMPLATE_DELIMITERS, TEMPLATE_PLACEHOLDERS } from "@/lib/study-designer/template-placeholders";

const written = (tag: string) => `${TEMPLATE_DELIMITERS.start}${tag}${TEMPLATE_DELIMITERS.end}`;

/** The loops of the HTML and Markdown exports: the list, and the tags of each item. */
const LOOPS = [
  { tag: "authors_list", items: ["name", "role", "profession", "affiliations", "email", "orcid"], descKey: "sd.ptpl.ph.authorsList" },
  { tag: "references_list", items: ["number", "citation"], descKey: "sd.ptpl.ph.referencesList" },
  { tag: "secondary_objectives_list", items: ["text"], descKey: "sd.ptpl.ph.secondaryList" },
] as const;

interface Entry {
  tag: string;
  /** What goes in the text: the tag, or a whole loop. */
  snippet: string;
  description: string;
}

/**
 * The placeholders an export can use, in one column that scrolls on its own: the protocol's
 * values, the loops (HTML and Markdown), the template's own fields. A click inserts one at the
 * cursor (`onInsert`, in the export editor) or copies it (on the Exports tab, for a Word file).
 */
export default function PlaceholderPanel({ template, t, locale, onInsert, className }: { template: ProtocolTemplate; t: (key: string) => string; locale: string; onInsert?: (snippet: string) => void; className?: string }) {
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  const groups = useMemo(() => {
    const values: Entry[] = TEMPLATE_PLACEHOLDERS.map((p) => ({ tag: p.tag, snippet: written(p.tag), description: t(p.descKey) }));
    const loops: Entry[] = LOOPS.map((l) => ({
      tag: l.tag,
      snippet: `${written(`#${l.tag}`)}\n${l.items.map(written).join(" ")}\n${written(`/${l.tag}`)}`,
      description: `${t(l.descKey)} ${l.items.map(written).join(", ")}`,
    }));
    const fields: Entry[] = templateFields(template)
      .filter(isOwnField)
      .map((f) => ({ tag: `fields.${f.id}`, snippet: written(`fields.${f.id}`), description: localizedText(f.label, locale) || f.id }));
    return [
      { id: "values", title: t("sd.ptpl.ph.values"), entries: values },
      { id: "loops", title: t("sd.ptpl.ph.loops"), entries: loops },
      { id: "fields", title: t("sd.ptpl.ph.fields"), entries: fields },
    ];
  }, [template, t, locale]);

  const q = query.trim().toLowerCase();
  const shown = groups.map((g) => ({ ...g, entries: q ? g.entries.filter((e) => e.tag.toLowerCase().includes(q) || e.description.toLowerCase().includes(q)) : g.entries })).filter((g) => g.entries.length);

  async function use(entry: Entry) {
    if (onInsert) return onInsert(entry.snippet);
    try {
      await navigator.clipboard.writeText(entry.snippet);
      setCopied(entry.tag);
    } catch {
      // No clipboard (an insecure context): the placeholder stays readable to copy by hand.
    }
  }

  return (
    <section aria-label={t("sd.export.templatePlaceholders")} className={cn("flex min-h-0 flex-col", className)} data-testid="placeholder-guide">
      <div className="shrink-0 space-y-2 p-3 pb-2">
        <p className="text-xs text-muted-foreground">{onInsert ? t("sd.ptpl.ph.introInsert") : t("sd.ptpl.ph.introCopy")}</p>
        <SearchInput value={query} onChange={setQuery} placeholder={t("sd.ptpl.ph.search")} clearLabel={t("sd.common.clear")} size="dense" />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {shown.map((g) => (
          <div key={g.id} className="mt-2 first:mt-0">
            <p className="sticky top-0 bg-card py-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{g.title}</p>
            <ul>
              {g.entries.map((e) => (
                <li key={e.tag}>
                  <button
                    type="button"
                    onClick={() => void use(e)}
                    title={onInsert ? t("sd.ptpl.ph.insert") : t("sd.templates.copyPlaceholder").replace("{tag}", written(e.tag))}
                    className="group flex w-full flex-col items-start gap-0.5 rounded-md px-2 py-1.5 text-left hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="flex w-full items-center gap-1 font-mono text-xs text-violet-600 dark:text-violet-400">
                      <span className="min-w-0 truncate">{written(e.tag)}</span>
                      {copied === e.tag ? (
                        <Check size={12} className="shrink-0 text-emerald-600" aria-hidden />
                      ) : onInsert ? (
                        <CornerDownLeft size={12} className="shrink-0 opacity-0 transition-opacity group-hover:opacity-60" aria-hidden />
                      ) : (
                        <Copy size={12} className="shrink-0 opacity-0 transition-opacity group-hover:opacity-60" aria-hidden />
                      )}
                    </span>
                    <span className="text-[11px] leading-4 text-muted-foreground">{e.description}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="sr-only" aria-live="polite">{copied ? t("sd.templates.placeholderCopied").replace("{tag}", written(copied)) : ""}</p>
    </section>
  );
}
