import { useId, useState } from "react";
import { AtSign, Building2, Fingerprint, Landmark, Link2, NotebookPen, Plus, Trash2, UserRound, X } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { linkedOrganizations, organizationName, type Organization } from "@/lib/study-designer/organization-library";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TEXTAREA_CLASS } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { FieldLabel, FormField, FormSelect } from "../ui/FormField";
import { useConfirmDelete } from "../ui/useConfirmDelete";
import type { LibraryAuthorFields } from "@/lib/study-designer/author-library";
import { asLabelLanguage, labelInLanguage, localizedLabel, withLabel, type LabelLanguage } from "@/lib/study-designer/localized-labels";
import { newAffiliation, PROFESSIONS, type PersonAffiliation, type PersonTranslatedField } from "@/lib/study-designer/person";

type FieldValues = LibraryAuthorFields & { role?: string };

interface AuthorFieldsProps {
  value: FieldValues;
  onChange: (changes: Partial<FieldValues>) => void;
  /** The role in the study: shown for a protocol's author, not for a directory entry. */
  withRole?: boolean;
  /** The directory's own notes on the person (never copied to a protocol). */
  notes?: { value: string; onChange: (v: string) => void };
  /** The directory's organisations the person is linked to (their lineages): a directory entry only. */
  organizations?: { options: Organization[]; value: string[]; onChange: (lineages: string[]) => void };
  t: (key: string) => string;
  locale?: string;
}

const PERSON_TABS = ["identity", "affiliations", "contact", "identifiers", "notes"] as const;
type PersonTab = (typeof PERSON_TABS)[number];

/**
 * The fields of a person, shared by a protocol's author card and the directory's edit
 * dialog, in tabs: identity (with the profession, and the one typed for "other"), the
 * affiliations (one line each, as an article lists them), contact, identifiers, and the
 * directory's notes. The texts written in each language (the profession typed, the
 * specialty, the affiliations) are edited in the page's language, as in Linkr: the English
 * site edits the English text in the same fields.
 */
