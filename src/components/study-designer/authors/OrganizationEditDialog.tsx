import { useEffect, useId, useState } from "react";
import { DialogShell } from "@/components/ui/dialog-shell";
import { TEXTAREA_CLASS } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { asLabelLanguage } from "@/lib/study-designer/localized-labels";
import { localizedText, type LocalizedText } from "@/lib/study-designer/protocol-template";
import { withText } from "@/lib/study-designer/template-edit";
import { cleanOrganizationFields, isNamed, ORGANIZATION_TYPES, type Organization, type OrganizationFields, type OrganizationType } from "@/lib/study-designer/organization-library";
import { FieldLabel, FormField, FormSelect } from "../ui/FormField";

interface OrganizationEditDialogProps {
  /** The organisation to edit; null creates one. */
  organization: (OrganizationFields & Pick<Organization, "notes">) | null;
  /** The user's notes (the directory's organisations); off for the Study Designer's own. */
  withNotes?: boolean;
  title?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (fields: OrganizationFields, notes: string) => void;
  t: (key: string) => string;
  locale: string;
}

const EMPTY: OrganizationFields = { name: {} };

/**
 * Create or edit an organisation of the directory, with Linkr's fields: its name and, for
 * *Other*, its type written in each language (edited in the page's language, the other one's
 * text as a hint), city, country, website, email, a registry identifier, and the user's notes.
 */
export default function OrganizationEditDialog({ organization, open, onOpenChange, onSave, t, locale, withNotes = true, title }: OrganizationEditDialogProps) {
  const lang = asLabelLanguage(locale);
  const other = lang === "fr" ? "en" : "fr";
  const [fields, setFields] = useState<OrganizationFields>(EMPTY);
  const [notes, setNotes] = useState("");
  const notesId = useId();

  useEffect(() => {
    if (!open) return;
    setFields(organization ? cleanOrganizationFields(organization) : EMPTY);
    setNotes(organization?.notes ?? "");
  }, [open, organization]);

  const set = (patch: Partial<OrganizationFields>) => setFields((f) => ({ ...f, ...patch }));
  const text = (key: "name" | "customType") => ({
    value: fields[key]?.[lang] ?? "",
    placeholder: localizedText(fields[key] as LocalizedText | undefined, other),
    onChange: (v: string) => set({ [key]: withText(fields[key], lang, v) }),
  });
  const clean = cleanOrganizationFields(fields);
  const unchanged = organization !== null && JSON.stringify(clean) === JSON.stringify(cleanOrganizationFields(organization)) && notes.trim() === (organization.notes ?? "");
  const name = text("name");
  const customType = text("customType");
  const inPageLanguage = t("sd.labels.inPageLanguage");

  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      kind="settings"
      className="sm:max-w-2xl"
      title={title ?? (organization ? t("sd.org.editTitle") : t("sd.org.newTitle"))}
      confirmLabel={organization ? undefined : t("sd.org.create")}
      onConfirm={() => {
        onSave(clean, notes);
        onOpenChange(false);
      }}
      confirmDisabled={unchanged || !isNamed(clean)}
      dirtyTracked={organization !== null}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <FormField label={t("sd.org.name")} value={name.value} onChange={name.onChange} placeholder={name.placeholder || t("sd.org.namePlaceholder")} tooltip={inPageLanguage} required className="sm:col-span-2" />
        <FormSelect
          label={t("sd.org.type")}
          value={fields.type ?? ""}
          onChange={(v) => set({ type: v as OrganizationType })}
          options={ORGANIZATION_TYPES.map((type) => ({ value: type, label: t(`sd.org.type.${type}`) }))}
          placeholder="—"
        />
        {fields.type === "other" ? (
          <FormField label={t("sd.org.customType")} value={customType.value} onChange={customType.onChange} placeholder={customType.placeholder || t("sd.org.customTypePlaceholder")} tooltip={inPageLanguage} />
        ) : (
          <span className="hidden sm:block" />
        )}
        <FormField label={t("sd.org.location")} value={fields.location ?? ""} onChange={(v) => set({ location: v })} placeholder="Rennes" />
        <FormField label={t("sd.org.country")} value={fields.country ?? ""} onChange={(v) => set({ country: v })} placeholder="France" />
        <FormField label={t("sd.person.website")} value={fields.website ?? ""} onChange={(v) => set({ website: v })} type="url" placeholder="https://…" />
        <FormField label={t("sd.generalInfo.authorEmail")} value={fields.email ?? ""} onChange={(v) => set({ email: v })} type="email" />
        <FormField label={t("sd.org.referenceId")} value={fields.referenceId ?? ""} onChange={(v) => set({ referenceId: v })} tooltip={t("sd.org.referenceIdInfo")} placeholder="https://ror.org/…" className="sm:col-span-2" />
        {withNotes && (
          <div className="space-y-1.5 sm:col-span-2">
            <FieldLabel label={t("sd.person.tabNotes")} info={t("sd.org.notesInfo")} htmlFor={notesId} />
            <textarea id={notesId} value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} className={cn(TEXTAREA_CLASS, "resize-y")} />
          </div>
        )}
      </div>
    </DialogShell>
  );
}
