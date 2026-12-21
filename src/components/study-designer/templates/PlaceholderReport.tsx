import { AlertTriangle, CircleX } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { DocxInspection } from "@/lib/study-designer/template-inspect";

interface PlaceholderReportProps {
  inspection: DocxInspection;
  t: (key: string) => string;
  className?: string;
}

/** The message for a document that cannot be used as a template, or null when it can. */
export function invalidTemplateMessage(inspection: DocxInspection, t: (key: string) => string): string | null {
  if (inspection.ok) return null;
  if (inspection.reason === "bad-placeholders") return t("sd.templates.invalid.badPlaceholders");
  return t(inspection.reason === "too-large" ? "sd.templates.invalid.tooLarge" : "sd.templates.invalid.unreadable");
}

/**
 * What a template document holds: the placeholders it uses, the unknown ones as a
 * warning (they come out empty), or why it cannot be used.
 */
export default function PlaceholderReport({ inspection, t, className }: PlaceholderReportProps) {
  const invalid = invalidTemplateMessage(inspection, t);
  if (invalid || !inspection.ok) {
    return (
      <div role="alert" className={cn("flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive", className)}>
        <CircleX size={14} className="mt-0.5 shrink-0" />
        <div className="min-w-0">
          <p>{invalid}</p>
          {!inspection.ok && inspection.details?.map((d) => <p key={d} className="mt-1 font-mono break-words opacity-80">{d}</p>)}
        </div>
      </div>
    );
  }

  const known = inspection.placeholders.filter((p) => !inspection.unknown.includes(p));
  return (
    <div className={cn("space-y-3", className)}>
      {inspection.placeholders.length === 0 ? (
        <p className="text-xs text-muted-foreground">{t("sd.templates.noPlaceholders")}</p>
      ) : (
        known.length > 0 && (
          <div>
            <p className="mb-1.5 text-xs text-muted-foreground">{t("sd.templates.placeholdersUsed")} ({known.length})</p>
            <div className="flex flex-wrap gap-1">
              {known.map((p) => (
                <Badge key={p} variant="outline" className="font-mono">[[{p}]]</Badge>
              ))}
            </div>
          </div>
        )
      )}
      {inspection.unknown.length > 0 && (
        <div role="status" className="rounded-md border border-warning/40 bg-warning/10 p-3">
          <p className="flex items-center gap-1.5 text-xs font-medium text-warning-foreground">
            <AlertTriangle size={14} className="shrink-0 text-warning" />
            {t("sd.templates.unknownPlaceholders")} ({inspection.unknown.length})
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{t("sd.templates.unknownDesc")}</p>
          <div className="mt-2 flex flex-wrap gap-1">
            {inspection.unknown.map((p) => (
              <Badge key={p} variant="outline" className="border-warning/40 font-mono text-warning-foreground">[[{p}]]</Badge>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

