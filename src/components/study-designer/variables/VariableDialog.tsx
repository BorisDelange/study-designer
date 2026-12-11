import { useState, useMemo, useRef, useEffect, useId } from "react";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { FieldInfo, FormField, FormSelect, FormTextarea } from "../ui/FormField";
import { InfoTip } from "../ui/InfoTip";
import { LanguageSwitch } from "../ui/LanguageSwitch";
import { DialogShell } from "@/components/ui/dialog-shell";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toSqlId, variableIdError } from "@/lib/study-designer/data-collection";
import { asLabelLanguage, labelInLanguage, localizedLabel, withLabel, type LabelLanguage } from "@/lib/study-designer/localized-labels";
import { getConceptSetName } from "@/lib/study-designer/concept-sets";
import type {
  VariableDefinition,
  VariableDataType,
  AggregateFunction,
  ComputedVariableKind,
} from "@/lib/study-designer/types";
import { generateId } from "@/lib/study-designer/defaults";
import { ChevronDown, Search } from "lucide-react";
import { INPUT_CLASS } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface VariableDialogProps {
  open: boolean;
  onClose: () => void;
  onSave: (variable: VariableDefinition) => void;
  editingVariable?: VariableDefinition | null;
  locale: string;
}

/** Searchable single-select dropdown for concept sets */
function ConceptSetDropdown({
  value,
  options,
  placeholder,
  searchPlaceholder,
  onChange,
}: {
  value: string;
  options: { value: string; label: string }[];
  placeholder: string;
  searchPlaceholder: string;
  onChange: (value: string, label: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
        setSearch("");
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (open && inputRef.current) inputRef.current.focus();
  }, [open]);

  const filtered = useMemo(() => {
    if (!search) return options;
    const q = search.toLowerCase();
    return options.filter((o) => o.label.toLowerCase().includes(q));
  }, [options, search]);

  const selectedLabel = options.find((o) => o.value === value)?.label || "";

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className={cn(INPUT_CLASS, "flex items-center justify-between text-left")}
      >
        <span className={selectedLabel ? "" : "text-muted-foreground"}>
          {selectedLabel || placeholder}
        </span>
        <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
      </button>

      {open && (
        <div className="absolute z-50 mt-1 w-full rounded-md border border-border bg-card shadow-lg">
          <div className="p-2 border-b border-border">
            <div className={cn(INPUT_CLASS, "flex items-center gap-2 px-2 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50")}>
              <Search className="h-3.5 w-3.5 text-muted-foreground" />
              <input
                ref={inputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={searchPlaceholder}
                className="flex-1 bg-transparent text-[13px] text-foreground placeholder:text-muted-foreground outline-none"
              />
            </div>
          </div>
          <div className="max-h-48 overflow-y-auto p-1">
            {filtered.length === 0 ? (
              <div className="px-3 py-2 text-xs text-muted-foreground">—</div>
            ) : (
              filtered.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  onClick={() => {
                    onChange(o.value, o.label);
                    setOpen(false);
                    setSearch("");
                  }}
                  className={`w-full text-left rounded px-3 py-1.5 text-sm transition-colors ${
                    o.value === value
                      ? "bg-accent font-medium text-foreground"
                      : "text-foreground hover:bg-accent"
                  }`}
                >
                  {o.label}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

type DialogTab = "info" | "definition";

export default function VariableDialog({
  open,
  onClose,
  onSave,
  editingVariable,
  locale,
}: VariableDialogProps) {
  const { t, activeProject } = useStudyDesigner();
  const projectConceptSets = activeProject?.conceptSets ?? [];
  const anchors = activeProject?.anchors ?? [];
  const otherVariables = activeProject?.variables ?? [];

  // The name and description, in each language (localized-labels.ts).
  const [labels, setLabels] = useState<Pick<VariableDefinition, "name" | "description" | "translations">>({
    name: editingVariable?.name || "",
    description: editingVariable?.description || "",
    translations: editingVariable?.translations,
  });
  const [lang, setLang] = useState<LabelLanguage>(asLabelLanguage(locale));
  const [tab, setTab] = useState<DialogTab>("info");
  const [sqlId, setSqlId] = useState(editingVariable?.sqlId || "");
  // The identifier follows the name until it is typed in, or when the variable already has one.
  const [idTyped, setIdTyped] = useState(!!editingVariable?.sqlId);
  const [dataType, setDataType] = useState<VariableDataType | "">(editingVariable?.dataType || "continuous");
  const [variableType, setVariableType] = useState<"concept_set" | "computed">(editingVariable?.variableType || "concept_set");
  const [conceptSetId, setConceptSetId] = useState(editingVariable?.conceptSetId || "");
  const [conceptSetName, setConceptSetName] = useState(editingVariable?.conceptSetName || "");
  const [computedKind, setComputedKind] = useState<ComputedVariableKind | "">(editingVariable?.computedKind || "");
  const [temporalAnchor, setTemporalAnchor] = useState(editingVariable?.temporalAnchor || "");
  const [twStart, setTwStart] = useState<number | undefined>(editingVariable?.timeWindowStart);
  const [twEnd, setTwEnd] = useState<number | undefined>(editingVariable?.timeWindowEnd);
  const [twUnit, setTwUnit] = useState<"hours" | "days" | "weeks" | "months" | "years">(editingVariable?.timeWindowUnit || "hours");
  const [aggFn, setAggFn] = useState<AggregateFunction | "">(editingVariable?.aggregateFunction || "");

  const identifier = idTyped ? sqlId : toSqlId(labels.name);
  const idError = variableIdError(identifier, otherVariables, editingVariable?.id);

  const dataTypeOptions: { value: VariableDataType; label: string }[] = [
    { value: "continuous", label: t("sd.dataType.continuous") },
    { value: "categorical", label: t("sd.dataType.categorical") },
    { value: "binary", label: t("sd.dataType.binary") },
    { value: "ordinal", label: t("sd.dataType.ordinal") },
    { value: "date", label: t("sd.dataType.date") },
    { value: "text", label: t("sd.dataType.text") },
  ];

  const aggOptions: { value: AggregateFunction; label: string }[] = [
    { value: "first", label: t("sd.agg.first") },
    { value: "last", label: t("sd.agg.last") },
    { value: "max", label: t("sd.agg.max") },
    { value: "min", label: t("sd.agg.min") },
    { value: "mean", label: t("sd.agg.mean") },
    { value: "median", label: t("sd.agg.median") },
    { value: "presence", label: t("sd.agg.presence") },
    { value: "duration", label: t("sd.agg.duration") },
    { value: "count", label: t("sd.agg.count") },
    { value: "sum", label: t("sd.agg.sum") },
  ];

  const timeUnitOptions = [
    { value: "hours", label: t("sd.timeUnit.hours") },
    { value: "days", label: t("sd.timeUnit.days") },
    { value: "weeks", label: t("sd.timeUnit.weeks") },
    { value: "months", label: t("sd.timeUnit.months") },
    { value: "years", label: t("sd.timeUnit.years") },
  ];

  const computedKindOptions: { value: ComputedVariableKind; label: string }[] = [
    { value: "age", label: t("sd.variables.computedKind.age") },
    { value: "sex", label: t("sd.variables.computedKind.sex") },
    { value: "visit_duration", label: t("sd.variables.computedKind.visit_duration") },
    { value: "unit_duration", label: t("sd.variables.computedKind.unit_duration") },
  ];

  const anchorOptions = anchors.map((a) => ({ value: a.id, label: localizedLabel(a, "name", locale) }));

  const conceptSetOptions = projectConceptSets.map((set) => ({
    value: String(set.id),
    label: getConceptSetName(set, locale),
  }));

  const setLabel = (field: "name" | "description", value: string) => setLabels((prev) => withLabel(prev, field, lang, value));
  /** A name proposed by a choice (a concept set, a computed kind), when none is written in this language. */
  const proposeName = (name: string) => {
    if (!labelInLanguage(labels, "name", lang).trim()) setLabel("name", name);
  };

  function handleSave() {
    if (idError) {
      setTab("info");
      return;
    }
    const variable: VariableDefinition = {
      id: editingVariable?.id || generateId(),
      name: labels.name,
      ...(labels.translations ? { translations: labels.translations } : {}),
      sqlId: identifier.trim(),
      description: labels.description,
      role: editingVariable?.role || "descriptor",
      dataType,
      variableType,
      conceptSetId: variableType === "concept_set" ? conceptSetId : undefined,
      conceptSetName: variableType === "concept_set" ? conceptSetName : undefined,
      customConceptName: undefined,
      computedKind: variableType === "computed" ? (computedKind || undefined) : undefined,
      excludedConceptIds: editingVariable?.excludedConceptIds || [],
      temporalAnchor: variableType === "concept_set" ? temporalAnchor : "",
      timeWindowStart: variableType === "concept_set" ? twStart : undefined,
      timeWindowEnd: variableType === "concept_set" ? twEnd : undefined,
      timeWindowUnit: twUnit,
      aggregateFunction: variableType === "concept_set" ? (aggFn || "") : "",
      unit: editingVariable?.unit || "",
      order: editingVariable?.order ?? 0,
    };
    onSave(variable);
    onClose();
  }

  const nameHere = labelInLanguage(labels, "name", lang);

  return (
    <DialogShell
      open={open}
      onOpenChange={(next) => { if (!next) onClose(); }}
      kind="form"
      className="sm:max-w-2xl"
      title={editingVariable ? t("sd.variables.editVariable") : t("sd.variables.addVariable")}
      onConfirm={handleSave}
      confirmLabel={t("sd.save")}
      confirmDisabled={!!idError}
    >
      <Tabs value={tab} onValueChange={(v) => setTab(v as DialogTab)}>
        <TabsList>
          <TabsTrigger value="info" className="px-3">{t("sd.variables.tab.info")}</TabsTrigger>
          <TabsTrigger value="definition" className="px-3">{t("sd.variables.tab.definition")}</TabsTrigger>
        </TabsList>

        <TabsContent value="info" className="space-y-5">
          {/* The language of the name and description; the identifier has none. */}
          <div className="flex items-center justify-end gap-1">
            <LanguageSwitch value={lang} onChange={setLang} missing={(l) => !labelInLanguage(labels, "name", l).trim()} t={t} />
            <InfoTip label={t("sd.variables.labelsHelp")}>{t("sd.variables.labelsHint")}</InfoTip>
          </div>
          {/* Name and identifier side by side, their labels on one line (FormField both). */}
          <div className="grid grid-cols-1 items-start gap-x-3 gap-y-5 sm:grid-cols-2">
            <FormField
              label={t("sd.variables.name")}
              info={t("sd.variables.nameInfo")}
              value={nameHere}
              onChange={(v) => setLabel("name", v)}
              placeholder={localizedLabel(labels, "name", lang) || undefined}
            />
            <FormField
              label={t("sd.variables.identifier")}
              info={t("sd.variables.identifierTooltip")}
              value={identifier}
              onChange={(v) => {
                setIdTyped(true);
                setSqlId(v);
              }}
              placeholder={t("sd.variables.sqlIdPlaceholder")}
              required
              error={idError && (idTyped || labels.name) ? t(`sd.variables.idError.${idError}`) : undefined}
            />
          </div>
          <FormTextarea
            label={t("sd.variables.description")}
            info={t("sd.variables.descriptionInfo")}
            value={labelInLanguage(labels, "description", lang)}
            onChange={(v) => setLabel("description", v)}
            rows={3}
          />
        </TabsContent>

        <TabsContent value="definition" className="space-y-5">
          <FormSelect label={t("sd.variables.dataType")} info={t("sd.variables.dataTypeInfo")} value={dataType} onChange={(v) => setDataType(v as VariableDataType)} options={dataTypeOptions} placeholder="—" />

          <div className="space-y-2">
            <div className="flex items-center gap-1">
              <span className="text-sm font-medium text-foreground/80">{t("sd.variables.variableType")}</span>
              <FieldInfo text={t("sd.variables.variableTypeInfo")} />
            </div>
            <div role="radiogroup" aria-label={t("sd.variables.variableType")} className="inline-flex rounded-md border border-input p-0.5">
              {(["concept_set", "computed"] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  role="radio"
                  aria-checked={variableType === type}
                  onClick={() => setVariableType(type)}
                  className={cn(
                    "rounded px-3 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground",
                    variableType === type && "bg-primary font-medium text-primary-foreground hover:text-primary-foreground",
                  )}
                >
                  {t(`sd.variables.variableType.${type}`)}
                </button>
              ))}
            </div>
          </div>

          {variableType === "concept_set" && (
            <>
              <div className="space-y-2">
                <div className="flex items-center gap-1">
                  <span className="text-sm font-medium text-foreground/80">{t("sd.variables.conceptSet")}</span>
                  <FieldInfo text={t("sd.variables.conceptSetInfo")} />
                </div>
                <ConceptSetDropdown
                  value={conceptSetId}
                  options={conceptSetOptions}
                  placeholder={t("sd.variables.selectConceptSet")}
                  searchPlaceholder={t("sd.variables.searchConceptSet")}
                  onChange={(id, label) => {
                    setConceptSetId(id);
                    setConceptSetName(label);
                    proposeName(label);
                  }}
                />
              </div>

              <FormSelect
                label={t("sd.variables.temporalAnchor")}
                info={t("sd.variables.temporalAnchorInfo")}
                value={temporalAnchor}
                onChange={setTemporalAnchor}
                options={anchorOptions}
                placeholder="—"
              />

              <div className="grid grid-cols-3 items-start gap-3">
                <WindowBound
                  label={t("sd.variables.timeWindowStart")}
                  info={t("sd.variables.timeWindowStartInfo")}
                  value={twStart}
                  onChange={setTwStart}
                  placeholder={t("sd.variables.timeWindowNoLimit")}
                />
                <WindowBound
                  label={t("sd.variables.timeWindowEnd")}
                  info={t("sd.variables.timeWindowEndInfo")}
                  value={twEnd}
                  onChange={setTwEnd}
                  placeholder={t("sd.variables.timeWindowNoLimit")}
                />
                <FormSelect label={t("sd.variables.timeWindow")} value={twUnit} onChange={(v) => setTwUnit(v as typeof twUnit)} options={timeUnitOptions} />
              </div>

              <FormSelect label={t("sd.variables.aggregateFunction")} info={t("sd.variables.aggregateFunctionInfo")} value={aggFn} onChange={(v) => setAggFn(v as AggregateFunction)} options={aggOptions} placeholder="—" />
            </>
          )}

          {variableType === "computed" && (
            <FormSelect
              label={t("sd.variables.computedKind")}
              info={t("sd.variables.computedKindInfo")}
              value={computedKind}
              onChange={(v) => {
                setComputedKind(v as ComputedVariableKind);
                proposeName(computedKindOptions.find((o) => o.value === v)?.label || "");
              }}
              options={computedKindOptions}
              placeholder="—"
            />
          )}
        </TabsContent>
      </Tabs>
    </DialogShell>
  );
}

/** A bound of the time window: a number, empty for no limit. */
function WindowBound({ label, info, value, onChange, placeholder }: { label: string; info: string; value: number | undefined; onChange: (v: number | undefined) => void; placeholder: string }) {
  const id = useId();
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1">
        <label htmlFor={id} className="text-sm font-medium text-foreground/80">{label}</label>
        <FieldInfo text={info} />
      </div>
      <input
        id={id}
        type="number"
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value === "" ? undefined : parseFloat(e.target.value))}
        placeholder={placeholder}
        className={INPUT_CLASS}
      />
    </div>
  );
}