export default function AuthorFields({ value, onChange, withRole, notes, organizations, t, locale = "fr" }: AuthorFieldsProps) {
  const [tab, setTab] = useState<PersonTab>("identity");
  const lang = asLabelLanguage(locale);
  const notesId = useId();

  const translated = (field: PersonTranslatedField) => {
    const item = { ...value, [field]: value[field] ?? "" } as FieldValues & Record<PersonTranslatedField, string>;
    return {
      value: labelInLanguage(item, field, lang),
      // The other language's text, as a hint, until this one is written.
      placeholder: localizedLabel(item, field, lang),
      onChange: (v: string) => {
        const next = withLabel(item, field, lang, v);
        onChange({ [field]: next[field], translations: next.translations });
      },
    };
  };
  const set = (field: keyof LibraryAuthorFields) => (v: string) => onChange({ [field]: v });
  const inPageLanguage = t("sd.labels.inPageLanguage");

  const tabs: { id: PersonTab; label: string; icon: typeof UserRound }[] = [
    { id: "identity", label: t("sd.person.tabIdentity"), icon: UserRound },
    { id: "affiliations", label: t("sd.person.tabAffiliations"), icon: Building2 },
    { id: "contact", label: t("sd.person.tabContact"), icon: AtSign },
    { id: "identifiers", label: t("sd.person.tabIdentifiers"), icon: Fingerprint },
    ...(notes ? [{ id: "notes" as const, label: t("sd.person.tabNotes"), icon: NotebookPen }] : []),
  ];

  const other = translated("professionOther");
  const specialty = translated("specialty");

  return (
    <Tabs value={tab} onValueChange={(v) => setTab(v as PersonTab)} className="min-h-[21.5rem]">
      <TabsList>
        {tabs.map(({ id, label, icon: Icon }) => (
          <TabsTrigger key={id} value={id} className="gap-1.5 px-3">
            <Icon size={14} />
            {label}
          </TabsTrigger>
        ))}
      </TabsList>

      <TabsContent value="identity">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,7rem)_1fr_1fr]">
          <FormField label={t("sd.person.title")} value={value.title} onChange={set("title")} placeholder={t("sd.person.titlePlaceholder")} />
          <FormField label={t("sd.generalInfo.authorFirstName")} value={value.firstName} onChange={set("firstName")} primary />
          <FormField label={t("sd.generalInfo.authorLastName")} value={value.lastName} onChange={set("lastName")} />
        </div>
        {/* Same columns as the name row: the profession and the specialty take the title and the first name's width. */}
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,7rem)_1fr_1fr]">
          {withRole && (
            <FormField
              label={t("sd.generalInfo.authorRole")}
              value={value.role ?? ""}
              onChange={(v) => onChange({ role: v })}
              tooltip={t("sd.generalInfo.roleTooltip")}
              className="sm:col-span-3"
            />
          )}
          <FormSelect
            label={t("sd.generalInfo.authorProfession")}
            value={value.profession}
            onChange={(v) => onChange({ profession: v })}
            options={PROFESSIONS.map((p) => ({ value: p, label: t(`sd.profession.${p}`) }))}
            placeholder="—"
            tooltip={t("sd.generalInfo.professionTooltip")}
            className="sm:col-span-2"
          />
          {value.profession === "other" ? (
            <FormField
              label={t("sd.person.professionOther")}
              value={other.value}
              onChange={other.onChange}
              placeholder={other.placeholder || t("sd.person.professionOtherPlaceholder")}
              tooltip={inPageLanguage}
            />
          ) : (
            <span className="hidden sm:block" />
          )}
          <FormField
            label={t("sd.person.specialty")}
            value={specialty.value}
            onChange={specialty.onChange}
            placeholder={specialty.placeholder || t("sd.person.specialtyPlaceholder")}
            tooltip={inPageLanguage}
            className="sm:col-span-2"
          />
        </div>
      </TabsContent>

      <TabsContent value="affiliations">
        <AffiliationLines affiliations={value.affiliations ?? []} onChange={(affiliations) => onChange({ affiliations })} lang={lang} t={t} />
        {organizations && <OrganizationLinks {...organizations} t={t} locale={locale} />}
      </TabsContent>

      <TabsContent value="contact">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField label={t("sd.generalInfo.authorEmail")} value={value.email} onChange={set("email")} type="email" tooltip={t("sd.generalInfo.emailTooltip")} />
          <FormField label={t("sd.person.phone")} value={value.phone} onChange={set("phone")} type="tel" placeholder="+33 …" />
          <FormField label={t("sd.person.website")} value={value.website} onChange={set("website")} type="url" placeholder="https://…" className="sm:col-span-2" />
        </div>
      </TabsContent>

      <TabsContent value="identifiers">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField label={t("sd.generalInfo.authorOrcid")} value={value.orcid} onChange={set("orcid")} placeholder="0000-0000-0000-0000" tooltip={t("sd.generalInfo.orcidTooltip")} />
          <FormField label="Scopus Author ID" value={value.scopusId} onChange={set("scopusId")} tooltip={t("sd.person.scopusTooltip")} />
        </div>
      </TabsContent>

      {notes && (
        // The notes take the dialog's whole height.
        <TabsContent value="notes" className="flex flex-col gap-2">
          <FieldLabel label={t("sd.person.tabNotes")} info={t("sd.person.notesTooltip")} htmlFor={notesId} />
          <textarea
            id={notesId}
            value={notes.value}
            onChange={(e) => notes.onChange(e.target.value)}
            placeholder={t("sd.person.notesPlaceholder")}
            className={cn(TEXTAREA_CLASS, "min-h-40 flex-1 resize-none")}
          />
        </TabsContent>
      )}
    </Tabs>
  );
}

/**
 * The affiliations, one line each in the page's language, as an article lists them: lines
 * are added and removed; an empty one is dropped on saving.
 */
