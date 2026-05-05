import { useState } from "react";
import { Plus, X } from "lucide-react";
import { generateId } from "@/lib/study-designer/defaults";
import type { CareSiteCriteriaConfig, CareSiteItem } from "@/lib/study-designer/types";

interface CareSiteCriteriaFormProps {
  config: CareSiteCriteriaConfig;
  onChange: (config: CareSiteCriteriaConfig) => void;
  t: (key: string) => string;
}

export function CareSiteCriteriaForm({ config, onChange, t }: CareSiteCriteriaFormProps) {
  const [newLabel, setNewLabel] = useState("");

  const items: CareSiteItem[] = config.items ?? [];

  function addItem() {
    const label = newLabel.trim();
    if (!label) return;
    const item: CareSiteItem = { id: generateId(), label };
    onChange({ ...config, items: [...items, item] });
    setNewLabel("");
  }

  function removeItem(id: string) {
    onChange({ ...config, items: items.filter((i) => i.id !== id) });
  }

  function updateLabel(id: string, label: string) {
    onChange({ ...config, items: items.map((i) => (i.id === id ? { ...i, label } : i)) });
  }

  return (
    <div className="space-y-2">
      <div className="space-y-1">
        <label className="text-xs text-muted-foreground">{t("sd.criteria.durationLevel")}</label>
        <select
          value={config.careSiteLevel ?? "visit"}
          onChange={(e) => onChange({ ...config, careSiteLevel: e.target.value as "visit" | "visit_detail" })}
          className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
        >
          <option value="visit">{t("sd.criteria.durationVisit")}</option>
          <option value="visit_detail">{t("sd.criteria.durationVisitDetail")}</option>
        </select>
      </div>
      {items.length > 0 && (
        <div className="space-y-1">
          {items.map((item) => (
            <div key={item.id} className="flex items-center gap-1.5">
              <input
                type="text"
                value={item.label}
                onChange={(e) => updateLabel(item.id, e.target.value)}
                className="h-7 flex-1 rounded-md border border-border bg-background px-2 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
              />
              <button
                type="button"
                onClick={() => removeItem(item.id)}
                className="h-6 w-6 flex items-center justify-center rounded hover:bg-accent transition-colors shrink-0"
              >
                <X className="h-3 w-3 text-muted-foreground" />
              </button>
            </div>
          ))}
        </div>
      )}
      <div className="flex items-center gap-1.5">
        <input
          type="text"
          value={newLabel}
          onChange={(e) => setNewLabel(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addItem(); } }}
          placeholder={config.careSiteLevel === "visit_detail" ? t("sd.criteria.careSitePlaceholderVisitDetail") : t("sd.criteria.careSitePlaceholderVisit")}
          className="h-7 flex-1 rounded-md border border-dashed border-border bg-background px-2 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
        />
        <button
          type="button"
          onClick={addItem}
          className="h-6 w-6 flex items-center justify-center rounded hover:bg-accent transition-colors shrink-0"
        >
          <Plus className="h-3.5 w-3.5 text-muted-foreground" />
        </button>
      </div>
    </div>
  );
}
