import type { MouseEvent, ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/**
 * The bottom-of-card meta strip, reduced from Linkr's `CardMetaFooter`
 * (apps/web/src/components/ui/card-meta-footer.tsx): same classes, same order
 * (author · date), same tooltip on the date saying which is which. Linkr's
 * version also resolves users and organizations from its stores and shows a
 * licence chip; Study Designer has neither, so the author is a plain name.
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

interface CardMetaFooterProps {
  author?: string;
  /** Shown under the author's name in its tooltip (institution, role). */
  authorDetail?: string;
  createdAt?: string;
  updatedAt?: string;
  locale: string;
  labels: { created: string; modified: string };
  trailing?: ReactNode;
  className?: string;
}

export function CardMetaFooter({ author, authorDetail, createdAt, updatedAt, locale, labels, trailing, className }: CardMetaFooterProps) {
  const created = formatCardDate(createdAt, locale);
  const updated = formatCardDate(updatedAt, locale);
  const shown = updated || created;
  if (!author && !shown && !trailing) return null;

  return (
    <div className={cn("pt-3 pb-2", className)}>
      <TooltipProvider delayDuration={200} skipDelayDuration={500}>
        <div className="flex min-w-0 items-center gap-2 border-t pt-2 text-xs text-muted-foreground">
          {author && (
            <Tooltip>
              <TooltipTrigger asChild>
                <span tabIndex={0} onClick={stopChipClick} className="min-w-0 truncate cursor-default rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  {author}
                </span>
              </TooltipTrigger>
              <TooltipContent side="top">
                <p className="font-medium">{author}</p>
                {authorDetail && <p className="opacity-80">{authorDetail}</p>}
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
                </div>
              </TooltipContent>
            </Tooltip>
          )}
          {trailing && <span onClick={stopChipClick} className="ml-auto shrink-0">{trailing}</span>}
        </div>
      </TooltipProvider>
    </div>
  );
}
