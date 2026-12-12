import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { amountInput, parseAmount, parseRate, rateInput } from "@/lib/study-designer/cost-references";
import { localizedText, type LocalizedText } from "@/lib/study-designer/protocol-template";
import { withText } from "@/lib/study-designer/template-edit";

/**
 * A number typed as text and committed when it reads as one (on blur or Enter): the draft is
 * kept while typing ("12,", "1 2"), an unreadable one goes back to the stored value, an empty one
 * clears it.
 */
function DraftInput({
  stored,
  format,
  parse,
  onCommit,
  ariaLabel,
  placeholder,
  className,
  inputMode = "decimal",
}: {
  stored: number | undefined;
  format: (v: number | undefined) => string;
  parse: (text: string) => number | null;
  onCommit: (v: number | undefined) => void;
  ariaLabel: string;
  placeholder?: string;
  className?: string;
  inputMode?: "decimal" | "numeric";
}) {
  const [draft, setDraft] = useState(format(stored));
  useEffect(() => setDraft(format(stored)), [stored]); // eslint-disable-line react-hooks/exhaustive-deps

  function commit() {
    if (!draft.trim()) {
      if (stored !== undefined) onCommit(undefined);
      return;
    }
    const v = parse(draft);
    if (v === null) setDraft(format(stored));
    else if (v !== stored) onCommit(v);
    else setDraft(format(stored));
  }

  return (
    <Input
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
      }}
      inputMode={inputMode}
      aria-label={ariaLabel}
      placeholder={placeholder}
      className={cn("h-8 text-right tabular-nums", className)}
    />
  );
}

/** An amount in cents, typed in the page's way ("1234,56" or "1234.56"). */
export function AmountInput({ value, onChange, locale, ariaLabel, className }: { value: number | undefined; onChange: (cents: number | undefined) => void; locale: string; ariaLabel: string; className?: string }) {
  return <DraftInput stored={value} format={(v) => amountInput(v, locale)} parse={parseAmount} onCommit={onChange} ariaLabel={ariaLabel} className={className} />;
}

/** A percentage, stored in basis points. */
export function RateInput({ value, onChange, locale, ariaLabel, className }: { value: number | undefined; onChange: (bp: number | undefined) => void; locale: string; ariaLabel: string; className?: string }) {
  return <DraftInput stored={value} format={(v) => rateInput(v, locale)} parse={parseRate} onCommit={onChange} ariaLabel={ariaLabel} placeholder="%" className={className} />;
}

/** A whole number (an index). */
export function IntegerInput({ value, onChange, ariaLabel, className }: { value: number | undefined; onChange: (v: number | undefined) => void; ariaLabel: string; className?: string }) {
  return (
    <DraftInput
      stored={value}
      format={(v) => (v === undefined ? "" : String(v))}
      parse={(text) => (/^\d+$/.test(text.trim()) ? Number(text.trim()) : null)}
      onCommit={onChange}
      ariaLabel={ariaLabel}
      inputMode="numeric"
      className={className}
    />
  );
}

/** A text written in each language, edited in the page's; the other language's as its placeholder. */
export function LocalizedInput({ value, onChange, lang, ariaLabel, placeholder, className }: { value: LocalizedText; onChange: (v: LocalizedText) => void; lang: "fr" | "en"; ariaLabel: string; placeholder?: string; className?: string }) {
  const other = localizedText(value, lang === "fr" ? "en" : "fr");
  return (
    <Input
      value={value[lang] ?? ""}
      onChange={(e) => onChange(withText(value, lang, e.target.value))}
      aria-label={ariaLabel}
      placeholder={(value[lang] ? "" : other) || placeholder}
      className={cn("h-8", className)}
    />
  );
}

/** A plain text cell. */
export function TextInput({ value, onChange, ariaLabel, className, placeholder }: { value: string | undefined; onChange: (v: string | undefined) => void; ariaLabel: string; className?: string; placeholder?: string }) {
  return <Input value={value ?? ""} onChange={(e) => onChange(e.target.value || undefined)} aria-label={ariaLabel} placeholder={placeholder} className={cn("h-8", className)} />;
}