function AffiliationLines({
  affiliations,
  onChange,
  lang,
  t,
}: {
  affiliations: PersonAffiliation[];
  onChange: (next: PersonAffiliation[]) => void;
  lang: LabelLanguage;
  t: (key: string) => string;
}) {
  const update = (id: string, text: string) => onChange(affiliations.map((a) => (a.id === id ? withLabel(a, "text", lang, text) : a)));
  const numbered = (key: string, i: number) => t(key).replace("{n}", String(i + 1));
  const { confirmDelete, dialog } = useConfirmDelete(t);
  const remove = (a: PersonAffiliation) => {
    const run = () => onChange(affiliations.filter((x) => x.id !== a.id));
    // An empty line goes without asking; a written one asks, named in the page's language.
    const written = [a.text, ...Object.values(a.translations ?? {}).map((tr) => tr?.text)].some((v) => v?.trim());
    if (written) confirmDelete(localizedLabel(a, "text", lang), run);
    else run();
  };
  return (
    <div className="space-y-2">
      {dialog}
      <FieldLabel label={t("sd.person.affiliations")} info={`${t("sd.person.affiliationsHelp")} ${t("sd.labels.inPageLanguage")}`} />
      {affiliations.length === 0 && <p className="text-sm text-muted-foreground">{t("sd.person.noAffiliation")}</p>}
      <ol className="space-y-2">
        {affiliations.map((a, i) => (
          <li key={a.id} className="flex items-center gap-2">
            <span className="w-4 shrink-0 text-right text-xs tabular-nums text-muted-foreground" aria-hidden>
              {i + 1}
            </span>
            <Input
              value={labelInLanguage(a, "text", lang)}
              onChange={(e) => update(a.id, e.target.value)}
              placeholder={localizedLabel(a, "text", lang) || t("sd.person.affiliationPlaceholder")}
              aria-label={numbered("sd.person.affiliationN", i)}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="shrink-0 text-muted-foreground hover:text-destructive"
              aria-label={numbered("sd.person.removeAffiliation", i)}
              title={numbered("sd.person.removeAffiliation", i)}
              onClick={() => remove(a)}
            >
              <Trash2 size={14} />
            </Button>
          </li>
        ))}
      </ol>
      <Button type="button" variant="outline" size="sm" className="mt-2 gap-1.5" onClick={() => onChange([...affiliations, newAffiliation()])}>
        <Plus size={14} />
        {t("sd.person.addAffiliation")}
      </Button>
    </div>
  );
}

/**
 * The directory's organisations the person belongs to, apart from the affiliations (which stay
 * the free text an article prints): linked from the list of organisations, unlinked one by one.
 */
function OrganizationLinks({ options, value, onChange, t, locale }: { options: Organization[]; value: string[]; onChange: (lineages: string[]) => void; t: (key: string) => string; locale: string }) {
  const linked = linkedOrganizations(value, options);
  const free = options.filter((o) => !value.includes(o.lineageId));
  return (
    <div className="mt-6 space-y-2 border-t pt-4">
      <FieldLabel label={t("sd.person.organizations")} info={t("sd.person.organizationsInfo")} />
      {options.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("sd.person.noOrganization")}</p>
      ) : (
        <>
          {linked.length > 0 && (
            <ul className="flex flex-wrap gap-1.5" aria-label={t("sd.person.organizations")}>
              {linked.map((o) => (
                <li key={o.lineageId} className="inline-flex items-center gap-1 rounded-full border bg-muted/40 py-0.5 pr-1 pl-2.5 text-xs">
                  <Landmark size={12} className="text-amber-600 dark:text-amber-400" />
                  {organizationName(o, locale)}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    className="size-5 rounded-full text-muted-foreground"
                    aria-label={t("sd.person.unlinkOrganization").replace("{name}", organizationName(o, locale))}
                    onClick={() => onChange(value.filter((l) => l !== o.lineageId))}
                  >
                    <X size={12} />
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {free.length > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="outline" size="sm" className="gap-1.5">
                  <Link2 size={14} />
                  {t("sd.person.linkOrganization")}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="max-h-72 overflow-y-auto">
                {free.map((o) => (
                  <DropdownMenuItem key={o.lineageId} onClick={() => onChange([...value, o.lineageId])}>
                    <Landmark size={14} />
                    {organizationName(o, locale)}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </>
      )}
    </div>
  );
}
