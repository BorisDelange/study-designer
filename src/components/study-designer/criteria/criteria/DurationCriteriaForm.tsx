import type { DurationCriteriaConfig, DurationUnit } from "@/lib/study-designer/types";

interface DurationCriteriaFormProps {
  config: DurationCriteriaConfig;
  onChange: (config: DurationCriteriaConfig) => void;
  t: (key: string) => string;
}

export function DurationCriteriaForm({ config, onChange, t }: DurationCriteriaFormProps) {
  const unit = config.durationUnit ?? "days";

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">{t("sd.criteria.durationLevel")}</label>
          <select
            value={config.durationLevel ?? "visit"}
            onChange={(e) => onChange({ ...config, durationLevel: e.target.value as "visit" | "visit_detail" })}
            className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
          >
            <option value="visit">{t("sd.criteria.durationVisit")}</option>
            <option value="visit_detail">{t("sd.criteria.durationVisitDetail")}</option>
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">{t("sd.criteria.durationUnit")}</label>
          <select
            value={unit}
            onChange={(e) => onChange({ ...config, durationUnit: e.target.value as DurationUnit })}
            className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
          >
            <option value="hours">{t("sd.criteria.durationHours")}</option>
            <option value="days">{t("sd.criteria.durationDays")}</option>
          </select>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">
            {unit === "hours" ? t("sd.criteria.durationMinHours") : t("sd.criteria.durationMinDays")}
          </label>
          <input
            type="number"
            value={config.minDays ?? ""}
            onChange={(e) => onChange({ ...config, minDays: e.target.value ? Number(e.target.value) : undefined })}
            placeholder="0"
            className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
          />
        </div>
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">
            {unit === "hours" ? t("sd.criteria.durationMaxHours") : t("sd.criteria.durationMaxDays")}
          </label>
          <input
            type="number"
            value={config.maxDays ?? ""}
            onChange={(e) => onChange({ ...config, maxDays: e.target.value ? Number(e.target.value) : undefined })}
            placeholder={unit === "hours" ? "720" : "365"}
            className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
          />
        </div>
      </div>
    </div>
  );
}
