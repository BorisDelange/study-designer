import { useEffect, useState } from "react";
import { DialogShell } from "@/components/ui/dialog-shell";
import { parseProtocolTemplate } from "@/lib/study-designer/protocol-template";
import { CodeEditor } from "../ui/CodeEditor";
import { useWorkspace } from "./workspace-context";

/**
 * *Edit as JSON* (advanced): the template's draft as one JSON document, checked on saving by
 * the parser a file goes through; what it cannot read is dropped, and nothing at all when the
 * text is not a template.
 */
export default function EditJsonDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const ws = useWorkspace();
  const { template, t } = ws;
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const { id: _id, createdAt: _c, updatedAt: _u, createdBy: _b, createdByDetails: _d, ...editable } = template;
    setText(JSON.stringify(editable, null, 2));
    setError(null);
  }, [open, template]);

  function save() {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch (err) {
      setError(`${t("sd.ptpl.jsonInvalid")} ${err instanceof Error ? err.message : ""}`);
      return;
    }
    const read = parsed && typeof parsed === "object" ? parseProtocolTemplate({ ...(parsed as object), id: template.id, lineageId: template.lineageId }) : null;
    if (!read) {
      setError(t("sd.ptpl.jsonNotTemplate"));
      return;
    }
    ws.change({ ...read, id: template.id, lineageId: template.lineageId, createdAt: template.createdAt, createdBy: template.createdBy, createdByDetails: template.createdByDetails });
    onOpenChange(false);
  }

  return (
    <DialogShell open={open} onOpenChange={onOpenChange} kind="workbench" title={t("sd.ptpl.editJson")} description={t("sd.ptpl.editJsonDesc")} onConfirm={save} confirmLabel={t("sd.dialog.save")}>
      <div className="space-y-2">
        <CodeEditor label={t("sd.ptpl.editJson")} value={text} onChange={setText} className="h-[60vh]" />
        {error && (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        )}
      </div>
    </DialogShell>
  );
}
