import { useId } from "react";
import { Minus, Plus } from "lucide-react";
import { Input } from "@/components/ui/input";
import { FieldLabel } from "./FormField";
import { shiftIsoDate, type DateUnit } from "@/lib/study-designer/date-shift";
import { cn } from "@/lib/utils";

const UNITS: DateUnit[] = ["day", "month", "year"];

/**
 * A date with − / + buttons by day, month and year under it: moving a phase by a month is a
 * click, not a trip through the calendar. Read-only, it shows the date as text.
 */
export function DateStepField({
  label,
  value,
  onChange,
  readOnly,
  t,
  locale,
  className,
  info,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  readOnly?: boolean;
  t: (key: string) => string;
  locale: string;
  className?: string;
  /** What the date marks, in a tooltip beside its label. */
  info?: string;
}) {
  const id = useId();

  if (readOnly) {
    const d = value ? new Date(`${value}T12:00:00`) : null;
    const text = d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" }) : "—";
    return (
      <div className={cn("space-y-1.5", className)}>
        <FieldLabel label={label} info={info} />
        <p className="text-sm text-foreground">{text}</p>
      </div>
    );
  }

  return (
    <div className={cn("space-y-1.5", className)}>
      <FieldLabel label={label} info={info} htmlFor={id} />
      <Input id={id} type="date" value={value} onChange={(e) => onChange(e.target.value)} />
      <div className="flex flex-wrap gap-1" role="group" aria-label={label}>
        {UNITS.map((unit) => (
          <div key={unit} className="flex h-6 items-center rounded-md border bg-background text-xs text-muted-foreground">
            <button
              type="button"
              onClick={() => onChange(shiftIsoDate(value, unit, -1))}
              aria-label={`${t(`sd.date.minus.${unit}`)} (${label})`}
              title={t(`sd.date.minus.${unit}`)}
              className="flex h-full items-center rounded-l-md px-1 hover:bg-accent hover:text-foreground"
            >
              <Minus size={11} />
            </button>
            <span className="min-w-6 px-0.5 text-center font-medium">{t(`sd.date.unit.${unit}`)}</span>
            <button
              type="button"
              onClick={() => onChange(shiftIsoDate(value, unit, 1))}
              aria-label={`${t(`sd.date.plus.${unit}`)} (${label})`}
              title={t(`sd.date.plus.${unit}`)}
              className="flex h-full items-center rounded-r-md px-1 hover:bg-accent hover:text-foreground"
            >
              <Plus size={11} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
