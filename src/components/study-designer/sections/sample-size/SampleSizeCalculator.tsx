import { useMemo, useState } from "react";
import { Binary, Calculator, ChartLine, ClipboardList, Crosshair, Gauge, Grid3x3, Hourglass, Percent, Scale, Sigma, Target, type LucideIcon } from "lucide-react";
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
import { FieldGroup, GroupHeading, NumberField, ReferencesInfo, fieldGrid } from "./parts";
import { FieldInfo } from "../../ui/FormField";

type Inputs = Record<FieldKey, string>;

const INITIAL_INPUTS = Object.fromEntries(Object.entries(DEFAULT_VALUES).map(([k, v]) => [k, String(v)])) as Inputs;
const R2_SOURCES: R2Source[] = ["nagelkerke", "cs", "lr"];

/** An icon per method, so the list reads at a glance; the method's explanation is behind the info icon. */
const METHOD_ICONS: Record<SampleSizeMethod, LucideIcon> = {
  prediction_binary: Binary,
  prediction_survival: Hourglass,
  prediction_continuous: ChartLine,
  two_proportions: Percent,
  two_means: Scale,
  chi_squared: Grid3x3,
  proportion_precision: Crosshair,
};

function MethodOption({ method, label }: { method: SampleSizeMethod; label: string }) {
  const Icon = METHOD_ICONS[method];
  return (
    <span className="flex items-center gap-2">
      <Icon size={14} className="shrink-0 text-violet-500" />
      {label}
    </span>
  );
}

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

/** The calculator, the Sample size page's second tab. */
export function SampleSizeCalculator({ t, onInsert }: SampleSizeCalculatorProps) {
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

  // The explanations live behind info icons, beside what they explain.
  const FIELD_INFO: Partial<Record<FieldKey, string>> = {
    parameters: t("sd.sampleSize.field.parametersHint"),
    ...(method === "prediction_survival"
      ? { rate: t("sd.sampleSize.field.timeUnitHint"), timepoint: t("sd.sampleSize.field.timeUnitHint"), meanFollowUp: t("sd.sampleSize.field.timeUnitHint") }
      : {}),
  };
  const renderField = (f: FieldKey, className?: string) => (
    <NumberField key={f} field={f} label={t(`sd.sampleSize.field.${f}`)} value={inputs[f]} onChange={(v) => setField(f, v)} info={FIELD_INFO[f]} className={className} />
  );
  const r2Fields = fields.r2cs ? R2_SOURCE_FIELDS[source] : [];

  return (
    <div id="sd-ss-calculator" className="space-y-6 rounded-lg border border-border bg-card p-4">
          <div className="space-y-2">
            <div className="flex items-center gap-1">
              <Label htmlFor="sd-ss-method"><GroupHeading icon={Sigma}>{t("sd.sampleSize.method")}</GroupHeading></Label>
              <FieldInfo text={`${t(`sd.sampleSize.method.${METHOD_KEYS[method]}Hint`)}\n\n${t("sd.sampleSize.whichMethod")}`} />
              <span className="ml-auto"><ReferencesInfo t={t} /></span>
            </div>
            <div className={fieldGrid}>
            <Select value={method} onValueChange={handleMethodChange}>
              <SelectTrigger id="sd-ss-method" className="w-full sm:col-span-2">
                <SelectValue><MethodOption method={method} label={methodLabel(method)} /></SelectValue>
              </SelectTrigger>
              <SelectContent>
                {METHOD_GROUPS.map((g) => (
                  <SelectGroup key={g.id}>
                    <SelectLabel>{t(`sd.sampleSize.group.${g.id}`)}</SelectLabel>
                    {g.methods.map((m) => (
                      <SelectItem key={m} value={m} title={t(`sd.sampleSize.method.${METHOD_KEYS[m]}Hint`)}>
                        <MethodOption method={m} label={methodLabel(m)} />
                      </SelectItem>
                    ))}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>
            </div>
          </div>

          <FieldGroup title={t("sd.sampleSize.studyInputs")} icon={ClipboardList}>
            <div className={fieldGrid}>{fields.main.map((f) => renderField(f))}</div>
          </FieldGroup>

          {fields.r2cs && (
            // The choice and its value as wide as two fields above, on the same grid.
            <FieldGroup title={t("sd.sampleSize.field.r2Source")} icon={Gauge} info={t("sd.sampleSize.r2Advice")}>
              <div className={fieldGrid}>
                <Select value={source} onValueChange={handleSourceChange}>
                  <SelectTrigger aria-label={t("sd.sampleSize.field.r2Source")} className="w-full sm:col-span-2"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {R2_SOURCES.map((s) => <SelectItem key={s} value={s}>{t(`sd.sampleSize.r2Source.${s}`)}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className={fieldGrid}>{r2Fields.map((f) => renderField(f, r2Fields.length === 1 ? "sm:col-span-2" : undefined))}</div>
              {r2 && Number.isFinite(r2.maxR2cs) && (
                <p className="text-xs text-foreground/80">
                  {fill(t("sd.sampleSize.r2Info"), { max: fmt(r2.maxR2cs), r2cs: Number.isFinite(r2.r2cs) ? fmt(r2.r2cs) : "—" })}
                </p>
              )}
            </FieldGroup>
          )}

          <FieldGroup title={t("sd.sampleSize.targets")} icon={Target}>
            <div className={fieldGrid}>{fields.targets.map((f) => renderField(f))}</div>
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
  );
}
