import type { TextCriteriaConfig } from "@/lib/study-designer/types";
import { cn } from "@/lib/utils";
import { TEXTAREA_CLASS } from "@/components/ui/textarea";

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
        className={TEXTAREA_CLASS}
      />
    </div>
  );
}
