import { useState } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  GripVertical,
  Power,
  Trash2,
  ChevronDown,
  ChevronRight,
  Cake,
  Calendar,
  Clock,
  HeartOff,
  User,
  Building2,
  Beaker,
  FileText,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import ConfirmDialog from "../ui/ConfirmDialog";
import { AgeCriteriaForm } from "./criteria/AgeCriteriaForm";
import { SexCriteriaForm } from "./criteria/SexCriteriaForm";
import { DeathCriteriaForm } from "./criteria/DeathCriteriaForm";
import { PeriodCriteriaForm } from "./criteria/PeriodCriteriaForm";
import { DurationCriteriaForm } from "./criteria/DurationCriteriaForm";
import { CareSiteCriteriaForm } from "./criteria/CareSiteCriteriaForm";
import { ConceptCriteriaForm } from "./criteria/ConceptCriteriaForm";
import { TextCriteriaForm } from "./criteria/TextCriteriaForm";
import type {
  CriterionNode,
  CriterionType,
  CriteriaConfig,
  AgeCriteriaConfig,
  SexCriteriaConfig,
  DeathCriteriaConfig,
  PeriodCriteriaConfig,
  DurationCriteriaConfig,
  CareSiteCriteriaConfig,
  ConceptCriteriaConfig,
  TextCriteriaConfig,
} from "@/lib/study-designer/types";

interface CriterionCardProps {
  node: CriterionNode;
  onUpdate: (id: string, changes: Partial<CriterionNode>) => void;
  onRemove: (id: string) => void;
  t: (key: string) => string;
  readOnly?: boolean;
}

// --- Icon & color mapping per criteria type ---

interface CriteriaTypeMeta {
  icon: LucideIcon;
  color: string;
  bgColor: string;
  borderColor: string;
}

const criteriaTypeMeta: Record<CriterionType, CriteriaTypeMeta> = {
  age: { icon: Cake, color: "text-orange-500 dark:text-orange-400", bgColor: "bg-orange-500/5", borderColor: "border-l-orange-500/50" },
  sex: { icon: User, color: "text-violet-500 dark:text-violet-400", bgColor: "bg-violet-500/5", borderColor: "border-l-violet-500/50" },
  death: { icon: HeartOff, color: "text-red-500 dark:text-red-400", bgColor: "bg-red-500/5", borderColor: "border-l-red-500/50" },
  period: { icon: Calendar, color: "text-amber-500 dark:text-amber-400", bgColor: "bg-amber-500/5", borderColor: "border-l-amber-500/50" },
  duration: { icon: Clock, color: "text-teal-500 dark:text-teal-400", bgColor: "bg-teal-500/5", borderColor: "border-l-teal-500/50" },
  care_site: { icon: Building2, color: "text-sky-500 dark:text-sky-400", bgColor: "bg-sky-500/5", borderColor: "border-l-sky-500/50" },
  concept: { icon: Beaker, color: "text-emerald-500 dark:text-emerald-400", bgColor: "bg-emerald-500/5", borderColor: "border-l-emerald-500/50" },
  text: { icon: FileText, color: "text-gray-500 dark:text-gray-400", bgColor: "bg-gray-500/5", borderColor: "border-l-gray-500/50" },
};

const criteriaTypeKeys: { value: CriterionType; labelKey: string }[] = [
  { value: "age", labelKey: "sd.criteria.type.age" },
  { value: "sex", labelKey: "sd.criteria.type.sex" },
  { value: "death", labelKey: "sd.criteria.type.death" },
  { value: "period", labelKey: "sd.criteria.type.period" },
  { value: "duration", labelKey: "sd.criteria.type.duration" },
  { value: "care_site", labelKey: "sd.criteria.type.care_site" },
  { value: "concept", labelKey: "sd.criteria.type.concept" },
  { value: "text", labelKey: "sd.criteria.type.text" },
];

function getDefaultConfig(type: CriterionType): CriteriaConfig {
  switch (type) {
    case "age": return { ageReference: "admission", min: undefined, max: undefined } as AgeCriteriaConfig;
    case "sex": return { values: [] } as SexCriteriaConfig;
    case "death": return { isDead: true, deathReference: "visit" } as DeathCriteriaConfig;
    case "period": return { startDate: undefined, endDate: undefined } as PeriodCriteriaConfig;
    case "duration": return { durationLevel: "visit", minDays: undefined, maxDays: undefined } as DurationCriteriaConfig;
    case "care_site": return { careSiteLevel: "visit_detail", items: [] } as CareSiteCriteriaConfig;
    case "concept": return { eventTableLabel: "", conceptIds: [], conceptNames: {} } as ConceptCriteriaConfig;
    case "text": return { description: "" } as TextCriteriaConfig;
  }
}

