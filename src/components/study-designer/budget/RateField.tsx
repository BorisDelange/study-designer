import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { formatRate, parseRate, rateInput } from "@/lib/study-designer/cost-references";

/**
 * A rule's rate typed by the protocol, as a percentage, kept on blur or Enter. A rate above the
 * rule's cap is held at the cap, and the field says so; one that is not a percentage goes back.
 */
export default function RateField({ value, max, onChange, label, heldText, locale }: { value: number; max?: number; onChange: (bp: number) => void; label: string; heldText: string; locale: string }) {
  const [draft, setDraft] = useState(rateInput(value, locale));
  const [held, setHeld] = useState(false);
  useEffect(() => setDraft(rateInput(value, locale)), [value, locale]);
  const commit = () => {
    const bp = parseRate(draft);
    if (bp === null) return setDraft(rateInput(value, locale));
    const over = max !== undefined && bp > max;
    const kept = over ? max : bp;
    setHeld(over);
    onChange(kept);
    setDraft(rateInput(kept, locale));
  };
  return (
    <span className="flex flex-col items-end">
      <span className="flex items-center gap-1">
        <Input
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            setHeld(false);
          }}
          onBlur={commit}
          onKeyDown={(e) => e.key === "Enter" && commit()}
          aria-label={label}
          aria-invalid={parseRate(draft) === null || undefined}
          inputMode="decimal"
          className="h-7 w-16 text-right tabular-nums"
        />
        <span className="text-xs text-muted-foreground">%</span>
        {max !== undefined && <span className="text-[10px] text-muted-foreground">≤ {formatRate(max, locale)}</span>}
      </span>
      <span role="status" className="text-[10px] text-amber-700 dark:text-amber-400">
        {held && max !== undefined ? heldText.replace("{max}", formatRate(max, locale)) : null}
      </span>
    </span>
  );
}
