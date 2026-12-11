import { useMemo, useState } from "react";
import { Calculator, ChevronDown, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  DEFAULT_VALUES,
  METHOD_FIELDS,
  METHOD_GROUPS,
  METHOD_KEYS,
  R2_SOURCE_FIELDS,
  anticipatedR2,
  computeSampleSize,
  fill,
  numberFormatter,
  sampleSizeReport,
  type Computation,
  type FieldKey,
  type FieldValues,
  type R2Source,
  type SampleSizeMethod,
} from "@/lib/study-designer/sample-size-methods";
import { CalculatorResult, ResultHeadline } from "./CalculatorResult";
import { FieldGroup, NumberField, ReferencesInfo, fieldGrid } from "./parts";

type Inputs = Record<FieldKey, string>;

const INITIAL_INPUTS = Object.fromEntries(Object.entries(DEFAULT_VALUES).map(([k, v]) => [k, String(v)])) as Inputs;
const R2_SOURCES: R2Source[] = ["nagelkerke", "cs", "lr"];

function parseInputs(inputs: Inputs): FieldValues {
  return Object.fromEntries(
    Object.entries(inputs).map(([k, v]) => [k, v.trim() === "" ? NaN : Number(v.replace(",", "."))]),
  ) as FieldValues;
}

function pageLocale(): string {
  return typeof document !== "undefined" && document.documentElement.lang ? document.documentElement.lang : "fr";
}

interface Calculation {
  method: SampleSizeMethod;
  source: R2Source;
  values: FieldValues;
  computation: Computation;
}

interface SampleSizeCalculatorProps {
  t: (key: string) => string;
  /** Appends the justification paragraph to the section's text. */
  onInsert: (markdown: string) => void;
}