// --- Summary builder ---

function buildSummary(node: CriterionNode, t: (key: string) => string): string {
  const parts: string[] = [];
  if (node.exclude) parts.push(t("sd.criteria.operatorNot"));

  switch (node.type) {
    case "age": {
      const c = node.config as AgeCriteriaConfig;
      const ref = c.ageReference === "admission" ? t("sd.criteria.ageAdmission") : t("sd.criteria.ageCurrent");
      if (c.min != null && c.max != null) parts.push(`${ref} ${c.min}–${c.max}`);
      else if (c.min != null) parts.push(`${ref} ≥ ${c.min}`);
      else if (c.max != null) parts.push(`${ref} ≤ ${c.max}`);
      else parts.push(ref);
      break;
    }
    case "sex": {
      const c = node.config as SexCriteriaConfig;
      if (c.values.length > 0) {
        const labels = c.values.map((v) => v === "8507" ? t("sd.criteria.sexMale") : v === "8532" ? t("sd.criteria.sexFemale") : v);
        parts.push(labels.join(", "));
      } else parts.push(t("sd.criteria.type.sex"));
      break;
    }
    case "death": {
      const c = node.config as DeathCriteriaConfig;
      const status = c.isDead ? t("sd.criteria.deathDeceased") : t("sd.criteria.deathAlive");
      const ref = c.deathReference === "visit_detail" ? t("sd.criteria.deathVisitDetail") : t("sd.criteria.deathVisit");
      parts.push(`${status} (${ref.toLowerCase()})`);
      break;
    }
    case "period": {
      const c = node.config as PeriodCriteriaConfig;
      if (c.startDate && c.endDate) parts.push(`${c.startDate} → ${c.endDate}`);
      else if (c.startDate) parts.push(`≥ ${c.startDate}`);
      else if (c.endDate) parts.push(`≤ ${c.endDate}`);
      else parts.push(t("sd.criteria.type.period"));
      break;
    }
    case "duration": {
      const c = node.config as DurationCriteriaConfig;
      if (c.minDays != null || c.maxDays != null) {
        const range = c.minDays != null && c.maxDays != null ? `${c.minDays}–${c.maxDays}` : c.minDays != null ? `≥ ${c.minDays}` : `≤ ${c.maxDays}`;
        parts.push(`${range} days`);
      } else parts.push(t("sd.criteria.type.duration"));
      break;
    }
    case "care_site": {
      const c = node.config as CareSiteCriteriaConfig;
      const items = c.items ?? [];
      parts.push(items.length > 0 ? items.map((i) => i.label).join(", ") : t("sd.criteria.type.care_site"));
      break;
    }
    case "concept": {
      const c = node.config as ConceptCriteriaConfig;
      if (c.conceptIds.length > 0) {
        const names = c.conceptIds.slice(0, 3).map((id) => c.conceptNames[id] ?? String(id));
        parts.push(c.conceptIds.length > 3 ? `${names.join(", ")} (+${c.conceptIds.length - 3})` : names.join(", "));
      } else if (c.eventTableLabel) parts.push(c.eventTableLabel);
      else parts.push(t("sd.criteria.type.concept"));
      break;
    }
    case "text": {
      const c = node.config as TextCriteriaConfig;
      parts.push(c.description || t("sd.criteria.type.text"));
      break;
    }
  }
  return parts.join(" ");
}

// --- Config form dispatcher ---

