import { useEffect, useState } from "react";
import { DialogShell } from "@/components/ui/dialog-shell";
import { EntityDialogTabs } from "@/components/ui/entity-dialog-tabs";
import { newCostTable, type CostTable } from "@/lib/study-designer/cost-references";
import type { Organization } from "@/lib/study-designer/organization-library";
import CostInfoPanel from "./CostInfoPanel";

/**
 * A cost table created or edited as Linkr's entities are, in a dialog with General (its name,
 * currency, description, organisation), Sources (the documents its figures come from) and
 * Metadata (its version and validity). A new one is filled in the same dialog; what it holds is
 * added on its page. Nothing kept until *Create* or *Save*.
 */
export default function CostTableDialog({
  table,
  open,
  onOpenChange,
  onSave,
  organizations,
  t,
  locale,
}: {
  /** The table edited; null creates one. */
  table: CostTable | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (table: CostTable) => void;
  organizations: Organization[];
  t: (key: string) => string;
  locale: string;
}) {
  const [draft, setDraft] = useState<CostTable | null>(null);

  useEffect(() => {
    if (!open) return;
    setDraft(table ? structuredClone(table) : newCostTable({}, "EUR").table);
    // Only when it opens: a change under an open dialog must not reset what is typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const named = !!draft && Object.values(draft.name).some((v) => v?.trim());
  const unchanged = !!table && !!draft && JSON.stringify(draft) === JSON.stringify(table);
  const part = (p: "general" | "metadata" | "sources") => draft && <CostInfoPanel table={draft} onChange={setDraft} organizations={organizations} t={t} locale={locale} part={p} />;

  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      kind="settings"
      className="sm:max-w-xl"
      title={t(table ? "sd.cost.editTitle" : "sd.cost.newTitle")}
      confirmLabel={table ? undefined : t("sd.cost.create")}
      confirmDisabled={!named || unchanged}
      dirtyTracked={!!table}
      onConfirm={() => {
        if (!draft || !named) return;
        onSave(draft);
        onOpenChange(false);
      }}
    >
      <EntityDialogTabs generalIncomplete={!named} general={part("general")} extraTabs={[{ value: "sources", label: t("sd.cost.sources"), content: part("sources") }]} metadata={part("metadata")} />
    </DialogShell>
  );
}
