import { AlertTriangle, Copy, Download, FileText, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CardMetaFooter } from "@/components/ui/card-meta-footer";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TruncatedText } from "@/components/ui/truncated-text";
import { cardMenuTriggerClass } from "@/lib/utils";
import type { DocxInspection } from "@/lib/study-designer/template-inspect";
import { formatFileSize, type DocxTemplate } from "@/lib/study-designer/template-library";

interface TemplateCardProps {
  template: DocxTemplate;
  inspection: DocxInspection;
  t: (key: string) => string;
  locale: string;
  onEdit: () => void;
  onDownload: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

/** The author's details shown in the card's tooltip, as on protocol cards. */
function authorRows(template: DocxTemplate, t: (key: string) => string): [string, string | undefined][] {
  const d = template.createdByDetails;
  const profession = d?.profession ? (t(`sd.profession.${d.profession}`).startsWith("sd.") ? d.profession : t(`sd.profession.${d.profession}`)) : undefined;
  return [
    [t("sd.profile.affiliation"), d?.affiliation],
    [t("sd.generalInfo.authorProfession"), profession],
    [t("sd.generalInfo.authorEmail"), d?.email],
    [t("sd.generalInfo.authorOrcid"), d?.orcid],
  ];
}

/** A template in the list: a click opens its edit dialog; the "…" menu holds the rest. */
export default function TemplateCard({ template, inspection, t, locale, onEdit, onDownload, onDuplicate, onDelete }: TemplateCardProps) {
  return (
    <Card
      data-testid="template-card"
      role="button"
      tabIndex={0}
      aria-label={template.name}
      className="relative flex min-h-44 cursor-pointer flex-col gap-0 py-0 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      onClick={onEdit}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onEdit();
        }
      }}
    >
      <div className="flex flex-1 flex-col px-4 pt-5">
        <div className="flex flex-1 flex-col justify-center">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-blue-500/10">
                <FileText size={20} className="text-blue-600 dark:text-blue-400" />
              </div>
              <TruncatedText text={template.name} className="min-w-0 flex-1 text-sm font-medium text-card-foreground" />
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className={cardMenuTriggerClass}
                  aria-label={t("sd.common.actions")}
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => e.stopPropagation()}
                >
                  <MoreHorizontal size={14} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                <DropdownMenuItem onClick={onEdit}>
                  <Pencil size={14} />
                  {t("sd.templates.edit")}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onDownload}>
                  <Download size={14} />
                  {t("sd.templates.download")}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onDuplicate}>
                  <Copy size={14} />
                  {t("sd.templates.duplicate")}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={onDelete} className="text-destructive focus:text-destructive">
                  <Trash2 size={14} className="text-destructive" />
                  {t("sd.templates.delete")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <TruncatedText text={template.description} lines={2} className="mt-2 h-8 text-xs leading-4 text-muted-foreground" />
          <div className="mt-1.5 flex h-5 min-w-0 items-center gap-1.5">
            <Badge variant="outline" className="min-w-0 font-mono"><TruncatedText text={template.fileName} /></Badge>
            <span className="shrink-0 text-[10px] text-muted-foreground">{formatFileSize(template.size, locale)}</span>
            {inspection.ok && inspection.placeholders.length > 0 && (
              <Badge variant="secondary" className="shrink-0">
                {t("sd.templates.placeholderCount").replace("{count}", String(inspection.placeholders.length))}
              </Badge>
            )}
            {inspection.ok && inspection.unknown.length > 0 && (
              <Badge variant="outline" className="shrink-0 gap-1 border-warning/40 text-warning-foreground">
                <AlertTriangle size={10} />
                {t("sd.templates.unknownCount").replace("{count}", String(inspection.unknown.length))}
              </Badge>
            )}
          </div>
        </div>
        <CardMetaFooter
          author={template.createdBy}
          authorRows={authorRows(template, t)}
          createdAt={template.createdAt}
          updatedAt={template.updatedAt}
          locale={locale}
          labels={{ created: t("sd.common.created"), modified: t("sd.common.modified") }}
        />
      </div>
    </Card>
  );
}