export function SampleSizeCalculator({ t, onInsert }: SampleSizeCalculatorProps) {
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState<SampleSizeMethod>("prediction_binary");
  const [source, setSource] = useState<R2Source>("nagelkerke");
  const [inputs, setInputs] = useState<Inputs>(INITIAL_INPUTS);
  const [calculation, setCalculation] = useState<Calculation | null>(null);

  const locale = pageLocale();
  const fmt = useMemo(() => numberFormatter(locale), [locale]);
  const fields = METHOD_FIELDS[method];
  const values = parseInputs(inputs);
  const r2 = fields.r2cs ? anticipatedR2(method, source, values) : null;
  const methodLabel = (m: SampleSizeMethod) => t(`sd.sampleSize.method.${METHOD_KEYS[m]}`);

  function setField(field: FieldKey, value: string) {
    setInputs((prev) => ({ ...prev, [field]: value }));
    setCalculation(null);
  }

  function handleMethodChange(value: string) {
    setMethod(value as SampleSizeMethod);
    setCalculation(null);
  }

  function handleSourceChange(value: string) {
    setSource(value as R2Source);
    setCalculation(null);
  }

  function handleCalculate() {
    setCalculation({ method, source, values, computation: computeSampleSize(method, source, values) });
  }

  function handleInsert() {
    if (calculation) onInsert(sampleSizeReport(calculation, t, locale));
  }

  const renderField = (f: FieldKey) => (
    <NumberField key={f} field={f} label={t(`sd.sampleSize.field.${f}`)} value={inputs[f]} onChange={(v) => setField(f, v)} />
  );

  return (
    <div className="rounded-lg border border-border bg-card">
      <div className="flex items-center gap-1 px-4 py-2 transition-colors hover:bg-muted/30">
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-controls="sd-ss-calculator"
          className="flex items-center gap-2 py-1 text-sm font-medium text-foreground"
        >
          <Calculator className="h-4 w-4 text-violet-500" />
          {t("sd.sampleSize.calculator")}
        </button>
        <ReferencesInfo t={t} />
        {/* The rest of the bar toggles too, for the mouse; the title button above is the accessible control. */}
        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => setOpen(!open)}
          className="flex flex-1 justify-end self-stretch items-center text-muted-foreground"
        >
          {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        </button>
      </div>

      {open && (
        <div id="sd-ss-calculator" className="space-y-6 border-t border-border px-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="sd-ss-method">{t("sd.sampleSize.method")}</Label>
            <Select value={method} onValueChange={handleMethodChange}>
              <SelectTrigger id="sd-ss-method" className="w-full sm:max-w-xl">
                <SelectValue>{methodLabel(method)}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {METHOD_GROUPS.map((g) => (
                  <SelectGroup key={g.id}>
                    <SelectLabel>{t(`sd.sampleSize.group.${g.id}`)}</SelectLabel>
                    {g.methods.map((m) => (
                      <SelectItem key={m} value={m}>
                        <span className="flex flex-col items-start gap-0.5">
                          <span>{methodLabel(m)}</span>
                          <span className="text-xs text-muted-foreground">{t(`sd.sampleSize.method.${METHOD_KEYS[m]}Hint`)}</span>
                        </span>
                      </SelectItem>
                    ))}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">{t(`sd.sampleSize.method.${METHOD_KEYS[method]}Hint`)}</p>
            <p className="max-w-3xl text-xs text-muted-foreground">{t("sd.sampleSize.whichMethod")}</p>
          </div>

          <FieldGroup title={t("sd.sampleSize.studyInputs")}>
            <div className={fieldGrid}>{fields.main.map(renderField)}</div>
            {fields.main.includes("parameters") && <p className="text-xs text-muted-foreground">{t("sd.sampleSize.field.parametersHint")}</p>}
            {method === "prediction_survival" && <p className="text-xs text-muted-foreground">{t("sd.sampleSize.field.timeUnitHint")}</p>}
          </FieldGroup>

          {fields.r2cs && (
            <FieldGroup title={t("sd.sampleSize.field.r2Source")}>
              <Select value={source} onValueChange={handleSourceChange}>
                <SelectTrigger aria-label={t("sd.sampleSize.field.r2Source")} className="w-full sm:max-w-md"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {R2_SOURCES.map((s) => <SelectItem key={s} value={s}>{t(`sd.sampleSize.r2Source.${s}`)}</SelectItem>)}
                </SelectContent>
              </Select>
              <div className={fieldGrid}>{R2_SOURCE_FIELDS[source].map(renderField)}</div>
              {r2 && Number.isFinite(r2.maxR2cs) && (
                <p className="text-xs text-foreground/80">
                  {fill(t("sd.sampleSize.r2Info"), { max: fmt(r2.maxR2cs), r2cs: Number.isFinite(r2.r2cs) ? fmt(r2.r2cs) : "—" })}
                </p>
              )}
              <p className="max-w-3xl text-xs text-muted-foreground">{t("sd.sampleSize.r2Advice")}</p>
            </FieldGroup>
          )}

          <FieldGroup title={t("sd.sampleSize.targets")}>
            <div className={fieldGrid}>{fields.targets.map(renderField)}</div>
          </FieldGroup>

          {/* The result on the left where it is read, the action on the right where a form ends. */}
          <div className="space-y-4 border-t border-border pt-4">
            <div className="flex flex-wrap items-center justify-end gap-3">
              {calculation && (
                <div className="mr-auto flex flex-wrap items-center gap-3">
                  <ResultHeadline computation={calculation.computation} t={t} fmt={fmt} />
                  {calculation.computation.kind !== "error" && (
                    <Button variant="outline" onClick={handleInsert}>{t("sd.sampleSize.insertResult")}</Button>
                  )}
                </div>
              )}
              <Button onClick={handleCalculate}>
                <Calculator size={14} />
                {t("sd.sampleSize.calculate")}
              </Button>
            </div>
            {calculation && <CalculatorResult computation={calculation.computation} values={calculation.values} t={t} fmt={fmt} />}
          </div>
        </div>
      )}
    </div>
  );
}
