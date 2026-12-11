import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import UcumUnitPicker from "../../ui/UcumUnitPicker";
import {
  getConceptSetCategory,
  getConceptSetSubcategory,
  type ConceptSetLabelField,
} from "@/lib/study-designer/concept-sets";
import type { ConceptSet } from "@/lib/study-designer/types";

interface ConceptSetSettingsProps {
  set: ConceptSet;
  locale: string;
  readOnly: boolean;
  /** The categories of the protocol's sets, offered while typing one. */
  categories: string[];
  onLabel: (field: ConceptSetLabelField, value: string) => void;
  onChange: (changes: Partial<ConceptSet>) => void;
  t: (key: string) => string;
}

/** What a set carries besides its concepts: its category, subcategory, and the unit and values retained. */
export default function ConceptSetSettings({ set, locale, readOnly, categories, onLabel, onChange, t }: ConceptSetSettingsProps) {
  const number = (value: string) => (value === "" ? undefined : parseFloat(value));
  return (
    <div className="space-y-3 rounded-lg border border-border bg-card p-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="concept-set-category">{t("sd.conceptSets.category")}</Label>
          <Input
            id="concept-set-category"
            value={getConceptSetCategory(set, locale)}
            onChange={(e) => onLabel("category", e.target.value)}
            readOnly={readOnly}
            list="concept-set-categories"
          />
          <datalist id="concept-set-categories">
            {categories.map((c) => <option key={c} value={c} />)}
          </datalist>
        </div>
        <div className="space-y-2">
          <Label htmlFor="concept-set-subcategory">{t("sd.conceptSets.subcategory")}</Label>
          <Input
            id="concept-set-subcategory"
            value={getConceptSetSubcategory(set, locale)}
            onChange={(e) => onLabel("subcategory", e.target.value)}
            readOnly={readOnly}
          />
        </div>
      </div>
      <UcumUnitPicker
        value={set.retainedUnit || ""}
        label={t("sd.conceptSets.retainedUnit")}
        onChange={(code, label) => onChange({ retainedUnit: code, retainedUnitLabel: label })}
        readOnly={readOnly}
        t={t}
      />
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="concept-set-min">{t("sd.conceptSets.retainedValueMin")}</Label>
          <Input
            id="concept-set-min"
            type="number"
            value={set.retainedValueMin ?? ""}
            onChange={(e) => onChange({ retainedValueMin: number(e.target.value) })}
            readOnly={readOnly}
            placeholder="—"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="concept-set-max">{t("sd.conceptSets.retainedValueMax")}</Label>
          <Input
            id="concept-set-max"
            type="number"
            value={set.retainedValueMax ?? ""}
            onChange={(e) => onChange({ retainedValueMax: number(e.target.value) })}
            readOnly={readOnly}
            placeholder="—"
          />
        </div>
      </div>
    </div>
  );
}
