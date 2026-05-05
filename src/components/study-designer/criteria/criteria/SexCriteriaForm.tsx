import type { SexCriteriaConfig } from "@/lib/study-designer/types";

interface SexCriteriaFormProps {
  config: SexCriteriaConfig;
  onChange: (config: SexCriteriaConfig) => void;
  t: (key: string) => string;
}

export function SexCriteriaForm({ config, onChange, t }: SexCriteriaFormProps) {
  const options = [
    { value: "8507", labelKey: "sd.criteria.sexMale" },
    { value: "8532", labelKey: "sd.criteria.sexFemale" },
    { value: "0", labelKey: "sd.criteria.sexUnknown" },
  ];

  const toggle = (value: string) => {
    const values = config.values.includes(value)
      ? config.values.filter((v) => v !== value)
      : [...config.values, value];
    onChange({ ...config, values });
  };

  return (
    <div className="flex gap-2">
      {options.map((opt) => {
        const selected = config.values.includes(opt.value);
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => toggle(opt.value)}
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
  );
}
