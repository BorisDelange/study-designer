import { useEffect, useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { INPUT_CLASS } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { LocalizedText } from "@/lib/study-designer/protocol-template";
import {
  fieldText,
  fieldValueText,
  numberOutOfRange,
  readFieldValue,
  textCounter,
  type DateRange,
  type FieldValue,
  type FileRef,
  type PeopleEntry,
  type TableRow,
  type TemplateField,
} from "@/lib/study-designer/template-fields";
import type { ReferenceItem } from "@/lib/study-designer/types";
import { FieldLabel, FormDynamicList } from "../ui/FormField";
import { MarkdownEditor } from "../ui/MarkdownEditor";
import { EMPTY } from "./empty-value";
import FileField from "./FileField";
import PeopleField from "./PeopleField";
import TableField from "./TableField";

interface TemplateFieldInputProps {
  field: TemplateField;
  /** The protocol's value, as stored: read through the field's type. */
  raw: unknown;
  onChange: (value: FieldValue | undefined) => void;
  readOnly: boolean;
  t: (key: string) => string;
  locale: string;
  references?: ReferenceItem[];
  /** Editing, a long text grows to the height it is given (a page of texts). */
  fill?: boolean;
}

/**
 * One field of a template's own page: its editor in edit mode, its value in read mode. Labels,
 * help and placeholders come from the template, in the page's language.
 */
export function TemplateFieldInput({ field, raw, onChange, readOnly, t, locale, references, fill }: TemplateFieldInputProps) {
  const id = useId();
  const label = fieldText(field.label, locale);
  const info = fieldText(field.help, locale) || undefined;
  const placeholder = fieldText(field.placeholder, locale) || undefined;
  const value = readFieldValue(field, raw);
  const required = field.required && !readOnly;

  // The label points at the control by `id` only where one element is the control (not chips, a
  // table, a list of people or files: those are named by their own `aria-label`).
  const wrap = (body: React.ReactNode, foot?: React.ReactNode, labelsControl = true) => (
    <div className={cn("space-y-2", readOnly && "space-y-1.5")} data-field={field.id}>
      <FieldLabel label={label} info={info} htmlFor={labelsControl && !readOnly ? id : undefined} required={required} />
      {body}
      {foot}
    </div>
  );

  switch (field.type) {
    case "text": {
      const text = (value as string | undefined) ?? "";
      if (readOnly) return wrap(text.trim() ? <p className="text-sm whitespace-pre-wrap text-foreground">{text}</p> : EMPTY);
      const counter = textCounter(field, text);
      return wrap(
        <input
          id={id}
          value={text}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          aria-required={required || undefined}
          aria-invalid={counter?.over || undefined}
          className={cn(INPUT_CLASS, counter?.over && "border-destructive")}
        />,
        counter && <Counter {...counter} t={t} />,
      );
    }

    case "markdown": {
      const text = (value as string | undefined) ?? "";
      const counter = textCounter(field, text);
      return (
        <div className={cn("space-y-2", fill && "flex flex-1 flex-col")} data-field={field.id}>
          {!field.hideLabel && <FieldLabel label={label} info={info} required={required} />}
          <MarkdownEditor hideLabel label={label} value={text} onChange={(v) => onChange(v)} placeholder={placeholder} readOnly={readOnly} references={references} minRows={field.hideLabel ? 8 : 5} fill={fill} />
          {!readOnly && counter && <Counter {...counter} t={t} />}
        </div>
      );
    }

    case "number": {
      const n = value as number | undefined;
      if (readOnly) return wrap(n === undefined ? EMPTY : <p className="text-sm text-foreground">{fieldValueText(field, n, t, locale)}</p>);
      const out = numberOutOfRange(field, n);
      return wrap(
        <div className="flex items-center gap-2">
          <NumberInput id={id} value={n} onChange={onChange} placeholder={placeholder} required={required} invalid={!!out} step={field.decimals !== undefined ? 10 ** -field.decimals : "any"} />
          {field.unit && <span className="shrink-0 text-sm text-muted-foreground">{field.unit}</span>}
        </div>,
        out && (
          <p className="text-xs text-destructive">
            {out === "min" ? t("sd.fields.atLeast").replace("{n}", String(field.min)) : t("sd.fields.atMost").replace("{n}", String(field.max))}
          </p>
        ),
      );
    }

    case "date": {
      const date = (value as string | undefined) ?? "";
      if (readOnly) return wrap(date ? <p className="text-sm text-foreground">{fieldValueText(field, date, t, locale)}</p> : EMPTY);
      return wrap(<input id={id} type="date" value={date} onChange={(e) => onChange(e.target.value || undefined)} aria-required={required || undefined} className={INPUT_CLASS} />);
    }

    case "date-range": {
      const range = (value as DateRange | undefined) ?? { start: "", end: "" };
      if (readOnly) return wrap(range.start || range.end ? <p className="text-sm text-foreground">{fieldValueText(field, range, t, locale)}</p> : EMPTY);
      const set = (changes: Partial<DateRange>) => {
        const next = { ...range, ...changes };
        onChange(next.start || next.end ? next : undefined);
      };
      return wrap(
        <div className="flex flex-wrap items-center gap-2">
          <input id={id} type="date" value={range.start} onChange={(e) => set({ start: e.target.value })} aria-label={`${label} — ${t("sd.fields.from")}`} className={cn(INPUT_CLASS, "w-auto")} />
          <span className="text-sm text-muted-foreground">→</span>
          <input type="date" value={range.end} onChange={(e) => set({ end: e.target.value })} aria-label={`${label} — ${t("sd.fields.to")}`} className={cn(INPUT_CLASS, "w-auto")} />
        </div>,
      );
    }

    case "choice":
    case "multi-choice": {
      const multiple = field.type === "multi-choice";
      const picked = multiple ? ((value as string[] | undefined) ?? []) : value === undefined ? [] : [value as string];
      const options = field.options ?? [];
      if (readOnly) return wrap(picked.length ? <p className="text-sm text-foreground">{fieldValueText(field, value, t, locale)}</p> : EMPTY);
      const toggle = (optionId: string) => {
        if (!multiple) return onChange(picked[0] === optionId ? undefined : optionId);
        const next = picked.includes(optionId) ? picked.filter((x) => x !== optionId) : [...picked, optionId];
        onChange(options.map((o) => o.id).filter((x) => next.includes(x)));
      };
      // A drop-down list unless the template asks for chips.
      if (multiple && field.display !== "chips") {
        return wrap(<MultiChoiceSelect id={id} options={options} picked={picked} onToggle={toggle} placeholder={placeholder ?? t("sd.fields.choose")} locale={locale} />);
      }
      if (!multiple && field.display !== "chips") {
        return wrap(
          <select id={id} value={picked[0] ?? ""} onChange={(e) => onChange(e.target.value || undefined)} aria-required={required || undefined} className={INPUT_CLASS}>
            <option value="">{placeholder ?? t("sd.fields.choose")}</option>
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {fieldText(o.label, locale)}
              </option>
            ))}
          </select>,
        );
      }
      return wrap(
        <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
          {options.map((o) => (
            <Chip key={o.id} pressed={picked.includes(o.id)} onClick={() => toggle(o.id)}>
              {fieldText(o.label, locale)}
            </Chip>
          ))}
        </div>,
        undefined,
        false,
      );
    }

    case "yes-no": {
      const yes = value as boolean | undefined;
      if (readOnly) return wrap(yes === undefined ? EMPTY : <p className="text-sm text-foreground">{fieldValueText(field, yes, t, locale)}</p>);
      return wrap(
        <div role="group" aria-label={label} className="flex gap-1.5">
          <Chip pressed={yes === true} onClick={() => onChange(yes === true ? undefined : true)}>
            {t("sd.fields.yes")}
          </Chip>
          <Chip pressed={yes === false} onClick={() => onChange(yes === false ? undefined : false)}>
            {t("sd.fields.no")}
          </Chip>
        </div>,
        undefined,
        false,
      );
    }

    case "list":
      return (
        <div data-field={field.id}>
          <FormDynamicList
            label={label}
            info={info}
            items={(value as string[] | undefined) ?? []}
            onChange={(items) => onChange(items)}
            addLabel={t("sd.fields.addItem")}
            placeholder={placeholder}
            readOnly={readOnly}
          />
        </div>
      );

    case "people":
      return wrap(<PeopleField field={field} people={(value as PeopleEntry[] | undefined) ?? []} onChange={onChange} readOnly={readOnly} label={label} t={t} locale={locale} />, undefined, false);

    case "file":
      return wrap(<FileField field={field} files={(value as FileRef[] | undefined) ?? []} onChange={onChange} readOnly={readOnly} label={label} t={t} />, undefined, false);

    case "table":
      return wrap(<TableField field={field} rows={(value as TableRow[] | undefined) ?? []} onChange={onChange} readOnly={readOnly} label={label} t={t} locale={locale} />, undefined, false);
  }
}

