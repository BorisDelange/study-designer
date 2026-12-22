import type { ReactNode } from "react";
import { Check, LayoutTemplate, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { CardMetaFooter } from "@/components/ui/card-meta-footer";
import { TruncatedText } from "@/components/ui/truncated-text";
import { localizedText, type ProtocolTemplate } from "@/lib/study-designer/protocol-template";
import { documentKinds } from "@/lib/study-designer/template-picking";
import { cn } from "@/lib/utils";

type T = (key: string) => string;

/**
 * A protocol template as a card, the Templates page's and the new protocol's picker's: its
 * icon and name (with the "…" menu the page gives it), its description, its version, the
 * documents it gives, how many protocols follow it, and who made it when. `preferred` marks
 * the template new protocols start with; `selected`, the one a picker has chosen.
 */
export function TemplateCard({
  template,
  locale,
  t,
  onOpen,
  used,
  preferred = false,
  selected = false,
  menu,
  className,
}: {
  template: ProtocolTemplate;
  locale: string;
  t: T;
  onOpen: () => void;
  /** The protocols that follow it; not shown when undefined. */
  used?: number;
  preferred?: boolean;
  selected?: boolean;
  menu?: ReactNode;
  className?: string;
}) {
  const name = localizedText(template.name, locale);
  return (
    <Card
      data-testid="template-card"
      role="button"
      tabIndex={0}
      aria-label={name}
      aria-pressed={selected || undefined}
      className={cn(
        "relative flex min-h-44 cursor-pointer flex-col gap-0 py-0 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        selected && "border-primary ring-1 ring-primary",
        className,
      )}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
    >
      <div className="flex flex-1 flex-col px-4 pt-5">
        <div className="flex flex-1 flex-col justify-center">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-violet-500/10">
                <LayoutTemplate size={20} className="text-violet-600 dark:text-violet-400" />
              </div>
              <TruncatedText text={name} className="min-w-0 flex-1 text-sm font-medium text-card-foreground" />
            </div>
            {selected && <Check size={16} className="shrink-0 text-primary" aria-hidden />}
            {menu}
          </div>
          <TruncatedText text={localizedText(template.description, locale)} lines={2} className="mt-2 h-8 text-xs leading-4 text-muted-foreground" />
          <div className="mt-1.5 flex min-h-5 min-w-0 flex-wrap items-center gap-1.5">
            <Badge variant="outline">v{template.version}</Badge>
            {preferred && (
              <Badge variant="secondary" className="gap-1">
                <Star size={10} className="fill-current" aria-hidden />
                {t("sd.ptpl.preferredBadge")}
              </Badge>
            )}
            {documentKinds(template).map((k) => (
              <Badge key={k} variant="outline" className="text-muted-foreground">
                {t(`sd.ptpl.document.${k}`)}
              </Badge>
            ))}
            {used !== undefined && <span className="text-[10px] text-muted-foreground">{t(used === 1 ? "sd.ptpl.usedOne" : "sd.ptpl.usedMany").replace("{n}", String(used))}</span>}
          </div>
        </div>
        <CardMetaFooter
          author={template.createdBy}
          authorRows={[]}
          createdAt={template.createdAt ?? ""}
          updatedAt={template.updatedAt ?? ""}
          locale={locale}
          labels={{ created: t("sd.common.created"), modified: t("sd.common.modified") }}
        />
      </div>
    </Card>
  );
}
