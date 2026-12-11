import { useEffect, useId, useMemo, useState } from "react";
import { FileText, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogShell } from "@/components/ui/dialog-shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { inspectDocx } from "@/lib/study-designer/template-inspect";
import { formatFileSize, withReplacedFile, type DocxTemplate } from "@/lib/study-designer/template-library";
import PlaceholderReport from "./PlaceholderReport";
import { DOCX_ACCEPT, pickFiles } from "./pick-files";

interface TemplateEditDialogProps {
  template: DocxTemplate | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (template: DocxTemplate) => Promise<void>;
  t: (key: string) => string;
  locale: string;
}

/** Edit a template's name and description, replace its file, and see the placeholders it uses. */
export default function TemplateEditDialog({ template, open, onOpenChange, onSave, t, locale }: TemplateEditDialogProps) {
  const ids = useId();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<{ name: string; data: ArrayBuffer } | null>(null);
  const [saving, setSaving] = useState(false);

  // Reload the stored values on each opening, so a cancelled edit leaves nothing behind.
  useEffect(() => {
    if (!open || !template) return;
    setName(template.name);
    setDescription(template.description);
    setFile(null);
  }, [open, template]);

  const data = file?.data ?? template?.data;
  const inspection = useMemo(() => (data ? inspectDocx(data) : null), [data]);

  if (!template) return null;

  const unchanged = !file && name.trim() === template.name && description.trim() === template.description;
  const fileName = file?.name ?? template.fileName;
  const size = file?.data.byteLength ?? template.size;

  async function replaceFile() {
    const [picked] = await pickFiles({ accept: DOCX_ACCEPT });
    if (picked) setFile({ name: picked.name, data: await picked.arrayBuffer() });
  }

  async function save() {
    if (!template) return;
    setSaving(true);
    try {
      const base = file ? withReplacedFile(template, file.data, file.name) : { ...template, updatedAt: new Date().toISOString() };
      await onSave({ ...base, name: name.trim(), description: description.trim() });
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      kind="settings"
      title={t("sd.templates.editTitle")}
      onConfirm={save}
      confirmDisabled={unchanged || !name.trim() || !inspection?.ok}
      busy={saving}
      dirtyTracked
    >
      <div className="space-y-2">
        <Label htmlFor={`${ids}-name`}>{t("sd.templates.name")}</Label>
        <Input id={`${ids}-name`} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${ids}-description`}>{t("sd.templates.descriptionLabel")}</Label>
        <Textarea id={`${ids}-description`} value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
      </div>
      <div className="space-y-2">
        <p className="text-sm font-medium text-foreground/80">{t("sd.templates.file")}</p>
        <div className="flex items-center gap-3 rounded-lg border p-3">
          <FileText size={16} className="shrink-0 text-blue-600 dark:text-blue-400" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm text-foreground" data-testid="template-file-name">{fileName}</p>
            <p className="text-xs text-muted-foreground">{formatFileSize(size, locale)}</p>
          </div>
          <Button variant="outline" size="sm" className="shrink-0 gap-1.5" onClick={replaceFile}>
            <RefreshCw size={14} />
            {t("sd.templates.replaceFile")}
          </Button>
        </div>
        {inspection && <PlaceholderReport inspection={inspection} t={t} />}
      </div>
    </DialogShell>
  );
}
