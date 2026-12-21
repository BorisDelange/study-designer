import { useEffect, useMemo, useState } from "react";
import { Check, Copy, CornerDownLeft } from "lucide-react";
import { SearchInput } from "@/components/ui/search-input";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { localizedText, pageFields, type ProtocolTemplate } from "@/lib/study-designer/protocol-template";
import { itemTags, LOOP_TAGS, type LoopTag } from "@/lib/study-designer/export-tags";
import { TEMPLATE_DELIMITERS, TEMPLATE_PLACEHOLDERS } from "@/lib/study-designer/template-placeholders";
import { EXPORT_LABEL_TAGS, reportSlots } from "@/lib/study-designer/report/render-html";
import { wordSlots } from "@/lib/study-designer/export-word";

const written = (tag: string) => `${TEMPLATE_DELIMITERS.start}${tag}${TEMPLATE_DELIMITERS.end}`;

const LOOP_DESC: Record<LoopTag, string> = {
  authors_list: "sd.ptpl.ph.authorsList",
  references_list: "sd.ptpl.ph.referencesList",
  secondary_objectives_list: "sd.ptpl.ph.secondaryList",
};

interface Entry {
  tag: string;
  /** What goes in the text: the tag, or a whole loop. */
  snippet: string;
  description: string;
}

/**
 * The tags an export can use, in one column that scrolls on its own: page after page, those of
 * what the page holds (an app item's, named once and for all; a field's own, chosen in its
 * settings), then the app's that no page holds, then the sections the app lays out itself: the
 * report's for an HTML or Markdown export (`[[report.<id>]]`), the Word document's for a Word one
 * (`[[@report.<key>]]`, alone in its paragraph). A click inserts one at the cursor (`onInsert`, in
 * the export editor) or copies it (on the Exports tab, for a Word file).
 */
export default function PlaceholderPanel({ template, t, locale, onInsert, format, className }: { template: ProtocolTemplate; t: (key: string) => string; locale: string; onInsert?: (snippet: string) => void; format?: "html" | "md"; className?: string }) {
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  // Page after page, the tags of what it holds (an app item's, a field's chosen one); then the
  // app's tags no page holds, still written.
  const { groups, untagged } = useMemo(() => {
    const entry = (tag: string, label?: string): Entry => {
      if (tag in LOOP_TAGS) {
        const items = LOOP_TAGS[tag as LoopTag];
        return { tag, snippet: `${written(`#${tag}`)}\n${items.map(written).join(" ")}\n${written(`/${tag}`)}`, description: `${t(LOOP_DESC[tag as LoopTag])} ${items.map(written).join(", ")}` };
      }
      const known = TEMPLATE_PLACEHOLDERS.find((p) => p.tag === tag);
      return { tag, snippet: written(tag), description: label || (known ? t(known.descKey) : tag) };
    };
    const used = new Set<string>();
    let untagged = 0;
    const pages = template.sections.flatMap((page) => {
      const entries: Entry[] = [];
      for (const f of pageFields(page)) {
        const tags = itemTags(f);
        if (!f.block && !f.target && !tags.length) untagged++;
        for (const tag of tags) {
          used.add(tag);
          // One tag: the item's own name; several (a block's): each tag's.
          entries.push(entry(tag, tags.length === 1 ? localizedText(f.label, locale) || (f.block ? t(`sd.block.${f.block}`) : "") : undefined));
        }
      }
      return entries.length ? [{ id: page.id, title: localizedText(page.label, locale) || page.id, entries }] : [];
    });
    const others = TEMPLATE_PLACEHOLDERS.filter((p) => !used.has(p.tag)).map((p) => entry(p.tag));
    // The sections the app writes laid out: the report's (HTML), the Word document's (Word).
    const report: Entry[] = [
      { tag: "report.toc", snippet: written("report.toc"), description: t("sd.ptpl.ph.reportToc") },
      ...(format === "md" ? [] : [{ tag: "report.identity", snippet: written("report.identity"), description: t("sd.ptpl.ph.reportIdentity") }]),
      { tag: "report.other_pages", snippet: written("report.other_pages"), description: t("sd.ptpl.ph.otherPages") },
      ...reportSlots(template, t, locale).filter((s) => format !== "md" || !s.annex).map((s) => ({ tag: s.tag, snippet: written(`#${s.tag}`) + `\n${written(s.tag)}\n` + written(`/${s.tag}`), description: s.title })),
    ];
    const word: Entry[] = [
      ...wordSlots(template, t, locale).map((s) => ({ tag: `@${s.tag}`, snippet: written(`@${s.tag}`), description: s.title })),
      { tag: "@report.other_pages", snippet: written("@report.other_pages"), description: t("sd.ptpl.ph.otherPages") },
    ];
    // The sections' titles and the report's words, written in the page's language.
    const slots = [...reportSlots(template, t, locale), ...(!format ? wordSlots(template, t, locale) : [])];
    const titles: Entry[] = [
      ...[...new Map(slots.map((s) => [`${s.tag}.title`, s.title])).entries()].map(([tag, title]) => ({ tag, snippet: written(tag), description: t("sd.ptpl.ph.sectionTitle").replace("{title}", title) })),
      ...EXPORT_LABEL_TAGS.map((l) => ({ tag: l.tag, snippet: written(l.tag), description: t(l.label) })),
    ];
    const laidOut = [
      { id: "report", title: t("sd.ptpl.ph.reportSections"), entries: report },
      ...(!format ? [{ id: "word", title: t("sd.ptpl.ph.wordSections"), entries: word }] : []),
      { id: "titles", title: t("sd.ptpl.ph.titles"), entries: titles },
    ];
    return { groups: [...pages, ...(others.length ? [{ id: "app", title: t("sd.ptpl.ph.otherApp"), entries: others }] : []), ...laidOut], untagged };
  }, [template, t, locale, format]);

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
    <TooltipProvider delayDuration={300}>
      <section aria-label={t("sd.export.templatePlaceholders")} className={cn("flex min-h-0 flex-col", className)} data-testid="placeholder-guide">
        <div className="shrink-0 space-y-2 p-3 pb-2">
          <p className="text-xs text-muted-foreground">{onInsert ? t("sd.ptpl.ph.introInsert") : t("sd.ptpl.ph.introCopy")}</p>
          <SearchInput value={query} onChange={setQuery} placeholder={t("sd.ptpl.ph.search")} clearLabel={t("sd.common.clear")} size="dense" />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
          {untagged > 0 && <p className="mb-2 rounded-md bg-amber-500/10 px-2 py-1.5 text-[11px] text-amber-800 dark:text-amber-300">{t(untagged === 1 ? "sd.ptpl.ph.untaggedOne" : "sd.ptpl.ph.untagged").replace("{n}", String(untagged))}</p>}
          {shown.map((g) => (
            <div key={g.id} className="mt-2 first:mt-0">
              <p className="sticky top-0 bg-card py-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{g.title}</p>
              <ul>
                {g.entries.map((e) => (
                  <li key={e.tag}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          onClick={() => void use(e)}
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
                      </TooltipTrigger>
                      <TooltipContent side="left">{onInsert ? t("sd.ptpl.ph.insert") : t("sd.templates.copyPlaceholder").replace("{tag}", written(e.tag))}</TooltipContent>
                    </Tooltip>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="sr-only" aria-live="polite">{copied ? t("sd.templates.placeholderCopied").replace("{tag}", written(copied)) : ""}</p>
      </section>
    </TooltipProvider>
  );
}
