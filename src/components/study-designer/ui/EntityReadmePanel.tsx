import { useEffect, useState } from "react";
import { Check, Paperclip, Pencil, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ReferenceItem } from "@/lib/study-designer/types";
import { useAttachments } from "../context/AttachmentsContext";
import { useLabels } from "../context/StudyDesignerContext";
import { AttachmentsManagerDialog } from "./AttachmentsManagerDialog";
import { MarkdownEditor, MarkdownPreview } from "./MarkdownEditor";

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
  value: string;
  onSave: (value: string) => void;
  placeholder?: string;
  /** Shown read when there is no README yet. */
  emptyText: string;
  references?: ReferenceItem[];
  editable?: boolean;
  className?: string;
}) {
  const t = useLabels();
  const attachments = useAttachments();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [attachOpen, setAttachOpen] = useState(false);
  const changed = draft !== value;

  const save = () => {
    if (changed) onSave(draft);
    setEditing(false);
  };
  const cancel = () => {
    setDraft(value);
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
                setDraft(value);
                setEditing(true);
              }}
            />
          )
        )}
      </div>
      <div className={cn("flex min-h-0 flex-1 flex-col rounded-xl border bg-card shadow-sm", !editing && "overflow-y-auto")}>
        {editing ? (
          <MarkdownEditor label={t("sd.summary.tabReadme")} hideLabel value={draft} onChange={setDraft} placeholder={placeholder} references={references} fill split className="flex-1 [&>div]:rounded-xl [&>div]:border-0" />
        ) : value.trim() ? (
          <MarkdownPreview content={value} className="px-6 py-5" />
        ) : (
          <p className="p-6 text-sm text-muted-foreground">{emptyText}</p>
        )}
      </div>
      <AttachmentsManagerDialog open={attachOpen} onOpenChange={setAttachOpen} />
    </section>
  );
}
