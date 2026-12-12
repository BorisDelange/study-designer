import { Building2, Landmark, Mail, MoreHorizontal, Pencil, Phone, Trash2 } from "lucide-react";
import { linkedOrganizations, organizationName, type Organization } from "@/lib/study-designer/organization-library";
import { personAffiliation, professionLabel as personProfession } from "@/lib/study-designer/person";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CardMetaFooter } from "@/components/ui/card-meta-footer";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { TruncatedText } from "@/components/ui/truncated-text";
import { libraryAuthorName, type LibraryAuthor } from "@/lib/study-designer/author-library";
import { cardMenuTriggerClass } from "@/lib/utils";
import { AuthorAvatar } from "../sections/general-info/AuthorCard";

interface LibraryAuthorCardProps {
  author: LibraryAuthor;
  /** The directory's organisations, to name the ones the person is linked to. */
  organizations?: Organization[];
  t: (key: string) => string;
  locale: string;
  onEdit: () => void;
  onDelete: () => void;
}

function professionLabel(profession: string | undefined, t: (key: string) => string): string | undefined {
  if (!profession) return undefined;
  const label = t(`sd.profession.${profession}`);
  return label.startsWith("sd.") ? profession : label;
}

/** Who added the entry, in the footer's tooltip, as on protocol and template cards. */
function creatorRows(author: LibraryAuthor, t: (key: string) => string): [string, string | undefined][] {
  const d = author.createdByDetails;
  return [
    [t("sd.profile.affiliation"), d?.affiliation],
    [t("sd.generalInfo.authorProfession"), professionLabel(d?.profession, t)],
    [t("sd.generalInfo.authorEmail"), d?.email],
    [t("sd.generalInfo.authorOrcid"), d?.orcid],
  ];
}

/** A person of the directory: a click opens the edit dialog; the "…" menu holds the rest. */
export default function LibraryAuthorCard({ author, organizations = [], t, locale, onEdit, onDelete }: LibraryAuthorCardProps) {
  const name = libraryAuthorName(author) || author.email;
  const profession = personProfession(author, t, locale);
  const affiliation = personAffiliation(author, locale);
  const linked = linkedOrganizations(author.organizations, organizations).map((o) => organizationName(o, locale)).join(", ");
  return (
    <Card
      data-testid="library-author-card"
      role="button"
      tabIndex={0}
      aria-label={name}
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
              <AuthorAvatar author={author} />
              <div className="min-w-0 flex-1">
                <TruncatedText text={name} className="text-sm font-medium text-card-foreground" />
                {profession && (
                  <span className="mt-0.5 inline-block rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium text-secondary-foreground">{profession}</span>
                )}
              </div>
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
          <div className="mt-2 space-y-1 text-xs text-muted-foreground">
            {affiliation && (
              <div className="flex min-w-0 items-center gap-1.5">
                <Building2 size={12} className="shrink-0" />
                <TruncatedText text={affiliation} />
              </div>
            )}
            {linked && (
              <div className="flex min-w-0 items-center gap-1.5" data-testid="person-organizations">
                <Landmark size={12} className="shrink-0" />
                <TruncatedText text={linked} />
              </div>
            )}
            {author.phone && (
              <div className="flex min-w-0 items-center gap-1.5">
                <Phone size={12} className="shrink-0" />
                <TruncatedText text={author.phone} />
              </div>
            )}
            {author.email && (
              <div className="flex min-w-0 items-center gap-1.5">
                <Mail size={12} className="shrink-0" />
                <TruncatedText text={author.email} />
              </div>
            )}
            {author.orcid && (
              <p className="flex items-center gap-1.5 font-mono">
                <span className="rounded-sm bg-[#a6ce39] px-1 font-sans text-[9px] font-bold text-white" aria-hidden>iD</span>
                {author.orcid}
              </p>
            )}
          </div>
        </div>
        <CardMetaFooter
          author={author.createdBy}
          authorRows={creatorRows(author, t)}
          createdAt={author.createdAt}
          updatedAt={author.updatedAt}
          locale={locale}
          labels={{ created: t("sd.common.created"), modified: t("sd.common.modified") }}
        />
      </div>
    </Card>
  );
}
