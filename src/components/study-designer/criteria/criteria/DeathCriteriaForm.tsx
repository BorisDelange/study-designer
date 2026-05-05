import type { DeathCriteriaConfig } from "@/lib/study-designer/types";

interface DeathCriteriaFormProps {
  config: DeathCriteriaConfig;
  onChange: (config: DeathCriteriaConfig) => void;
  t: (key: string) => string;
}

export function DeathCriteriaForm({ config, onChange, t }: DeathCriteriaFormProps) {
  const statusOptions: { value: boolean; labelKey: string }[] = [
    { value: true, labelKey: "sd.criteria.deathDeceased" },
    { value: false, labelKey: "sd.criteria.deathAlive" },
  ];

  const referenceOptions: { value: "visit" | "visit_detail"; labelKey: string }[] = [
    { value: "visit", labelKey: "sd.criteria.deathVisit" },
    { value: "visit_detail", labelKey: "sd.criteria.deathVisitDetail" },
  ];

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        {statusOptions.map((opt) => {
          const selected = config.isDead === opt.value;
          return (
            <button
              key={String(opt.value)}
              type="button"
              onClick={() => onChange({ ...config, isDead: opt.value })}
              className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                selected
                  ? "border-violet-500 bg-violet-500/5 text-violet-600 dark:text-violet-400"
                  : "border-border text-muted-foreground hover:bg-muted/50"
              }`}
            >
              {t(opt.labelKey)}
            </button>
          );
        })}
      </div>
      <div className="space-y-1">
        <label className="text-xs text-muted-foreground">{t("sd.criteria.deathReference")}</label>
        <select
          value={config.deathReference ?? "visit"}
          onChange={(e) => onChange({ ...config, deathReference: e.target.value as "visit" | "visit_detail" })}
          className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
        >
          {referenceOptions.map((opt) => (
            <option key={opt.value} value={opt.value}>{t(opt.labelKey)}</option>
          ))}
        </select>
      </div>
    </div>
  );
}
