import { useId, useMemo, useState } from "react";
import { DialogShell } from "@/components/ui/dialog-shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MultiSelectFilter } from "@/components/ui/multi-select-filter";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LocalizedTextField } from "@/components/study-designer/ui/LocalizedTextField";
import { tableLabels } from "@/components/study-designer/ui/table-labels";
import { CATEGORY_SEPARATOR } from "@/lib/study-designer/badge-categories";
import { localizedText } from "@/lib/study-designer/protocol-template";
import { STATUS_STAGES, statusName, type ProtocolStatusDef, type StatusStage } from "@/lib/study-designer/protocol-statuses";
import {
  DIMENSION_KINDS,
  DISPLAYS,
  INDICATORS,
  knownFields,
  PERIOD_UNITS,
  type DateSource,
  type Dimension,
  type DimensionKind,
  type Measure,
  type PeriodUnit,
  type PortfolioRow,
  type Widget,
  type WidgetDisplay,
} from "@/lib/study-designer/portfolio-stats";

type T = (key: string) => string;
const NONE = "__none";
const TRIGGER = "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs dark:bg-input/30";

interface Context {
  rows: readonly PortfolioRow[];
  statuses: readonly ProtocolStatusDef[];
  locale: string;
  t: T;
}

function dateSources(statuses: readonly ProtocolStatusDef[], locale: string, t: T): { value: DateSource; label: string }[] {
  return [
    { value: "created", label: t("sd.stats.date.created") },
    { value: "updated", label: t("sd.stats.date.updated") },
    ...statuses.map((s) => ({ value: `status:${s.id}` as DateSource, label: t("sd.stats.date.status").replace("{status}", statusName(s.id, locale, statuses)) })),
  ];
}

function PlainSelect<V extends string>({ id, value, options, onChange, label }: { id?: string; value: V; options: { value: V; label: string }[]; onChange: (v: V) => void; label?: string }) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as V)}>
      <SelectTrigger id={id} className="w-full" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** A dimension: its kind, then what it needs (a badge category, a date and a period, a field). */
function DimensionPicker({ label, value, onChange, optional, ctx }: { label: string; value: Dimension | undefined; onChange: (d: Dimension | undefined) => void; optional: boolean; ctx: Context }) {
  const { rows, statuses, locale, t } = ctx;
  const id = useId();
  const fields = useMemo(() => knownFields(rows), [rows]);
  const categories = useMemo(() => {
    const seen = new Map<string, string>();
    for (const r of rows) for (const b of r.facets.badges) if (b.includes(CATEGORY_SEPARATOR)) seen.set(b.split(CATEGORY_SEPARATOR)[0].trim().toLocaleLowerCase(), b.split(CATEGORY_SEPARATOR)[0].trim());
    return [...seen.values()];
  }, [rows]);
  const kind = value?.kind ?? NONE;
  const set = (k: string) => {
    if (k === NONE) return onChange(undefined);
    const next = k as DimensionKind;
    if (next === "period") return onChange({ kind: "period", date: "created", unit: "quarter" });
    if (next === "field") return fields[0] ? onChange({ kind: "field", key: fields[0].key, ...(fields[0].type === "date" ? { unit: "year" as PeriodUnit } : {}) }) : undefined;
    onChange({ kind: next } as Dimension);
  };
  const units = PERIOD_UNITS.map((u) => ({ value: u, label: t(`sd.stats.unit.${u}`) }));
  const field = value?.kind === "field" ? fields.find((f) => f.key === value.key) : undefined;
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <PlainSelect
        id={id}
        value={kind}
        onChange={set}
        options={[
          ...(optional ? [{ value: NONE, label: t("sd.stats.dim.none") }] : []),
          ...DIMENSION_KINDS.filter((k) => k !== "field" || fields.length > 0).map((k) => ({ value: k, label: t(`sd.stats.dim.${k}`) })),
        ]}
      />
      {value?.kind === "badge" && (
        <PlainSelect
          label={t("sd.stats.badgeCategory")}
          value={value.category ?? NONE}
          onChange={(c) => onChange(c === NONE ? { kind: "badge" } : { kind: "badge", category: c })}
          options={[{ value: NONE, label: t("sd.stats.allBadges") }, ...categories.map((c) => ({ value: c, label: c }))]}
        />
      )}
      {value?.kind === "period" && (
        <div className="grid grid-cols-2 gap-2">
          <PlainSelect label={t("sd.stats.date")} value={value.date} onChange={(date) => onChange({ ...value, date })} options={dateSources(statuses, locale, t)} />
          <PlainSelect label={t("sd.stats.unit")} value={value.unit} onChange={(unit) => onChange({ ...value, unit })} options={units} />
        </div>
      )}
      {value?.kind === "field" && (
        <div className="space-y-2">
          <PlainSelect
            label={t("sd.stats.dim.field")}
            value={value.key}
            onChange={(key) => onChange({ kind: "field", key, ...(fields.find((f) => f.key === key)?.type === "date" ? { unit: "year" as PeriodUnit } : {}) })}
            options={fields.map((f) => ({ value: f.key, label: `${localizedText(f.label, locale) || f.key}${f.tagged ? ` [[${f.key.slice(4)}]]` : ""}` }))}
          />
          {field?.type === "date" && <PlainSelect label={t("sd.stats.unit")} value={value.unit ?? "year"} onChange={(unit) => onChange({ ...value, unit })} options={units} />}
          {field?.type === "number" && <BinsInput value={value.bins} onChange={(bins) => onChange({ kind: "field", key: value.key, ...(bins.length ? { bins } : {}) })} t={t} />}
        </div>
      )}
    </div>
  );
}

