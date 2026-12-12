import { useState } from "react";
import { File as FileIcon, FileImage, FileSpreadsheet, FileText, Loader2, Upload } from "lucide-react";
import { DialogShell } from "@/components/ui/dialog-shell";
import { FileDropZone } from "@/components/ui/file-drop-zone";
import { Button } from "@/components/ui/button";
import { TruncatedText } from "@/components/ui/truncated-text";
import { attachmentMarkdown, formatFileSize, isImageAttachment } from "@/lib/study-designer/attachments";
import type { ProtocolAttachment } from "@/lib/study-designer/types";
import { useAttachments } from "../context/AttachmentsContext";
import { useLabels, useLocale } from "../context/StudyDesignerContext";
import { cn } from "@/lib/utils";

/** Opens the browser's file chooser; resolves with the files picked (none when cancelled). */
export function chooseFiles(options: { multiple?: boolean; accept?: string } = {}): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = options.multiple ?? true;
    if (options.accept) input.accept = options.accept;
    input.onchange = () => resolve(Array.from(input.files ?? []));
    input.oncancel = () => resolve([]);
    input.click();
  });
}

function kindIcon(a: ProtocolAttachment) {
  if (isImageAttachment(a)) return FileImage;
  if (a.mimeType === "application/pdf" || a.mimeType.startsWith("text/") || a.mimeType.includes("wordprocessing")) return FileText;
  if (a.mimeType.includes("spreadsheet") || a.mimeType === "text/csv") return FileSpreadsheet;
  return FileIcon;
}

/** An image's thumbnail, else an icon of the file's kind, in a tinted square. */
export function AttachmentThumb({ attachment, url, className }: { attachment: ProtocolAttachment; url?: string; className?: string }) {
  const Icon = kindIcon(attachment);
  return (
    <div className={cn("flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-sky-500/10", className)}>
      {isImageAttachment(attachment) && url ? (
        <img src={url} alt="" className="size-full object-cover" />
      ) : (
        <Icon size={18} className="text-sky-600 dark:text-sky-400" />
      )}
    </div>
  );
}

/**
 * The Markdown editor's attachments: drop or choose files, which join the protocol and
 * go in the text at the cursor, or insert one the protocol already has.
 */
export function AttachmentPickerDialog({
  open,
  onOpenChange,
  onInsert,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The Markdown naming the files, one per line. */
  onInsert: (markdown: string) => void;
}) {
  const t = useLabels();
  const locale = useLocale();
  const store = useAttachments();
  const [busy, setBusy] = useState(false);
  if (!store) return null;

  async function upload(files: File[]) {
    if (!files.length || !store) return;
    setBusy(true);
    try {
      const added = await store.add(files);
      if (added.length) {
        onInsert(added.map(attachmentMarkdown).join("\n\n"));
        onOpenChange(false);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      kind="settings"
      title={t("sd.attachments.insertTitle")}
      description={t("sd.attachments.insertDesc")}
      cancelLabel={t("sd.dialog.close")}
    >
      <FileDropZone
        icon={busy ? <Loader2 size={20} className="animate-spin text-muted-foreground" /> : <Upload size={20} className="text-muted-foreground" />}
        label={busy ? t("sd.attachments.adding") : t("sd.attachments.drop")}
        onClick={() => void chooseFiles().then(upload)}
        onDropFiles={(files) => void upload(files)}
        disabled={busy}
      />
      {store.attachments.length === 0 ? (
        <p className="py-2 text-center text-xs text-muted-foreground">{t("sd.attachments.empty")}</p>
      ) : (
        <ul className="max-h-72 space-y-2 overflow-y-auto" aria-label={t("sd.attachments.title")}>
          {store.attachments.map((a) => (
            <li key={a.id} className="flex items-center gap-3 rounded-lg border px-3 py-2">
              <AttachmentThumb attachment={a} url={store.urlFor(a.fileName)} />
              <div className="min-w-0 flex-1">
                <TruncatedText text={a.fileName} className="text-sm" />
                <p className="text-xs text-muted-foreground">{formatFileSize(a.size, locale)}</p>
              </div>
              <Button
                variant="outline"
                aria-label={`${t("sd.attachments.insert")} ${a.fileName}`}
                onClick={() => {
                  onInsert(attachmentMarkdown(a));
                  onOpenChange(false);
                }}
              >
                {t("sd.attachments.insert")}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </DialogShell>
  );
}
