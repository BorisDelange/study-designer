import { useState } from "react";
import { DialogShell } from "@/components/ui/dialog-shell";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  DATA_COLLECTION_KINDS,
  dataCollectionColumnLabel,
  defaultLabelKey,
  toSqlId,
  validateColumnName,
} from "@/lib/study-designer/data-collection";
import type { DataCollectionColumn, DataCollectionColumnKind } from "@/lib/study-designer/types";
import { cn } from "@/lib/utils";
import { FieldLabel } from "../../ui/FormField";

interface DataCollectionColumnDialogProps {
  open: boolean;
  /** The column to edit; a fresh empty one to add. */
  initial: DataCollectionColumn | null;
  isNew: boolean;
  /** Names already used by the other columns and the variables. */
  takenNames: readonly string[];
  onSave: (column: DataCollectionColumn) => void;
  onClose: () => void;
  t: (key: string) => string;
}

interface Draft {
  label: string;
  name: string;
  kind: DataCollectionColumnKind;
}

function toDraft(col: DataCollectionColumn | null, t: (key: string) => string): Draft | null {
  if (!col) return null;
  return { label: col.label.trim() || (col.builtIn ? dataCollectionColumnLabel(col, t) : ""), name: col.name, kind: col.kind };
}

/** A data collection column's label, name and content. */
export default function DataCollectionColumnDialog({ open, initial, isNew, takenNames, onSave, onClose, t }: DataCollectionColumnDialogProps) {
  const [seen, setSeen] = useState<DataCollectionColumn | null>(initial);
  const [draft, setDraft] = useState<Draft | null>(() => toDraft(initial, t));
  // The user typed a name: the label no longer fills it in.
  const [nameTouched, setNameTouched] = useState(!isNew);
  // Another column to edit replaces the draft (React's "adjust state on prop change").
  if (initial !== seen) {
    setSeen(initial);
    setDraft(toDraft(initial, t));
    setNameTouched(!isNew);
  }
  if (!initial || !draft) return null;

  const original = toDraft(initial, t)!;
  const unchanged = draft.label.trim() === original.label.trim() && draft.name.trim() === original.name.trim() && draft.kind === original.kind;
  const nameError = validateColumnName(draft.name, takenNames);
  // An empty name on a new column is not an error yet: nothing was typed.
  const shownError = nameError && !(nameError === "empty" && !nameTouched && !draft.label.trim()) ? nameError : null;

  function save() {
    const label = draft!.label.trim();
    // A built-in column whose label was left as proposed keeps following the interface's language.
    const keepDefault = !!initial!.builtIn && (!label || label === t(defaultLabelKey(initial!.builtIn)));
    onSave({ ...initial!, label: keepDefault ? "" : label, name: draft!.name.trim(), kind: draft!.kind });
  }

  return (
    <DialogShell
      open={open}
      onOpenChange={(o) => { if (!o) onClose(); }}
      kind="form"
      title={isNew ? t("sd.dataCollection.addColumn") : t("sd.dataCollection.editColumn")}
      onConfirm={save}
      confirmLabel={isNew ? t("sd.add") : undefined}
      confirmDisabled={(!isNew && unchanged) || nameError !== null}
      dirtyTracked
    >
      <div className="space-y-2">
        <FieldLabel label={t("sd.dataCollection.columnLabel")} info={t("sd.dataCollection.columnLabelInfo")} htmlFor="dc-column-label" />
        <Input
          id="dc-column-label"
          // Focus the field, not the info button before it, whose tooltip would open.
          autoFocus
          value={draft.label}
          onChange={(e) => {
            const label = e.target.value;
            setDraft((d) => (d ? { ...d, label, name: nameTouched ? d.name : toSqlId(label) } : d));
          }}
        />
      </div>
      <div className="space-y-2">
        <FieldLabel label={t("sd.dataCollection.columnName")} info={t("sd.dataCollection.columnNameInfo")} htmlFor="dc-column-name" />
        <Input
          id="dc-column-name"
          value={draft.name}
          onChange={(e) => {
            const name = e.target.value;
            setNameTouched(true);
            setDraft((d) => (d ? { ...d, name } : d));
          }}
          aria-invalid={shownError ? true : undefined}
          aria-describedby={shownError ? "dc-column-name-error" : undefined}
          className={cn("font-mono", shownError && "border-destructive")}
        />
        {shownError && (
          <p id="dc-column-name-error" className="text-xs text-destructive">
            {t(`sd.dataCollection.nameError.${shownError}`)}
          </p>
        )}
      </div>
      <div className="space-y-2">
        <FieldLabel label={t("sd.dataCollection.columnKind")} info={t("sd.dataCollection.columnKindInfo")} htmlFor="dc-column-kind" />
        <Select value={draft.kind} onValueChange={(v) => setDraft((d) => (d ? { ...d, kind: v as DataCollectionColumnKind } : d))}>
          <SelectTrigger id="dc-column-kind" className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>
            {DATA_COLLECTION_KINDS.map((k) => (
              <SelectItem key={k} value={k}>{t(`sd.dataCollection.kind.${k}`)}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </DialogShell>
  );
}
