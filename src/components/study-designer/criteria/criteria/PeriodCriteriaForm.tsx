import type { PeriodCriteriaConfig } from "@/lib/study-designer/types";
import { cn } from "@/lib/utils";
import { INPUT_CLASS } from "@/components/ui/input";

interface PeriodCriteriaFormProps {
  config: PeriodCriteriaConfig;
  onChange: (config: PeriodCriteriaConfig) => void;
  t: (key: string) => string;
}

export function PeriodCriteriaForm({ config, onChange, t }: PeriodCriteriaFormProps) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="space-y-1">
        <label className="text-xs text-muted-foreground">{t("sd.criteria.periodStart")}</label>
        <input
          type="date"
          value={config.startDate ?? ""}
          onChange={(e) => onChange({ ...config, startDate: e.target.value || undefined })}
          className={cn(INPUT_CLASS, "px-2 text-xs")}
        />
      </div>
      <div className="space-y-1">
        <label className="text-xs text-muted-foreground">{t("sd.criteria.periodEnd")}</label>
        <input
          type="date"
          value={config.endDate ?? ""}
          onChange={(e) => onChange({ ...config, endDate: e.target.value || undefined })}
          className={cn(INPUT_CLASS, "px-2 text-xs")}
        />
      </div>
    </div>
  );
}
