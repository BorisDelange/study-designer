import { useState } from "react";
import { Check, Copy, Loader2, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogShell } from "@/components/ui/dialog-shell";
import { FileDropZone } from "@/components/ui/file-drop-zone";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { TruncatedText } from "@/components/ui/truncated-text";
import { attachmentMarkdown, formatFileSize } from "@/lib/study-designer/attachments";
import type { ProtocolAttachment } from "@/lib/study-designer/types";
import { AttachmentThumb, chooseFiles } from "../attachments/AttachmentParts";
import { useAttachments } from "../context/AttachmentsContext";
import { useLabels, useLocale } from "../context/StudyDesignerContext";
import { useConfirmDelete } from "./useConfirmDelete";
import { copyText } from "@/lib/clipboard";

/**
 * A README's attachments, as Linkr's README tab has them: drop or choose files, each listed with
 * its thumbnail and size, *Copy Markdown* (what shows it in a text) and *Delete* (after asking).
 * The files are the entity's (`AttachmentsContext`): a protocol's, a template's, a cost table's.
 */
export function AttachmentsManagerDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useLabels();
  const locale = useLocale();
  const store = useAttachments();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const { confirmDelete, dialog } = useConfirmDelete(t);
  if (!store) return null;

  async function upload(files: File[]) {
    if (!files.length || !store) return;
    setBusy(true);
    setError(false);
    try {
      await store.add(files);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  function copy(a: ProtocolAttachment) {
    void copyText(attachmentMarkdown(a)).then((done) => {
      if (!done) return;
      setCopied(a.id);
      setTimeout(() => setCopied((c) => (c === a.id ? null : c)), 1500);
    });
  }

  return (
    <DialogShell open={open} onOpenChange={onOpenChange} kind="settings" title={t("sd.attachments.title")} description={t("sd.readme.attachmentsDesc")} cancelLabel={t("sd.dialog.close")}>
      {dialog}
      <FileDropZone
        icon={busy ? <Loader2 size={20} className="animate-spin text-muted-foreground" /> : <Upload size={20} className="text-muted-foreground" />}
        label={busy ? t("sd.attachments.adding") : t("sd.attachments.drop")}
        hint={t("sd.attachments.dropHint")}
        onClick={() => void chooseFiles({ multiple: true }).then(upload)}
        onDropFiles={(files) => void upload(files)}
        disabled={busy}
      />
      {error && <p className="text-xs text-destructive">{t("sd.attachments.errorDesc")}</p>}
      {store.attachments.length === 0 ? (
        <p className="py-2 text-center text-xs text-muted-foreground">{t("sd.attachments.empty")}</p>
      ) : (
        <TooltipProvider>
        <ul className="max-h-72 space-y-2 overflow-y-auto" aria-label={t("sd.attachments.title")}>
          {store.attachments.map((a) => (
            <li key={a.id} className="flex items-center gap-3 rounded-lg border px-3 py-2">
              <AttachmentThumb attachment={a} url={store.urlFor(a.fileName)} />
              <div className="min-w-0 flex-1">
                <TruncatedText text={a.fileName} className="text-sm" />
                <p className="text-xs text-muted-foreground">{formatFileSize(a.size, locale)}</p>
              </div>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label={`${t("sd.attachments.copyMarkdown")}${t("sd.report.colon")}${a.fileName}`} onClick={() => copy(a)}>
                    {copied === a.id ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{t("sd.attachments.copyMarkdown")}</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="text-muted-foreground hover:text-destructive"
                    aria-label={`${t("sd.attachments.delete")}${t("sd.report.colon")}${a.fileName}`}
                    onClick={() => confirmDelete(a.fileName, () => store.remove(a.id))}
                  >
                    <Trash2 size={14} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{t("sd.attachments.delete")}</TooltipContent>
              </Tooltip>
            </li>
          ))}
        </ul>
        </TooltipProvider>
      )}
    </DialogShell>
  );
}
