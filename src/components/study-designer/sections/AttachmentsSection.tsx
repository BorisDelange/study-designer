import { useState } from "react";
import { Check, Copy, Download, Loader2, Paperclip, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import { FileDropZone } from "@/components/ui/file-drop-zone";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { ErrorDialog } from "@/components/ui/error-dialog";
import { attachmentMarkdown, attachmentUsage, formatFileSize, opensInBrowser } from "@/lib/study-designer/attachments";
import { asLabelLanguage, labelInLanguage, localizedLabel, withLabel } from "@/lib/study-designer/localized-labels";
import { fieldsPage, pageHolding, protocolTemplate, templateSection } from "@/lib/study-designer/protocol-template";
import { isBuiltinSectionId } from "@/lib/study-designer/sections-config";
import type { ProtocolAttachment } from "@/lib/study-designer/types";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { useAttachments } from "../context/AttachmentsContext";
import { AttachmentThumb, chooseFiles } from "../attachments/AttachmentParts";
import { SectionHeader } from "../ui/SectionHeader";
import { useConfirmDelete } from "../ui/useConfirmDelete";
import { copyText } from "@/lib/clipboard";

/**
 * The protocol's attached files (a figure, an approval letter, a data dictionary…): add
 * them by dropping or choosing, describe them, open or download them, copy the Markdown
 * that shows one in a text. The Markdown editor's paperclip adds them too.
 */
export default function AttachmentsSection() {
  const { activeProject, state, dispatch, t, locale } = useStudyDesigner();
  const store = useAttachments();
  const { confirmDelete, dialog: confirmDialog } = useConfirmDelete(t);
  // Descriptions are written in the page's language (Linkr's rule).
  const lang = asLabelLanguage(locale);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  if (!activeProject || !store) return null;
  const editable = state.editMode;
  const { attachments } = store;

  async function upload(files: File[]) {
    if (!files.length || !store) return;
    setBusy(true);
    try {
      await store.add(files);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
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

  const template = protocolTemplate(activeProject);
  // The page of the protocol's template that shows a use (an app section's text, or one of its own pages), if any.
  const usagePage = (id: string) => (isBuiltinSectionId(id) && pageHolding(template, { section: id })) || fieldsPage(template, id)?.id;

  const iconButton = (label: string, icon: React.ReactNode, onClick: () => void, className?: string) => (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon-xs" aria-label={label} onClick={onClick} className={className}>
          {icon}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );

  return (
    <TooltipProvider delayDuration={300}>
      <div className="space-y-6">
        <SectionHeader title={t("sd.attachments.title")} description={t("sd.attachments.desc")} />

        {editable && (
          <FileDropZone
            icon={busy ? <Loader2 size={20} className="animate-spin text-muted-foreground" /> : <Upload size={20} className="text-muted-foreground" />}
            label={busy ? t("sd.attachments.adding") : t("sd.attachments.drop")}
            hint={t("sd.attachments.dropHint")}
            onClick={() => void chooseFiles().then(upload)}
            onDropFiles={(files) => void upload(files)}
            disabled={busy}
          />
        )}

        {attachments.length === 0 ? (
          <EmptyState icon={Paperclip} title={t("sd.attachments.empty")} description={t("sd.attachments.emptyDesc")} />
        ) : (
          <div className="rounded-lg border border-border bg-card">
            <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-2">
              <span className="text-xs text-muted-foreground">
                {t("sd.attachments.count").replace("{n}", String(attachments.length))}
              </span>
            </div>
            <ul aria-label={t("sd.attachments.title")} className="divide-y divide-border">
              {attachments.map((a) => {
                const url = store.urlFor(a.fileName);
                const usage = attachmentUsage(activeProject, a.fileName);
                const description = localizedLabel(a, "description", locale);
                return (
                  <li key={a.id} className="flex items-start gap-3 px-4 py-3">
                    <AttachmentThumb attachment={a} url={url} className="size-12" />
                    <div className="min-w-0 flex-1 space-y-1">
                      {url ? (
                        <a
                          href={url}
                          {...(opensInBrowser(a) ? { target: "_blank", rel: "noopener noreferrer", "data-no-external-icon": "" } : { download: a.fileName })}
                          className="block truncate text-sm font-medium text-foreground hover:underline"
                        >
                          {a.fileName}
                        </a>
                      ) : (
                        <p className="truncate text-sm font-medium text-foreground">{a.fileName}</p>
                      )}
                      <p className="text-xs text-muted-foreground">
                        {formatFileSize(a.size, locale)} · {new Date(a.createdAt).toLocaleDateString(locale === "en" ? "en-GB" : "fr-FR")}
                      </p>
                      {usage.length > 0 && (
                        <p className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                          {t("sd.attachments.usedIn")}
                          {[...new Set(usage.map(usagePage))].map((page) => {
                            const label = page && templateSection(template, page, t, locale)?.label;
                            return label ? (
                              <button
                                key={page}
                                type="button"
                                onClick={() => dispatch({ type: "SET_ACTIVE_SECTION", sectionId: page })}
                                className="rounded-full bg-muted px-2 py-0.5 text-[10px] text-foreground hover:bg-accent"
                              >
                                {label}
                              </button>
                            ) : null;
                          })}
                        </p>
                      )}
                      {editable ? (
                        <Input
                          value={labelInLanguage(a, "description", lang)}
                          onChange={(e) => store.update(withLabel(a, "description", lang, e.target.value))}
                          placeholder={t("sd.attachments.descriptionPlaceholder")}
                          aria-label={`${t("sd.attachments.description")} ${a.fileName}`}
                          className="mt-1"
                        />
                      ) : (
                        description && <p className="text-sm text-foreground/90">{description}</p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      {iconButton(
                        copied === a.id ? t("sd.attachments.copied") : t("sd.attachments.copyMarkdown"),
                        copied === a.id ? <Check size={14} /> : <Copy size={14} />,
                        () => copy(a),
                      )}
                      {url &&
                        iconButton(t("sd.attachments.download"), <Download size={14} />, () => {
                          const link = document.createElement("a");
                          link.href = url;
                          link.download = a.fileName;
                          link.click();
                        })}
                      {editable &&
                        iconButton(
                          t("sd.attachments.delete"),
                          <Trash2 size={14} />,
                          () => confirmDelete(usage.length ? `${a.fileName} (${t("sd.attachments.stillUsed")})` : a.fileName, () => store.remove(a.id)),
                          "text-muted-foreground hover:text-destructive",
                        )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        {confirmDialog}
        <ErrorDialog
          open={error !== null}
          onClose={() => setError(null)}
          title={t("sd.attachments.errorTitle")}
          message={t("sd.attachments.errorDesc")}
          detail={error ?? undefined}
        />
      </div>
    </TooltipProvider>
  );
}
