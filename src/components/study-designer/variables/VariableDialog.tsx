import { useState, useMemo, useRef, useEffect } from "react";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { FieldInfo, FormField, FormSelect, FormTextarea, FormNumber } from "../ui/FormField";
import { getConceptSetName } from "@/lib/study-designer/concept-sets";
import type {
  VariableDefinition,
  VariableDataType,
  AggregateFunction,
  ComputedVariableKind,
} from "@/lib/study-designer/types";
import { generateId } from "@/lib/study-designer/defaults";
import { X, ChevronDown, Search } from "lucide-react";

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
        className="w-full flex items-center justify-between rounded-md border border-border bg-background px-3 py-1.5 text-sm text-foreground hover:border-violet-300 transition-colors"
      >
        <span className={selectedLabel ? "" : "text-muted-foreground"}>
          {selectedLabel || placeholder}
        </span>
        <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
      </button>

      {open && (
        <div className="absolute z-50 mt-1 w-full rounded-md border border-border bg-card shadow-lg">
          <div className="p-2 border-b border-border">
            <div className="flex items-center gap-2 rounded-md border border-border bg-background px-2 py-1">
              <Search className="h-3.5 w-3.5 text-muted-foreground" />
              <input
                ref={inputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={searchPlaceholder}
                className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none"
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
                      ? "bg-violet-100 dark:bg-violet-900/40 text-violet-700 dark:text-violet-300"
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

  const [name, setName] = useState(editingVariable?.name || "");
  const [sqlId, setSqlId] = useState(editingVariable?.sqlId || "");
  const [description, setDescription] = useState(editingVariable?.description || "");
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

  if (!open) return null;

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

  const anchorOptions = anchors.map((a) => ({ value: a.id, label: a.name }));

  const conceptSetOptions = projectConceptSets.map((set) => ({
    value: String(set.id),
    label: getConceptSetName(set, locale),
  }));

  function toSqlId(s: string): string {
    return s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "");
  }

  function handleSave() {
    const variable: VariableDefinition = {
      id: editingVariable?.id || generateId(),
      name,
      sqlId: sqlId || toSqlId(name) || undefined,
      description,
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative w-full max-w-lg mx-4 max-h-[85vh] overflow-y-auto rounded-lg border border-border bg-card shadow-xl">
        <div className="flex items-center justify-between px-4 py-3 border-b border-border sticky top-0 bg-card z-10">
          <h3 className="text-sm font-semibold text-foreground">
            {editingVariable ? t("sd.edit") : t("sd.variables.addVariable")}
          </h3>
          <button onClick={onClose} className="rounded p-1 text-muted-foreground hover:text-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <FormField label={t("sd.variables.name")} info={t("sd.variables.nameInfo")} value={name} onChange={setName} />
            <div className="space-y-1">
              <div className="flex items-center gap-1">
                <label className="block text-sm font-medium text-foreground/80">{t("sd.variables.identifier")}</label>
                <FieldInfo text={t("sd.variables.identifierTooltip")} />
              </div>
              <input
                type="text"
                value={sqlId}
                onChange={(e) => setSqlId(e.target.value)}
                placeholder={t("sd.variables.sqlIdPlaceholder")}
                className="w-full rounded-md border border-border bg-background px-3 py-1.5 text-sm text-foreground focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
              />
            </div>
          </div>
          <FormTextarea label={t("sd.variables.description")} info={t("sd.variables.descriptionInfo")} value={description} onChange={setDescription} rows={2} />

          <FormSelect label={t("sd.variables.dataType")} info={t("sd.variables.dataTypeInfo")} value={dataType} onChange={(v) => setDataType(v as VariableDataType)} options={dataTypeOptions} placeholder="—" />

          {/* Variable type: concept_set or computed */}
          <div className="space-y-2">
            <div className="flex items-center gap-1">
              <label className="block text-sm font-medium text-foreground/80">
                {t("sd.variables.variableType")}
              </label>
              <FieldInfo text={t("sd.variables.variableTypeInfo")} />
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setVariableType("concept_set")}
                className={`rounded-md px-3 py-1.5 text-xs transition-colors ${
                  variableType === "concept_set"
                    ? "bg-violet-100 dark:bg-violet-900/40 text-violet-700 dark:text-violet-300 font-medium"
                    : "text-muted-foreground hover:bg-accent"
                }`}
              >
                {t("sd.variables.variableType.concept_set")}
              </button>
              <button
                onClick={() => setVariableType("computed")}
                className={`rounded-md px-3 py-1.5 text-xs transition-colors ${
                  variableType === "computed"
                    ? "bg-violet-100 dark:bg-violet-900/40 text-violet-700 dark:text-violet-300 font-medium"
                    : "text-muted-foreground hover:bg-accent"
                }`}
              >
                {t("sd.variables.variableType.computed")}
              </button>
            </div>
          </div>

          {variableType === "concept_set" && (
            <>
              {/* Searchable dropdown for project concept sets */}
              <div className="space-y-1">
                <div className="flex items-center gap-1">
                  <label className="block text-sm font-medium text-foreground/80">
                    {t("sd.variables.conceptSet")}
                  </label>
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
                    if (!name) setName(label);
                  }}
                />
              </div>

              {/* Temporal anchor */}
              <FormSelect
                label={t("sd.variables.temporalAnchor")}
                info={t("sd.variables.temporalAnchorInfo")}
                value={temporalAnchor}
                onChange={setTemporalAnchor}
                options={anchorOptions}
                placeholder="—"
              />

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-1">
                    <label className="block text-sm font-medium text-foreground/80">{t("sd.variables.timeWindowStart")}</label>
                    <FieldInfo text={t("sd.variables.timeWindowStartInfo")} />
                  </div>
                  <input
                    type="number"
                    value={twStart ?? ""}
                    onChange={(e) => setTwStart(e.target.value === "" ? undefined : parseFloat(e.target.value))}
                    placeholder={t("sd.variables.timeWindowNoLimit")}
                    className="w-full rounded-md border border-border bg-background px-3 py-1.5 text-sm text-foreground focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-1">
                    <label className="block text-sm font-medium text-foreground/80">{t("sd.variables.timeWindowEnd")}</label>
                    <FieldInfo text={t("sd.variables.timeWindowEndInfo")} />
                  </div>
                  <input
                    type="number"
                    value={twEnd ?? ""}
                    onChange={(e) => setTwEnd(e.target.value === "" ? undefined : parseFloat(e.target.value))}
                    placeholder={t("sd.variables.timeWindowNoLimit")}
                    className="w-full rounded-md border border-border bg-background px-3 py-1.5 text-sm text-foreground focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
                  />
                </div>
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
                if (!name) setName(computedKindOptions.find((o) => o.value === v)?.label || "");
              }}
              options={computedKindOptions}
              placeholder="—"
            />
          )}
        </div>

        <div className="flex justify-end gap-2 px-4 py-3 border-t border-border sticky bottom-0 bg-card">
          <button onClick={onClose} className="rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground hover:bg-accent transition-colors">
            {t("sd.cancel")}
          </button>
          <button onClick={handleSave} className="rounded-md bg-violet-600 px-3 py-1.5 text-sm text-white hover:bg-violet-700 transition-colors">
            {t("sd.save")}
          </button>
        </div>
      </div>
    </div>
  );
}
