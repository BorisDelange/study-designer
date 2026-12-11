import { ExternalLink, Info } from "lucide-react";
import { linkrDataModelDocsUrl } from "@/lib/study-designer/data-model-view";
import { cn } from "@/lib/utils";

interface LinkrEditingNoteProps {
  t: (key: string) => string;
  locale: string;
  className?: string;
}

/**
 * Where a data model is made and changed: in Linkr, not here. A quiet band (nothing
 * is wrong), with Linkr's documentation in a new tab.
 */
export default function LinkrEditingNote({ t, locale, className }: LinkrEditingNoteProps) {
  return (
    <div role="note" className={cn("flex items-start gap-2 rounded-md border bg-muted/40 px-3 py-2 text-sm text-muted-foreground", className)}>
      <Info size={16} className="mt-0.5 shrink-0" />
      <p className="min-w-0">
        {t("sd.dataModels.editInLinkr")}{" "}
        <a
          href={linkrDataModelDocsUrl(locale)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 whitespace-nowrap text-foreground underline underline-offset-2 hover:text-foreground/80"
        >
          {t("sd.dataModels.linkrDocs")}
          <ExternalLink size={12} />
        </a>
      </p>
    </div>
  );
}
