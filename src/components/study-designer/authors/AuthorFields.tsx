import { FormField, FormSelect } from "../ui/FormField";
import type { LibraryAuthorFields } from "@/lib/study-designer/author-library";

type FieldValues = LibraryAuthorFields & { role?: string };

interface AuthorFieldsProps {
  value: FieldValues;
  onChange: (changes: Partial<FieldValues>) => void;
  /** The role in the study: shown for a protocol's author, not for a directory entry. */
  withRole?: boolean;
  t: (key: string) => string;
}

export const PROFESSIONS = ["data_scientist", "clinician", "statistician", "other"] as const;

/** The fields of a person, shared by a protocol's author card and the directory's edit dialog. */
export default function AuthorFields({ value, onChange, withRole, t }: AuthorFieldsProps) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <FormField label={t("sd.generalInfo.authorFirstName")} value={value.firstName} onChange={(v) => onChange({ firstName: v })} />
      <FormField label={t("sd.generalInfo.authorLastName")} value={value.lastName} onChange={(v) => onChange({ lastName: v })} />
      {withRole && (
        <FormField
          label={t("sd.generalInfo.authorRole")}
          value={value.role ?? ""}
          onChange={(v) => onChange({ role: v })}
          tooltip={t("sd.generalInfo.roleTooltip")}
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
      <FormField
        label={t("sd.generalInfo.authorInstitution")}
        value={value.institution}
        onChange={(v) => onChange({ institution: v })}
        tooltip={t("sd.generalInfo.institutionTooltip")}
      />
      <FormField
        label={t("sd.generalInfo.authorEmail")}
        value={value.email}
        onChange={(v) => onChange({ email: v })}
        type="email"
        tooltip={t("sd.generalInfo.emailTooltip")}
      />
      <FormField
        label={t("sd.generalInfo.authorOrcid")}
        value={value.orcid}
        onChange={(v) => onChange({ orcid: v })}
        placeholder="0000-0000-0000-0000"
        tooltip={t("sd.generalInfo.orcidTooltip")}
      />
    </div>
  );
}
