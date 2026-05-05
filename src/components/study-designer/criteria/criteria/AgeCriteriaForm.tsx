import type { AgeCriteriaConfig } from "@/lib/study-designer/types";

interface AgeCriteriaFormProps {
  config: AgeCriteriaConfig;
  onChange: (config: AgeCriteriaConfig) => void;
  t: (key: string) => string;
}

export function AgeCriteriaForm({ config, onChange, t }: AgeCriteriaFormProps) {
  const referenceOptions: { value: AgeCriteriaConfig["ageReference"]; labelKey: string }[] = [
    { value: "admission", labelKey: "sd.criteria.ageAdmission" },
    { value: "current", labelKey: "sd.criteria.ageCurrent" },
  ];

  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <label className="text-xs text-muted-foreground">{t("sd.criteria.ageReference")}</label>
        <div className="flex gap-2">
          {referenceOptions.map((opt) => {
            const selected = config.ageReference === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChange({ ...config, ageReference: opt.value })}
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
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">{t("sd.criteria.ageMin")}</label>
          <input
            type="number"
            value={config.min ?? ""}
            onChange={(e) => onChange({ ...config, min: e.target.value ? Number(e.target.value) : undefined })}
            placeholder="0"
            className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
          />
        </div>
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">{t("sd.criteria.ageMax")}</label>
          <input
            type="number"
            value={config.max ?? ""}
            onChange={(e) => onChange({ ...config, max: e.target.value ? Number(e.target.value) : undefined })}
            placeholder="120"
            className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
          />
        </div>
      </div>
    </div>
  );
}
