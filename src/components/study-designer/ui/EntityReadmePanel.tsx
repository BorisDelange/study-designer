import { useEffect, useState } from "react";
import { Check, Paperclip, Pencil, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ReferenceItem } from "@/lib/study-designer/types";
import { asLabelLanguage } from "@/lib/study-designer/localized-labels";
import { readmeShownLanguage, readmeText, withReadme, type Readme } from "@/lib/study-designer/readme";
import { useAttachments } from "../context/AttachmentsContext";
import { useLabels, useLocale } from "../context/StudyDesignerContext";
import { AttachmentsManagerDialog } from "./AttachmentsManagerDialog";
import { JUSTIFIED_TEXT, MarkdownEditor, MarkdownPreview } from "./MarkdownEditor";

/** A small ghost button of the panel's bar, as Linkr's README tab has them. */
export function PanelButton({ icon, label, onClick, disabled, primary }: { icon: React.ReactNode; label: string; onClick: () => void; disabled?: boolean; primary?: boolean }) {
  return (
    <Button variant={primary ? "default" : "ghost"} size="sm" className="h-7 gap-1 px-2 text-xs" onClick={onClick} disabled={disabled}>
      {icon}
      {label}
    </Button>
  );
}

/**
 * An entity's README, as Linkr's README tab: the whole page, read by default (the Markdown
 * rendered in one card); at the top right *Attachments* (when the entity holds files) and
 * *Edit*. Editing, the text and its rendering side by side, *Cancel* and *Save* (or Cmd/Ctrl+S);
 * nothing is kept until saved. Used by protocols, templates and cost tables.
 *
 * The README is in each language, as Linkr's (`readme.ts`): the page shows the app's, else the
 * other one, saying so; editing writes the app's language only, from the text shown.
 */
export function EntityReadmePanel({
  value,
  onSave,
  placeholder,
  emptyText,
  references,
  editable = true,
  className,
}: {
  value: Readme | undefined;
  onSave: (value: Readme | undefined) => void;
  placeholder?: string;
  /** Shown read when there is no README yet. */
  emptyText: string;
  references?: ReferenceItem[];
  editable?: boolean;
  className?: string;
}) {
  const t = useLabels();
  const locale = useLocale();
  const attachments = useAttachments();
  const shown = readmeText(value, locale);
  const fallback = readmeShownLanguage(value, locale) !== undefined && readmeShownLanguage(value, locale) !== asLabelLanguage(locale);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(shown);
  const [attachOpen, setAttachOpen] = useState(false);
  // Shown from the other language, the text is this language's once saved, even unchanged.
  const changed = draft !== shown || (fallback && !!draft.trim());

  const save = () => {
    if (changed) onSave(withReadme(value, locale, draft));
    setEditing(false);
  };
  const cancel = () => {
    setDraft(shown);
    setEditing(false);
  };

  useEffect(() => {
    if (!editing) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        save();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <section aria-label={t("sd.summary.tabReadme")} className={cn("flex min-h-[28rem] flex-1 flex-col gap-2", className)}>
      <div className="flex items-center justify-end gap-1">
        {(editing || fallback) && <p className="mr-auto text-xs text-muted-foreground">{editing ? t("sd.readme.writingLanguage") : t("sd.readme.otherLanguage")}</p>}
        {attachments && <PanelButton icon={<Paperclip size={12} />} label={t("sd.attachments.title")} onClick={() => setAttachOpen(true)} disabled={!editable} />}
        {editing ? (
          <>
            <PanelButton icon={<X size={12} />} label={t("sd.dialog.cancel")} onClick={cancel} />
            <PanelButton icon={<Check size={12} />} label={t("sd.readme.save")} onClick={save} disabled={!changed} primary />
          </>
        ) : (
          editable && (
            <PanelButton
              icon={<Pencil size={12} />}
              label={t("sd.readme.edit")}
              onClick={() => {
                setDraft(shown);
                setEditing(true);
              }}
            />
          )
        )}
      </div>
      <div className={cn("flex min-h-0 flex-1 flex-col rounded-xl border bg-card shadow-sm", !editing && "overflow-y-auto")}>
        {editing ? (
          <MarkdownEditor label={t("sd.summary.tabReadme")} hideLabel value={draft} onChange={setDraft} placeholder={placeholder} references={references} fill split previewClassName={JUSTIFIED_TEXT} className="flex-1 [&>div]:rounded-xl [&>div]:border-0" />
        ) : shown.trim() ? (
          <MarkdownPreview content={shown} className={cn("px-6 py-5", JUSTIFIED_TEXT)} />
        ) : (
          <p className="p-6 text-sm text-muted-foreground">{emptyText}</p>
        )}
      </div>
      <AttachmentsManagerDialog open={attachOpen} onOpenChange={setAttachOpen} />
    </section>
  );
}
