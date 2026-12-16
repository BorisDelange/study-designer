import { useEffect, useState } from "react";
import { DialogShell } from "@/components/ui/dialog-shell";
import { asLabelLanguage } from "@/lib/study-designer/localized-labels";
import { DEFAULT_TEMPLATE_ID, type LocalizedText, type ProtocolTemplate } from "@/lib/study-designer/protocol-template";
import { EntityDialogTabs } from "@/components/ui/entity-dialog-tabs";
import { VersionField } from "@/components/ui/version-field";
import { emptyTemplateSource } from "@/lib/study-designer/protocol-template-library";
import { FieldLabel, FormField, FormSelect } from "../ui/FormField";

/** The choice of starting with nothing (`emptyTemplateSource`). */
const EMPTY = "__empty";

interface NewTemplateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The templates a new one can start from: the default, and the user's. */
  sources: { id: string; name: string; template: ProtocolTemplate }[];
  onCreate: (source: ProtocolTemplate, name: LocalizedText, description: LocalizedText, version: string) => void;
  t: (key: string) => string;
  locale: string;
}

/**
 * A new template, in the tabs every entity dialog wears: General (its name and a one-line
 * description, in the page's language, and the template it starts from, or nothing: the one page
 * every template has), Metadata (its version).
 */
export default function NewTemplateDialog({ open, onOpenChange, sources, onCreate, t, locale }: NewTemplateDialogProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [sourceId, setSourceId] = useState(DEFAULT_TEMPLATE_ID);
  const [version, setVersion] = useState("1.0.0");
  const lang = asLabelLanguage(locale);

  useEffect(() => {
    if (!open) return;
    setName("");
    setDescription("");
    setSourceId(DEFAULT_TEMPLATE_ID);
    setVersion("1.0.0");
  }, [open]);

  const source = sourceId === EMPTY ? emptyTemplateSource() : sources.find((s) => s.id === sourceId)?.template;

  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      kind="form"
      title={t("sd.ptpl.newTitle")}
      confirmLabel={t("sd.ptpl.create")}
      confirmDisabled={!name.trim() || !source}
      onConfirm={() => {
        if (!source) return;
        onCreate(source, { [lang]: name.trim() }, description.trim() ? { [lang]: description.trim() } : {}, version.trim() || "1.0.0");
        onOpenChange(false);
      }}
    >
      <EntityDialogTabs
        generalIncomplete={!name.trim()}
        general={
          <>
            <FormField label={t("sd.ptpl.name")} value={name} onChange={setName} placeholder={t("sd.ptpl.namePlaceholder")} required info={t("sd.labels.inPageLanguage")} />
            <FormField label={t("sd.ptpl.descriptionLabel")} value={description} onChange={setDescription} />
            <FormSelect label={t("sd.ptpl.startFrom")} value={sourceId} onChange={setSourceId} options={[{ value: EMPTY, label: t("sd.ptpl.startEmpty") }, ...sources.map((s) => ({ value: s.id, label: s.name }))]} info={t("sd.ptpl.startFromInfo")} />
          </>
        }
        metadata={
          <div className="space-y-1.5">
            <FieldLabel label={t("sd.ptpl.version")} htmlFor="sd-new-template-version" info={t("sd.ptpl.versionInfo")} />
            <VersionField id="sd-new-template-version" value={version} onChange={setVersion} labels={{ major: t("sd.version.major"), minor: t("sd.version.minor"), patch: t("sd.version.patch") }} />
          </div>
        }
      />
    </DialogShell>
  );
}
