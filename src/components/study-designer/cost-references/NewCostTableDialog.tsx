import { useEffect, useId, useState } from "react";
import { DialogShell } from "@/components/ui/dialog-shell";
import { Input } from "@/components/ui/input";
import { CURRENCIES, type Currency } from "@/lib/study-designer/cost-references";
import { FieldLabel } from "../ui/FormField";

/** A new table: its name and currency. What it holds (salary grid, unit costs, rates) is added on its page. */
export default function NewCostTableDialog({ open, onOpenChange, onCreate, t }: { open: boolean; onOpenChange: (open: boolean) => void; onCreate: (name: string, currency: Currency) => void; t: (key: string) => string }) {
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState<Currency>("EUR");
  const nameId = useId();
  const currencyId = useId();
  useEffect(() => {
    if (!open) return;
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
        onCreate(name.trim(), currency);
        onOpenChange(false);
      }}
    >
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
