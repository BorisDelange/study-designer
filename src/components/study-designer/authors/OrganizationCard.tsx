import { Globe, Landmark, MapPin, MoreHorizontal, Pencil, Trash2, UsersRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CardMetaFooter } from "@/components/ui/card-meta-footer";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { TruncatedText } from "@/components/ui/truncated-text";
import { localizedText } from "@/lib/study-designer/protocol-template";
import { organizationName, type Organization } from "@/lib/study-designer/organization-library";
import { cardMenuTriggerClass } from "@/lib/utils";

/** The organisation's type as its card shows it: the type, or the one typed for *Other*. */
export function organizationTypeLabel(org: Organization, t: (key: string) => string, locale: string): string {
  if (!org.type) return "";
  return org.type === "other" ? localizedText(org.customType, locale) || t("sd.org.type.other") : t(`sd.org.type.${org.type}`);
}

/** An organisation of the directory: a click opens its dialog; the "…" menu holds the rest. */
export default function OrganizationCard({ organization: org, people, t, locale, onEdit, onDelete }: { organization: Organization; people: number; t: (key: string) => string; locale: string; onEdit: () => void; onDelete: () => void }) {
  const name = organizationName(org, locale);
  const type = organizationTypeLabel(org, t, locale);
  const place = [org.location, org.country].filter(Boolean).join(", ");
  return (
    <Card
      data-testid="organization-card"
      role="button"
      tabIndex={0}
      aria-label={name}
      className="relative flex min-h-40 cursor-pointer flex-col gap-0 py-0 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <Landmark size={20} />
            </div>
            <div className="min-w-0 flex-1">
              <TruncatedText text={name} className="text-sm font-medium text-card-foreground" />
              {type && <Badge variant="secondary" className="mt-0.5">{type}</Badge>}
            </div>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" className={cardMenuTriggerClass} aria-label={t("sd.common.actions")} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                <MoreHorizontal size={14} />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
              <DropdownMenuItem onClick={onEdit}>
                <Pencil size={14} />
                {t("sd.authors.edit")}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onDelete} className="text-destructive focus:text-destructive">
                <Trash2 size={14} className="text-destructive" />
                {t("sd.authors.delete")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <div className="mt-2 flex-1 space-y-1 text-xs text-muted-foreground">
          {place && (
            <div className="flex min-w-0 items-center gap-1.5">
              <MapPin size={12} className="shrink-0" />
              <TruncatedText text={place} />
            </div>
          )}
          {org.website && (
            <div className="flex min-w-0 items-center gap-1.5">
              <Globe size={12} className="shrink-0" />
              <TruncatedText text={org.website.replace(/^https?:\/\//, "")} />
            </div>
          )}
          <div className="flex items-center gap-1.5">
            <UsersRound size={12} className="shrink-0" />
            {t(people === 1 ? "sd.org.peopleOne" : "sd.org.peopleMany").replace("{n}", String(people))}
          </div>
        </div>
        <CardMetaFooter author={org.createdBy} createdAt={org.createdAt} updatedAt={org.updatedAt} locale={locale} labels={{ created: t("sd.common.created"), modified: t("sd.common.modified") }} />
      </div>
    </Card>
  );
}