/** Several choices from a drop-down list: a box naming those ticked, a menu of boxes to tick that stays open. */
function MultiChoiceSelect({ id, options, picked, onToggle, placeholder, locale }: { id: string; options: { id: string; label: LocalizedText }[]; picked: string[]; onToggle: (id: string) => void; placeholder: string; locale: string }) {
  const names = options.filter((o) => picked.includes(o.id)).map((o) => fieldText(o.label, locale));
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button id={id} type="button" className={cn(INPUT_CLASS, "flex items-center justify-between gap-2 text-left")}>
          <span className={cn("truncate", !names.length && "text-muted-foreground")}>{names.length ? names.join(", ") : placeholder}</span>
          <ChevronDown size={14} className="shrink-0 text-muted-foreground" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-[var(--radix-dropdown-menu-trigger-width)]">
        {options.map((o) => (
          <DropdownMenuCheckboxItem key={o.id} checked={picked.includes(o.id)} onCheckedChange={() => onToggle(o.id)} onSelect={(e) => e.preventDefault()}>
            {fieldText(o.label, locale)}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Chip({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
        pressed ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-foreground/80 hover:bg-accent",
      )}
    >
      {children}
    </button>
  );
}

function Counter({ count, max, unit, over, t }: { count: number; max: number; unit: "characters" | "words"; over: boolean; t: (key: string) => string }) {
  return (
    <p className={cn("text-right text-xs tabular-nums", over ? "text-destructive" : "text-muted-foreground")} aria-live="polite">
      {t(unit === "words" ? "sd.fields.countWords" : "sd.fields.countCharacters").replace("{count}", String(count)).replace("{max}", String(max))}
    </p>
  );
}

/** A number typed freely: empty is no value, a partial entry ("-", "1.") waits for the rest. */
function NumberInput({
  id,
  value,
  onChange,
  placeholder,
  required,
  invalid,
  step,
}: {
  id: string;
  value: number | undefined;
  onChange: (v: number | undefined) => void;
  placeholder?: string;
  required?: boolean;
  invalid: boolean;
  step: number | "any";
}) {
  const [raw, setRaw] = useState(value === undefined ? "" : String(value));
  useEffect(() => {
    // Kept as typed while it reads as the value ("1." for 1); an empty field is no value, never 0.
    setRaw((r) => ((r !== "" && Number(r) === value) || (r === "" && value === undefined) ? r : value === undefined ? "" : String(value)));
  }, [value]);
  return (
    <input
      id={id}
      type="number"
      inputMode="decimal"
      value={raw}
      step={step}
      placeholder={placeholder}
      aria-required={required || undefined}
      aria-invalid={invalid || undefined}
      onChange={(e) => {
        setRaw(e.target.value);
        if (e.target.value === "") onChange(undefined);
        else if (Number.isFinite(e.target.valueAsNumber)) onChange(e.target.valueAsNumber);
      }}
      className={cn(INPUT_CLASS, "max-w-48", invalid && "border-destructive")}
    />
  );
}
