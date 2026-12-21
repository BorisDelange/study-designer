import { Paperclip, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { FileRef, TemplateField } from "@/lib/study-designer/template-fields";
import { useAttachments } from "../context/AttachmentsContext";
import { chooseFiles } from "../attachments/AttachmentParts";
import { useConfirmDelete } from "../ui/useConfirmDelete";
import { EMPTY } from "./empty-value";

/**
 * An expected file (a CV, a signed form): files picked here join the protocol's attachments,
 * and the field holds which ones. Removing one from the field leaves it among the attachments.
 * Outside a protocol (a template's preview) nothing can be added.
 */
export default function FileField({
  field,
  files,
  onChange,
  readOnly,
  label,
  t,
}: {
  field: TemplateField;
  files: FileRef[];
  onChange: (files: FileRef[] | undefined) => void;
  readOnly: boolean;
  label: string;
  t: (key: string) => string;
}) {
  const store = useAttachments();
  const { confirmDelete, dialog } = useConfirmDelete(t);
  const full = field.maxFiles !== undefined && files.length >= field.maxFiles;
  if (readOnly && files.length === 0) return EMPTY;
  return (
    <div className="space-y-2">
      {files.length > 0 && (
        <ul className="space-y-1" aria-label={label}>
          {files.map((f) => {
            const url = store?.urlFor(f.fileName);
            return (
              <li key={f.id} className="flex items-center gap-2 text-sm">
                <Paperclip size={14} className="shrink-0 text-muted-foreground" />
                {url ? (
                  <a href={url} target="_blank" rel="noopener noreferrer" className="truncate underline-offset-2 hover:underline">
                    {f.fileName}
                  </a>
                ) : (
                  <span className="truncate">{f.fileName}</span>
                )}
                {!readOnly && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="ml-auto shrink-0 text-muted-foreground hover:text-destructive"
                    aria-label={t("sd.fields.removeFile").replace("{name}", f.fileName)}
                    onClick={() =>
                      confirmDelete(f.fileName, () => {
                        const next = files.filter((x) => x.id !== f.id);
                        onChange(next.length ? next : undefined);
                      })
                    }
                  >
                    <Trash2 size={14} />
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!readOnly && (
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1.5"
            disabled={!store || full}
            onClick={async () => {
              if (!store) return;
              const picked = await chooseFiles({ multiple: field.maxFiles !== 1, accept: field.accept });
              if (!picked.length) return;
              const added = await store.add(field.maxFiles ? picked.slice(0, field.maxFiles - files.length) : picked);
              onChange([...files, ...added.map((a) => ({ id: a.id, fileName: a.fileName }))]);
            }}
          >
            <Plus size={14} />
            {t("sd.fields.addFiles")}
          </Button>
          {!store && <span className="text-xs text-muted-foreground">{t("sd.fields.filesInProtocol")}</span>}
          {field.accept && <span className="text-xs text-muted-foreground">{field.accept}</span>}
        </div>
      )}
      {dialog}
    </div>
  );
}
