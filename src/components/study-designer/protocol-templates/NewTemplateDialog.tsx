import { useEffect, useState } from "react";
import { DialogShell } from "@/components/ui/dialog-shell";
import { asLabelLanguage } from "@/lib/study-designer/localized-labels";
import { DEFAULT_TEMPLATE_ID, type LocalizedText, type ProtocolTemplate } from "@/lib/study-designer/protocol-template";
import { FormField, FormSelect, FormTextarea } from "../ui/FormField";

interface NewTemplateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The templates a new one can start from: the default, and the user's. */
  sources: { id: string; name: string; template: ProtocolTemplate }[];
  onCreate: (source: ProtocolTemplate, name: LocalizedText, description: LocalizedText) => void;
  t: (key: string) => string;
  locale: string;
}

/** A new template: its name and description, in the page's language, and the template it starts from. */
export default function NewTemplateDialog({ open, onOpenChange, sources, onCreate, t, locale }: NewTemplateDialogProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [sourceId, setSourceId] = useState(DEFAULT_TEMPLATE_ID);
  const lang = asLabelLanguage(locale);

  useEffect(() => {
    if (!open) return;
    setName("");
    setDescription("");
    setSourceId(DEFAULT_TEMPLATE_ID);
  }, [open]);

  const source = sources.find((s) => s.id === sourceId)?.template;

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
        onCreate(source, { [lang]: name.trim() }, description.trim() ? { [lang]: description.trim() } : {});
        onOpenChange(false);
      }}
    >
      <div className="space-y-5">
        <FormField label={t("sd.ptpl.name")} value={name} onChange={setName} placeholder={t("sd.ptpl.namePlaceholder")} required info={t("sd.labels.inPageLanguage")} />
        <FormTextarea label={t("sd.ptpl.descriptionLabel")} value={description} onChange={setDescription} rows={2} />
        <FormSelect label={t("sd.ptpl.startFrom")} value={sourceId} onChange={setSourceId} options={sources.map((s) => ({ value: s.id, label: s.name }))} info={t("sd.ptpl.startFromInfo")} />
      </div>
    </DialogShell>
  );
}