function BinsInput({ value, onChange, t }: { value: number[] | undefined; onChange: (bins: number[]) => void; t: T }) {
  const id = useId();
  const [text, setText] = useState((value ?? []).join(" ; "));
  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-xs font-normal text-muted-foreground">
        {t("sd.stats.bins")}
      </Label>
      <Input
        id={id}
        value={text}
        placeholder="10 ; 50 ; 100"
        onChange={(e) => setText(e.target.value)}
        onBlur={() => onChange(text.split(/[;\s]+/).filter(Boolean).map((s) => Number(s.replace(",", "."))).filter(Number.isFinite))}
      />
    </div>
  );
}

/**
 * A widget's settings, in two tabs: *Content* (its title in the page's language, how it is drawn,
 * what it counts and by what) and *Protocols counted* (the filters).
 */
export function WidgetEditor({ widget, isNew, onSave, onClose, ctx }: { widget: Widget; isNew: boolean; onSave: (w: Widget) => void; onClose: () => void; ctx: Context }) {
  const { rows, statuses, locale, t } = ctx;
  const [w, setW] = useState<Widget>(widget);
  const [tab, setTab] = useState<"content" | "filters">("content");
  const ids = useId();
  const fields = useMemo(() => knownFields(rows).filter((f) => f.type === "number"), [rows]);
  const select = tableLabels(t).select!;
  const patch = (changes: Partial<Widget>) => setW((x) => ({ ...x, ...changes }));
  const filters = w.filters;

  const sources = [...INDICATORS.map((i) => ({ value: `indicator:${i}`, label: t(`sd.stats.indicator.${i}`) })), ...fields.map((f) => ({ value: `field:${f.key}`, label: localizedText(f.label, locale) || f.key }))];
  const sourceValue = w.measure.kind === "count" ? "" : "indicator" in w.measure.of ? `indicator:${w.measure.of.indicator}` : `field:${w.measure.of.field}`;
  const setMeasure = (kind: Measure["kind"], source = sourceValue || sources[0].value) => {
    if (kind === "count") return patch({ measure: { kind } });
    const of = source.startsWith("indicator:") ? { indicator: source.slice(10) as (typeof INDICATORS)[number] } : { field: source.slice(6) };
    patch({ measure: { kind, of } });
  };
  const setDisplay = (display: WidgetDisplay) => patch({ display, ...(display === "number" ? { groupBy: undefined, splitBy: undefined } : {}), ...(display !== "table" ? { splitBy: undefined } : {}) });

  const badgeOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const r of rows) for (const b of r.facets.badges) seen.set(b.toLocaleLowerCase(), b);
    return [...seen.values()].sort().map((b) => ({ value: b, label: b }));
  }, [rows]);
  const templateOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const r of rows) seen.set(r.facets.template.id, localizedText(r.facets.template.name, locale) || r.facets.template.id);
    return [...seen].map(([value, label]) => ({ value, label }));
  }, [rows, locale]);
  const period = filters.period ?? { date: "created" as DateSource };
  const setPeriod = (p: Partial<typeof period>) => {
    const next = { ...period, ...p };
    const { period: _, ...rest } = filters;
    patch({ filters: next.from || next.to ? { ...rest, period: next } : rest });
  };
  const valid = w.display === "number" || !!w.groupBy;
  const activeFilters = [filters.statuses?.length, filters.stages?.length, filters.templates?.length, filters.badges?.length, filters.period ? 1 : 0].filter(Boolean).length;

  return (
    <DialogShell
      open
      kind="settings"
      onOpenChange={(o) => !o && onClose()}
      title={isNew ? t("sd.stats.addWidget") : t("sd.stats.editWidget")}
      onConfirm={() => onSave({ ...w, display: w.groupBy ? w.display : "number" })}
      confirmLabel={t("sd.dialog.save")}
      confirmDisabled={!valid}
    >
      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)} className="min-h-[24rem]">
        <TabsList>
          <TabsTrigger value="content">{t("sd.stats.tab.content")}</TabsTrigger>
          <TabsTrigger value="filters">
            {t("sd.stats.filters")}
            {activeFilters > 0 && <span className="ml-1.5 rounded-full bg-primary/10 px-1.5 text-[10px] font-medium text-primary">{activeFilters}</span>}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="content" className="space-y-4">
          <LocalizedTextField label={t("sd.stats.widgetTitle")} text={w.title} locale={locale} placeholder={t("sd.stats.untitled")} t={t} onChange={(title) => patch({ title })} />
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={`${ids}-display`}>{t("sd.stats.display")}</Label>
              <PlainSelect id={`${ids}-display`} value={w.display} onChange={setDisplay} options={DISPLAYS.map((d) => ({ value: d, label: t(`sd.stats.display.${d}`) }))} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${ids}-measure`}>{t("sd.stats.measure")}</Label>
              <PlainSelect id={`${ids}-measure`} value={w.measure.kind} onChange={(k) => setMeasure(k)} options={(["count", "sum", "median"] as const).map((m) => ({ value: m, label: t(`sd.stats.measure.${m}`) }))} />
              {w.measure.kind !== "count" && <PlainSelect label={t("sd.stats.measureOf")} value={sourceValue} onChange={(s) => setMeasure(w.measure.kind, s)} options={sources} />}
            </div>
          </div>
          {w.display !== "number" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <DimensionPicker label={t("sd.stats.groupBy")} value={w.groupBy} onChange={(groupBy) => patch({ groupBy })} optional={false} ctx={ctx} />
              {w.display === "table" && <DimensionPicker label={t("sd.stats.splitBy")} value={w.splitBy} onChange={(splitBy) => patch({ splitBy })} optional ctx={ctx} />}
            </div>
          )}
          {w.display !== "number" && !w.groupBy && <p className="text-xs text-destructive">{t("sd.stats.groupByNeeded")}</p>}
        </TabsContent>
        <TabsContent value="filters" className="space-y-4">
          <p className="text-xs text-muted-foreground">{t("sd.stats.filtersInfo")}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>{t("sd.stats.dim.status")}</Label>
              <MultiSelectFilter
                value={filters.statuses ?? []}
                options={statuses.map((s) => ({ value: s.id, label: statusName(s.id, locale, statuses) }))}
                placeholder={t("sd.stats.dim.status")}
                onChange={(v) => patch({ filters: { ...filters, statuses: v.length ? v : undefined } })}
                labels={select}
                triggerClass={TRIGGER} emptyLabel={t("sd.stats.any")}
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t("sd.stats.dim.stage")}</Label>
              <MultiSelectFilter
                value={filters.stages ?? []}
                options={STATUS_STAGES.map((s) => ({ value: s, label: t(`sd.statuses.stage.${s}`) }))}
                placeholder={t("sd.stats.dim.stage")}
                onChange={(v) => patch({ filters: { ...filters, stages: v.length ? (v as StatusStage[]) : undefined } })}
                labels={select}
                triggerClass={TRIGGER} emptyLabel={t("sd.stats.any")}
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t("sd.stats.dim.template")}</Label>
              <MultiSelectFilter value={filters.templates ?? []} options={templateOptions} placeholder={t("sd.stats.dim.template")} onChange={(v) => patch({ filters: { ...filters, templates: v.length ? v : undefined } })} labels={select} triggerClass={TRIGGER} emptyLabel={t("sd.stats.any")} />
            </div>
            <div className="space-y-1.5">
              <Label>{t("sd.stats.allOfBadges")}</Label>
              <MultiSelectFilter value={filters.badges ?? []} options={badgeOptions} placeholder={t("sd.stats.dim.badge")} onChange={(v) => patch({ filters: { ...filters, badges: v.length ? v : undefined } })} labels={select} triggerClass={TRIGGER} emptyLabel={t("sd.stats.any")} />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor={`${ids}-pdate`}>{t("sd.stats.periodOn")}</Label>
              <PlainSelect id={`${ids}-pdate`} value={period.date} onChange={(date) => setPeriod({ date })} options={dateSources(statuses, locale, t)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${ids}-from`}>{t("sd.stats.from")}</Label>
              <Input id={`${ids}-from`} type="date" value={period.from ?? ""} onChange={(e) => setPeriod({ from: e.target.value || undefined })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${ids}-to`}>{t("sd.stats.to")}</Label>
              <Input id={`${ids}-to`} type="date" value={period.to ?? ""} onChange={(e) => setPeriod({ to: e.target.value || undefined })} />
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </DialogShell>
  );
}
