import { Fragment, type MouseEvent, type ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Scale } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The bottom-of-card meta strip, reduced from Linkr's `CardMetaFooter`
 * (apps/web/src/components/ui/card-meta-footer.tsx): same classes, same order
 * (author · date), same tooltip on the date saying which is which. Linkr's
 * version also resolves users and organizations from its stores and shows a
 * licence chip; Study Designer has neither. The author is Linkr's `AuthorChip`: initials in a
 * small avatar, then the name; its tooltip lists what the caller passes in `authorRows`
 * (affiliation, profession, email, ORCID).
 */

const Sep = () => <span aria-hidden className="text-muted-foreground/50">·</span>;

/** A chip's own click (opening its tooltip by keyboard or touch) must not open the card. */
const stopChipClick = (e: MouseEvent) => e.stopPropagation();

export function formatCardDate(iso: string | undefined, locale: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  if (locale === "fr") return d.toLocaleDateString("fr-FR", { year: "numeric", month: "2-digit", day: "2-digit" });
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return (parts[0] ?? "").slice(0, 2).toUpperCase();
}

/** A row of the author's tooltip: a label, its value, and a link when it has one (email, ORCID, website). */
export type AuthorRow = [string, string | undefined, string?];

interface CardMetaFooterProps {
  author?: string;
  /** Label / value rows under the author's name in its tooltip; empty values are skipped. */
  authorRows?: AuthorRow[];
  /** Further groups of rows, each under a rule, as Linkr's: the organization, then the dates. */
  authorGroups?: AuthorRow[][];
  createdAt?: string;
  updatedAt?: string;
  locale: string;
  labels: { created: string; modified: string; modifiedBy?: string };
  /** Who changed it last (server mode), named in the dates' tooltip. */
  updatedBy?: string;
  /** The licence chip, as Linkr's: its name, or `noLicense` in italics. Omitted, no chip. */
  license?: { name?: string; noLicense: string };
  trailing?: ReactNode;
  className?: string;
}

export function CardMetaFooter({ author, authorRows = [], authorGroups = [], createdAt, updatedAt, updatedBy, locale, labels, license, trailing, className }: CardMetaFooterProps) {
  const created = formatCardDate(createdAt, locale);
  const updated = formatCardDate(updatedAt, locale);
  const shown = updated || created;
  if (!author && !shown && !license && !trailing) return null;

  return (
    <div className={cn("pt-3 pb-2", className)}>
      <TooltipProvider delayDuration={200} skipDelayDuration={500}>
        <div className="flex min-w-0 items-center gap-2 border-t pt-2 text-xs text-muted-foreground">
          {author && (
            <Tooltip>
              <TooltipTrigger asChild>
                <span tabIndex={0} onClick={stopChipClick} className="flex min-w-0 cursor-default items-center gap-1.5 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <span aria-hidden className="flex size-4 shrink-0 items-center justify-center rounded-full bg-primary text-[8px] font-medium text-primary-foreground">
                    {initials(author)}
                  </span>
                  <span className="truncate">{author}</span>
                </span>
              </TooltipTrigger>
              <TooltipContent side="top" className="max-w-xs text-xs">
                <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                  <div className="col-span-2 font-semibold">{author}</div>
                  {[authorRows, ...authorGroups].map((rows, g) => {
                    const shownRows = rows.filter(([, v]) => v);
                    if (!shownRows.length) return null;
                    return (
                      <Fragment key={g}>
                        {g > 0 && <div className="col-span-2 mt-1 border-t border-border/50 pt-1.5" />}
                        {shownRows.map(([k, v, href]) => (
                          <Fragment key={k}>
                            <span className="opacity-70">{k}</span>
                            {href ? (
                              <a href={href} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                                {v}
                              </a>
                            ) : (
                              <span>{v}</span>
                            )}
                          </Fragment>
                        ))}
                      </Fragment>
                    );
                  })}
                </div>
              </TooltipContent>
            </Tooltip>
          )}
          {author && shown && <Sep />}
          {shown && (
            <Tooltip>
              <TooltipTrigger asChild>
                <span tabIndex={0} onClick={stopChipClick} className="shrink-0 cursor-default rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  {shown}
                </span>
              </TooltipTrigger>
              <TooltipContent side="top">
                <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                  {created && (<><span className="opacity-70">{labels.created}</span><span>{created}</span></>)}
                  {updated && (<><span className="opacity-70">{labels.modified}</span><span>{updated}</span></>)}
                  {updatedBy && labels.modifiedBy && (<><span className="opacity-70">{labels.modifiedBy}</span><span>{updatedBy}</span></>)}
                </div>
              </TooltipContent>
            </Tooltip>
          )}
          {(author || shown) && license && <Sep />}
          {license && (
            <span className={cn("flex max-w-32 shrink-0 items-center gap-1", !license.name && "italic")}>
              <Scale aria-hidden size={11} className="shrink-0" />
              <span className="truncate">{license.name || license.noLicense}</span>
            </span>
          )}
          {trailing && <span onClick={stopChipClick} className="ml-auto shrink-0">{trailing}</span>}
        </div>
      </TooltipProvider>
    </div>
  );
}
