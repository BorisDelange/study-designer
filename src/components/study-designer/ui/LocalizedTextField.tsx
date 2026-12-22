import { useEffect, useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { asLabelLanguage } from "@/lib/study-designer/localized-labels";
import type { LocalizedText } from "@/lib/study-designer/protocol-template";
import { FieldLabel } from "./FormField";

type T = (key: string) => string;

/**
 * A text written in French and English, edited in the page's language in one field (Linkr's rule,
 * docs/ui-patterns.md): the other language's text shows as the placeholder until this one is
 * written, and the label's info says so. `onChange` follows each key; `commitOnBlur` saves when
 * the field is left instead (Enter leaves it, Escape gives the saved text back). `required`: one
 * language at least stays written.
 */
export function LocalizedTextField<L extends LocalizedText>({
  label,
  text,
  locale,
  onChange,
  commitOnBlur,
  required,
  disabled,
  placeholder,
  hideLabel,
  t,
}: {
  label: string;
  text: L;
  locale: string;
  onChange: (text: L) => void;
  commitOnBlur?: boolean;
  required?: boolean;
  disabled?: boolean;
  /** Shown when neither language is written yet. */
  placeholder?: string;
  /** The label only for screen readers (a row that says what it is otherwise). */
  hideLabel?: boolean;
  t: T;
}) {
  const id = useId();
  const lang = asLabelLanguage(locale);
  const other = lang === "fr" ? "en" : "fr";
  const saved = text[lang] ?? "";
  const [draft, setDraft] = useState(saved);
  useEffect(() => setDraft(saved), [saved]);
  const hint = text[other] ?? "";
  const value = commitOnBlur ? draft : saved;
  const empty = !value.trim() && !hint.trim();
  const write = (v: string): L => ({ ...text, [lang]: v });
  return (
    <div className="space-y-1.5">
      {hideLabel ? (
        <label htmlFor={id} className="sr-only">
          {label}
        </label>
      ) : (
        <FieldLabel label={label} htmlFor={id} required={required} info={t("sd.labels.inPageLanguage")} />
      )}
      <Input
        id={id}
        value={value}
        disabled={disabled}
        placeholder={hint || placeholder}
        aria-invalid={(required && empty) || undefined}
        onChange={(e) => (commitOnBlur ? setDraft(e.target.value) : onChange(write(e.target.value)))}
        onBlur={() => {
          if (!commitOnBlur) return;
          if (required && empty) return;
          if (draft.trim() !== saved.trim()) onChange(write(draft.trim()));
        }}
        onKeyDown={(e) => {
          if (!commitOnBlur) return;
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          if (e.key === "Escape") setDraft(saved);
        }}
      />
      {required && empty ? (
        <p className="text-xs text-destructive">{t("sd.statuses.labelRequired")}</p>
      ) : (
        !value.trim() && hint.trim() && <p className="text-[11px] text-warning">{t("sd.ptpl.missingInLang")}</p>
      )}
    </div>
  );
}
