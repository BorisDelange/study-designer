import type { PeriodCriteriaConfig } from "@/lib/study-designer/types";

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
          className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
        />
      </div>
      <div className="space-y-1">
        <label className="text-xs text-muted-foreground">{t("sd.criteria.periodEnd")}</label>
        <input
          type="date"
          value={config.endDate ?? ""}
          onChange={(e) => onChange({ ...config, endDate: e.target.value || undefined })}
          className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
        />
      </div>
    </div>
  );
}