function CriteriaConfigForm({
  type, config, onChange, t,
}: {
  type: CriterionType;
  config: CriteriaConfig;
  onChange: (config: CriteriaConfig) => void;
  t: (key: string) => string;
}) {
  switch (type) {
    case "age": return <AgeCriteriaForm config={config as AgeCriteriaConfig} onChange={onChange} t={t} />;
    case "sex": return <SexCriteriaForm config={config as SexCriteriaConfig} onChange={onChange} t={t} />;
    case "death": return <DeathCriteriaForm config={config as DeathCriteriaConfig} onChange={onChange} t={t} />;
    case "period": return <PeriodCriteriaForm config={config as PeriodCriteriaConfig} onChange={onChange} t={t} />;
    case "duration": return <DurationCriteriaForm config={config as DurationCriteriaConfig} onChange={onChange} t={t} />;
    case "care_site": return <CareSiteCriteriaForm config={config as CareSiteCriteriaConfig} onChange={onChange} t={t} />;
    case "concept": return <ConceptCriteriaForm config={config as ConceptCriteriaConfig} onChange={onChange} t={t} />;
    case "text": return <TextCriteriaForm config={config as TextCriteriaConfig} onChange={onChange} t={t} />;
    default: return null;
  }
}

export function CriterionCard({ node, onUpdate, onRemove, t, readOnly }: CriterionCardProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: node.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 50 : undefined,
  };

  const meta = criteriaTypeMeta[node.type];
  const Icon = meta.icon;

  return (
    <>
      <div
        ref={setNodeRef}
        style={style}
        className={cn(
          "rounded-lg border border-l-[3px] p-2.5 space-y-2",
          meta.bgColor, meta.borderColor,
          isDragging && "opacity-50",
          !node.enabled && "opacity-40",
        )}
      >
        <div className="flex items-center gap-1.5">
          {!readOnly && (
            <button
              type="button"
              className="cursor-grab touch-none text-muted-foreground hover:text-foreground"
              {...attributes}
              {...listeners}
            >
              <GripVertical className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setCollapsed(!collapsed)}
            className={cn("shrink-0", meta.color)}
          >
            {collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>

          {collapsed ? (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              className="flex items-center gap-1.5 flex-1 min-w-0 text-left"
            >
              <Icon className={cn("h-3.5 w-3.5 shrink-0", meta.color)} />
              <span className="text-xs font-medium truncate">{buildSummary(node, t)}</span>
            </button>
          ) : (
            <>
              {readOnly ? (
                <div className="flex items-center gap-1.5 flex-1 min-w-0">
                  <Icon className={cn("h-3.5 w-3.5 shrink-0", meta.color)} />
                  <span className="text-xs font-medium">{t(criteriaTypeKeys.find((k) => k.value === node.type)?.labelKey || "")}</span>
                </div>
              ) : (
                <select
                  value={node.type}
                  onChange={(e) => onUpdate(node.id, { type: e.target.value as CriterionType, config: getDefaultConfig(e.target.value as CriterionType) })}
                  className="h-7 flex-1 min-w-0 rounded-md border border-border bg-background px-2 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
                >
                  {criteriaTypeKeys.map(({ value, labelKey }) => (
                    <option key={value} value={value}>{t(labelKey)}</option>
                  ))}
                </select>
              )}
            </>
          )}

          {!readOnly && (
            <>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onUpdate(node.id, { exclude: !node.exclude })}
                  className={cn(
                    "rounded px-1.5 py-0.5 text-[10px] font-bold transition-colors",
                    node.exclude
                      ? "bg-red-500/10 text-red-500 dark:text-red-400"
                      : "text-muted-foreground/50 hover:text-muted-foreground",
                  )}
                >
                  {t("sd.criteria.operatorNot")}
                </button>
              </div>

              <button
                type="button"
                onClick={() => onUpdate(node.id, { enabled: !node.enabled })}
                className="h-6 w-6 flex items-center justify-center rounded hover:bg-accent transition-colors shrink-0"
              >
                <Power className={cn("h-3 w-3", node.enabled ? "text-foreground" : "text-muted-foreground")} />
              </button>

              <button
                type="button"
                onClick={() => setDeleteOpen(true)}
                className="h-6 w-6 flex items-center justify-center rounded hover:bg-accent transition-colors shrink-0"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </>
          )}
        </div>

        {!collapsed && (
          readOnly ? (
            <div className="text-xs text-foreground pl-5">{buildSummary(node, t)}</div>
          ) : (
            <CriteriaConfigForm
              type={node.type}
              config={node.config}
              onChange={(config) => onUpdate(node.id, { config })}
              t={t}
            />
          )
        )}
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title={t("sd.criteria.deleteTitle")}
        message={t("sd.criteria.deleteMessage")}
        onConfirm={() => onRemove(node.id)}
        confirmLabel={t("sd.criteria.deleteTitle")}
        cancelLabel="Cancel"
        variant="destructive"
      />
    </>
  );
}
