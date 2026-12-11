import { useEffect, useState } from "react";
import { AlertTriangle, Info } from "lucide-react";
import { DialogShell } from "@/components/ui/dialog-shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { sameMapping, type DataModelRef } from "@/lib/study-designer/data-model-library";
import type { SchemaMapping } from "@/lib/study-designer/types";
import SchemaMappingEditor from "../schema/SchemaMappingEditor";

export interface DataModelDraft {
  label: string;
  description: string;
  mapping: SchemaMapping;
}

interface DataModelEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** `create` picks a model to start from; `view` shows a built-in model, read-only. */
  mode: "create" | "edit" | "view";
  initial: DataModelDraft;
  /** For `create`: the models to start from, the first one preselected. */
  starts?: DataModelRef[];
  /** A model from Linkr whose mapping holds parts Study Designer does not show. */
  linkrPartial?: boolean;
  onSave: (draft: DataModelDraft) => void;
  t: (key: string) => string;
}

/** Creates, edits or shows a data model: its name, its description and its mapping. */
export default function DataModelEditDialog({ open, onOpenChange, mode, initial, starts = [], linkrPartial, onSave, t }: DataModelEditDialogProps) {
  const [draft, setDraft] = useState<DataModelDraft>(initial);
  const [startId, setStartId] = useState(starts[0]?.id ?? "");
  const readOnly = mode === "view";

  useEffect(() => {
    if (!open) return;
    setDraft(initial);
    setStartId(starts[0]?.id ?? "");
    // Reset each time the dialog opens, on the model it opens.
  }, [open]);

  const dirty =
    draft.label.trim() !== initial.label.trim()
    || draft.description.trim() !== initial.description.trim()
    || !sameMapping(draft.mapping, initial.mapping);

  function start(id: string) {
    setStartId(id);
    const from = starts.find((s) => s.id === id);
    if (from) setDraft((d) => ({ ...d, mapping: structuredClone(from.mapping) }));
  }

  const title = mode === "create" ? t("sd.dataModels.createTitle") : mode === "edit" ? t("sd.dataModels.editTitle") : initial.label;

  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      kind="workbench"
      title={title}
      onConfirm={readOnly ? undefined : () => { onSave(draft); onOpenChange(false); }}
      confirmLabel={t(mode === "create" ? "sd.dataModels.create" : "sd.dialog.save")}
      confirmDisabled={!draft.label.trim() || (mode === "edit" && !dirty)}
      dirtyTracked={mode === "edit"}
      cancelLabel={t(readOnly ? "sd.dialog.close" : "sd.dialog.cancel")}
    >
      <div className="space-y-4 pr-1">
        {readOnly ? (
          <div className="flex items-start gap-2 rounded-md border bg-muted/40 p-3 text-sm text-muted-foreground">
            <Info size={16} className="mt-0.5 shrink-0" />
            <p>{t("sd.dataModels.builtInReadOnly")}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="sd-data-model-name">{t("sd.dataModels.name")}</Label>
              <Input
                id="sd-data-model-name"
                autoFocus
                value={draft.label}
                placeholder={t("sd.dataModels.namePlaceholder")}
                onChange={(e) => setDraft((d) => ({ ...d, label: e.target.value }))}
              />
            </div>
            {mode === "create" && starts.length > 0 && (
              <div className="space-y-2">
                <Label htmlFor="sd-data-model-start">{t("sd.dataModels.startFrom")}</Label>
                <Select value={startId} onValueChange={start}>
                  <SelectTrigger id="sd-data-model-start" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {starts.map((s) => <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="sd-data-model-description">{t("sd.schema.presetDescription")}</Label>
              <Textarea
                id="sd-data-model-description"
                rows={2}
                value={draft.description}
                onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
              />
            </div>
          </div>
        )}

        {linkrPartial && !readOnly && (
          <div role="note" className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/5 p-3 text-sm">
            <AlertTriangle size={16} className="mt-0.5 shrink-0 text-warning" />
            <p>{t("sd.dataModels.linkrPartial")}</p>
          </div>
        )}

        <SchemaMappingEditor value={draft.mapping} onChange={readOnly ? undefined : (mapping) => setDraft((d) => ({ ...d, mapping }))} t={t} />
      </div>
    </DialogShell>
  );
}
