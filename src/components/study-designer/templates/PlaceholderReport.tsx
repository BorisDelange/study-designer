import { useState } from "react";
import { AlertTriangle, Braces, CircleX } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DialogShell } from "@/components/ui/dialog-shell";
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
  return t(inspection.reason === "bad-placeholders" ? "sd.templates.invalid.badPlaceholders" : "sd.templates.invalid.unreadable");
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

/**
 * A Word export's placeholders, on its card: a button with how many it uses (and, in orange, how
 * many the app does not know), opening the whole report in a dialog. A file that cannot be used
 * says why in place.
 */
export function PlaceholdersUsedButton({ inspection, t, title }: { inspection: DocxInspection; t: (key: string) => string; title: string }) {
  const [open, setOpen] = useState(false);
  if (!inspection.ok || invalidTemplateMessage(inspection, t)) return <PlaceholderReport inspection={inspection} t={t} />;
  const known = inspection.placeholders.filter((p) => !inspection.unknown.includes(p)).length;
  return (
    <>
      <div className="flex flex-wrap gap-1.5">
        <Button variant="outline" size="xs" className="gap-1" onClick={(e) => { e.stopPropagation(); setOpen(true); }}>
          <Braces size={12} />
          {t("sd.templates.placeholdersUsed")} ({known})
        </Button>
        {inspection.unknown.length > 0 && (
          <Button variant="outline" size="xs" className="gap-1 border-warning/40 text-warning-foreground" onClick={(e) => { e.stopPropagation(); setOpen(true); }}>
            <AlertTriangle size={12} className="text-warning" />
            {t("sd.templates.unknownPlaceholders")} ({inspection.unknown.length})
          </Button>
        )}
      </div>
      <DialogShell open={open} onOpenChange={setOpen} kind="settings" title={`${t("sd.templates.placeholdersUsed")} · ${title}`}>
        <PlaceholderReport inspection={inspection} t={t} />
      </DialogShell>
    </>
  );
}
