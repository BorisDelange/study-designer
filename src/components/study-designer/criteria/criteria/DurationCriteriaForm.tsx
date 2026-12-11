import type { DurationCriteriaConfig, DurationUnit } from "@/lib/study-designer/types";
import { cn } from "@/lib/utils";
import { INPUT_CLASS } from "@/components/ui/input";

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
            className={cn(INPUT_CLASS, "px-2 text-xs")}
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
            className={cn(INPUT_CLASS, "px-2 text-xs")}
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
            className={cn(INPUT_CLASS, "px-2 text-xs")}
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
            className={cn(INPUT_CLASS, "px-2 text-xs")}
          />
        </div>
      </div>
    </div>
  );
}
