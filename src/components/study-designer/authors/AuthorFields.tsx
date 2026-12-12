import { useState } from "react";
import { AtSign, Building2, Fingerprint, NotebookPen, UserRound } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FormField, FormSelect, FormTextarea } from "../ui/FormField";
import { LanguageSwitch } from "../ui/LanguageSwitch";
import type { LibraryAuthorFields } from "@/lib/study-designer/author-library";
import { asLabelLanguage, labelInLanguage, withLabel, type LabelLanguage } from "@/lib/study-designer/localized-labels";
import { PROFESSIONS, type PersonTranslatedField } from "@/lib/study-designer/person";

type FieldValues = LibraryAuthorFields & { role?: string };

interface AuthorFieldsProps {
  value: FieldValues;
  onChange: (changes: Partial<FieldValues>) => void;
  /** The role in the study: shown for a protocol's author, not for a directory entry. */
  withRole?: boolean;
  /** The directory's own notes on the person (never copied to a protocol). */
  notes?: { value: string; onChange: (v: string) => void };
  t: (key: string) => string;
  locale?: string;
}

const PERSON_TABS = ["identity", "affiliation", "contact", "identifiers", "notes"] as const;
type PersonTab = (typeof PERSON_TABS)[number];

/**
 * The fields of a person, shared by a protocol's author card and the directory's edit
 * dialog, in tabs: identity (with the profession, and the one typed for "other"), affiliation,
 * contact, identifiers, and the directory's notes. The texts written in each language (the
 * profession typed, the specialty, the position) follow the FR / EN switch.
 */
export default function AuthorFields({ value, onChange, withRole, notes, t, locale = "fr" }: AuthorFieldsProps) {
  const [tab, setTab] = useState<PersonTab>("identity");
  const [lang, setLang] = useState<LabelLanguage>(asLabelLanguage(locale));

  const translated = (field: PersonTranslatedField) => ({
    value: labelInLanguage({ ...value, [field]: value[field] ?? "" }, field, lang),
    onChange: (v: string) => {
      const next = withLabel({ ...value, [field]: value[field] ?? "" } as FieldValues & Record<PersonTranslatedField, string>, field, lang, v);
      onChange({ [field]: next[field], translations: next.translations });
    },
  });
  const set = (field: keyof LibraryAuthorFields) => (v: string) => onChange({ [field]: v });
  const missing = (l: LabelLanguage) =>
    (value.profession === "other" && !labelInLanguage(value, "professionOther", l).trim()) ||
    (["specialty", "position"] as const).some((f) => !!value[f].trim() && !labelInLanguage(value, f, l).trim());

  const tabs: { id: PersonTab; label: string; icon: typeof UserRound }[] = [
    { id: "identity", label: t("sd.person.tabIdentity"), icon: UserRound },
    { id: "affiliation", label: t("sd.person.tabAffiliation"), icon: Building2 },
    { id: "contact", label: t("sd.person.tabContact"), icon: AtSign },
    { id: "identifiers", label: t("sd.person.tabIdentifiers"), icon: Fingerprint },
    ...(notes ? [{ id: "notes" as const, label: t("sd.person.tabNotes"), icon: NotebookPen }] : []),
  ];

  const other = translated("professionOther");
  const specialty = translated("specialty");
  const position = translated("position");

  return (
    <Tabs value={tab} onValueChange={(v) => setTab(v as PersonTab)} className="min-h-[21.5rem]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <TabsList className="self-start!">
          {tabs.map(({ id, label, icon: Icon }) => (
            <TabsTrigger key={id} value={id} className="gap-1.5 px-3">
              <Icon size={14} />
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        <LanguageSwitch value={lang} onChange={setLang} missing={missing} t={t} />
      </div>

      <TabsContent value="identity">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,7rem)_1fr_1fr]">
          <FormField label={t("sd.person.title")} value={value.title} onChange={set("title")} placeholder={t("sd.person.titlePlaceholder")} />
          <FormField label={t("sd.generalInfo.authorFirstName")} value={value.firstName} onChange={set("firstName")} />
          <FormField label={t("sd.generalInfo.authorLastName")} value={value.lastName} onChange={set("lastName")} />
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {withRole && (
            <FormField
              label={t("sd.generalInfo.authorRole")}
              value={value.role ?? ""}
              onChange={(v) => onChange({ role: v })}
              tooltip={t("sd.generalInfo.roleTooltip")}
              className="sm:col-span-2"
            />
          )}
          <FormSelect
            label={t("sd.generalInfo.authorProfession")}
            value={value.profession}
            onChange={(v) => onChange({ profession: v })}
            options={PROFESSIONS.map((p) => ({ value: p, label: t(`sd.profession.${p}`) }))}
            placeholder="—"
            tooltip={t("sd.generalInfo.professionTooltip")}
          />
          {value.profession === "other" ? (
            <FormField label={`${t("sd.person.professionOther")} (${lang.toUpperCase()})`} value={other.value} onChange={other.onChange} placeholder={t("sd.person.professionOtherPlaceholder")} />
          ) : (
            <span className="hidden sm:block" />
          )}
          <FormField label={`${t("sd.person.specialty")} (${lang.toUpperCase()})`} value={specialty.value} onChange={specialty.onChange} placeholder={t("sd.person.specialtyPlaceholder")} />
        </div>
      </TabsContent>

      <TabsContent value="affiliation">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField label={t("sd.generalInfo.authorInstitution")} value={value.institution} onChange={set("institution")} tooltip={t("sd.generalInfo.institutionTooltip")} />
          <FormField label={t("sd.person.department")} value={value.department} onChange={set("department")} placeholder={t("sd.person.departmentPlaceholder")} />
          <FormField label={`${t("sd.person.position")} (${lang.toUpperCase()})`} value={position.value} onChange={position.onChange} placeholder={t("sd.person.positionPlaceholder")} className="sm:col-span-2" />
          <FormField label={t("sd.person.address")} value={value.address} onChange={set("address")} className="sm:col-span-2" />
          <div className="grid grid-cols-[minmax(0,7rem)_1fr] gap-3 sm:col-span-2 sm:grid-cols-[minmax(0,7rem)_1fr_1fr]">
            <FormField label={t("sd.person.postalCode")} value={value.postalCode} onChange={set("postalCode")} />
            <FormField label={t("sd.person.city")} value={value.city} onChange={set("city")} />
            <FormField label={t("sd.person.country")} value={value.country} onChange={set("country")} className="col-span-2 sm:col-span-1" />
          </div>
        </div>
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
          <FormField label="IdHAL" value={value.idhal} onChange={set("idhal")} tooltip={t("sd.person.idhalTooltip")} />
          <FormField label="IdRef" value={value.idref} onChange={set("idref")} tooltip={t("sd.person.idrefTooltip")} />
          <FormField label="Scopus Author ID" value={value.scopusId} onChange={set("scopusId")} tooltip={t("sd.person.scopusTooltip")} />
          <FormField label="RPPS" value={value.rpps} onChange={set("rpps")} tooltip={t("sd.person.rppsTooltip")} />
        </div>
      </TabsContent>

      {notes && (
        <TabsContent value="notes">
          <FormTextarea label={t("sd.person.tabNotes")} value={notes.value} onChange={notes.onChange} placeholder={t("sd.person.notesPlaceholder")} tooltip={t("sd.person.notesTooltip")} />
        </TabsContent>
      )}
    </Tabs>
  );
}
