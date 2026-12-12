import { useEffect, useId, useState } from "react";
import { DialogShell } from "@/components/ui/dialog-shell";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { COST_KINDS, CURRENCIES, type CostKind, type Currency } from "@/lib/study-designer/cost-references";
import { FieldLabel } from "../ui/FormField";
import { COST_KIND_LOOK } from "./cost-kinds";

/** A new table: its kind (a salary grid, unit costs or rates), its name, its currency. */
export default function NewCostTableDialog({ open, onOpenChange, onCreate, t }: { open: boolean; onOpenChange: (open: boolean) => void; onCreate: (kind: CostKind, name: string, currency: Currency) => void; t: (key: string) => string }) {
  const [kind, setKind] = useState<CostKind>("salary");
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState<Currency>("EUR");
  const nameId = useId();
  const currencyId = useId();
  useEffect(() => {
    if (!open) return;
    setKind("salary");
    setName("");
    setCurrency("EUR");
  }, [open]);
  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      kind="settings"
      title={t("sd.cost.newTitle")}
      confirmLabel={t("sd.cost.create")}
      confirmDisabled={!name.trim()}
      onConfirm={() => {
        onCreate(kind, name.trim(), currency);
        onOpenChange(false);
      }}
    >
      <div role="radiogroup" aria-label={t("sd.cost.kind")} className="grid gap-2">
        {COST_KINDS.map((k) => {
          const look = COST_KIND_LOOK[k];
          const Icon = look.icon;
          const on = kind === k;
          return (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setKind(k)}
              className={cn("flex items-start gap-3 rounded-lg border p-3 text-left transition-colors hover:bg-accent", on && "border-primary ring-1 ring-primary")}
            >
              <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-md", look.tint)}>
                <Icon size={16} />
              </span>
              <span>
                <span className="block text-sm font-medium">{t(look.label)}</span>
                <span className="block text-xs text-muted-foreground">{t(look.desc)}</span>
              </span>
            </button>
          );
        })}
      </div>
      <div className="grid grid-cols-[1fr_9rem] gap-3">
        <div className="space-y-1.5">
          <FieldLabel label={t("sd.cost.name")} htmlFor={nameId} required />
          <Input id={nameId} value={name} onChange={(e) => setName(e.target.value)} placeholder={t("sd.cost.namePlaceholder")} />
        </div>
        <div className="space-y-1.5">
          <FieldLabel label={t("sd.cost.currency")} htmlFor={currencyId} />
          <select id={currencyId} value={currency} onChange={(e) => setCurrency(e.target.value as Currency)} className="h-9 w-full rounded-md border bg-transparent px-2 text-sm">
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {t(`sd.cost.currency.${c}`)}
              </option>
            ))}
          </select>
        </div>
      </div>
    </DialogShell>
  );
}
