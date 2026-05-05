import type { TextCriteriaConfig } from "@/lib/study-designer/types";

interface TextCriteriaFormProps {
  config: TextCriteriaConfig;
  onChange: (config: TextCriteriaConfig) => void;
  t: (key: string) => string;
}

export function TextCriteriaForm({ config, onChange, t }: TextCriteriaFormProps) {
  return (
    <div className="space-y-1">
      <label className="text-xs text-muted-foreground">{t("sd.criteria.textDescription")}</label>
      <textarea
        value={config.description}
        onChange={(e) => onChange({ ...config, description: e.target.value })}
        rows={2}
        className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
      />
    </div>
  );
}
