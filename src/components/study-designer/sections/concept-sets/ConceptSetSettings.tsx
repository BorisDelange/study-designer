import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import UcumUnitPicker from "../../ui/UcumUnitPicker";
import { InfoTip } from "../../ui/InfoTip";
import {
  CONCEPT_SET_LANGUAGES,
  conceptSetCategories,
  getConceptSetLabel,
  getConceptSetName,
  isConceptSetNameTaken,
  type ConceptSetLabelField,
  type ConceptSetLanguage,
} from "@/lib/study-designer/concept-sets";
import type { ConceptSet } from "@/lib/study-designer/types";
import { cn } from "@/lib/utils";

interface ConceptSetSettingsProps {
  set: ConceptSet;
  /** Every set of the protocol: for the categories offered and the names already taken. */
  sets: ConceptSet[];
  locale: string;
  readOnly: boolean;
  /** Puts the cursor in the name, for a set just created. */
  focusName?: boolean;
  onLabel: (lang: ConceptSetLanguage, field: ConceptSetLabelField, value: string) => void;
  onChange: (changes: Partial<ConceptSet>) => void;
  t: (key: string) => string;
}

/**
 * What a set carries besides its concepts: its labels, written in each language
 * (name, category, subcategory, description), then the unit and values retained.
 */
export default function ConceptSetSettings({ set, sets, locale, readOnly, focusName, onLabel, onChange, t }: ConceptSetSettingsProps) {
  const [lang, setLang] = useState<ConceptSetLanguage>(locale === "en" ? "en" : "fr");
  const number = (value: string) => (value === "" ? undefined : parseFloat(value));
  const label = (field: ConceptSetLabelField) => getConceptSetLabel(set, lang, field);
  const name = label("name");
  const nameTaken = isConceptSetNameTaken(sets, set.id, lang, name);
  // A language with no name of its own shows the other one: say which, in the field.
  const namePlaceholder = getConceptSetName(set, lang) || t("sd.conceptSets.namePlaceholder");

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-lg border border-border bg-card p-4">
        <div className="flex items-center gap-1">
          <h4 className="text-sm font-medium text-foreground">{t("sd.conceptSets.labels")}</h4>
          <InfoTip label={t("sd.conceptSets.labelsHelp")}>{t("sd.conceptSets.labelsHint")}</InfoTip>
          <div role="group" aria-label={t("sd.conceptSets.labelsLanguage")} className="ml-auto inline-flex rounded-md border border-input p-0.5">
            {CONCEPT_SET_LANGUAGES.map((l) => {
              const missing = !getConceptSetLabel(set, l, "name").trim();
              return (
                <button
                  key={l}
                  type="button"
                  aria-pressed={lang === l}
                  aria-label={t(`sd.conceptSets.language.${l}`)}
                  title={missing ? t("sd.conceptSets.nameMissing") : t(`sd.conceptSets.language.${l}`)}
                  onClick={() => setLang(l)}
                  className={cn(
                    "relative rounded px-2.5 py-0.5 text-xs font-medium text-muted-foreground hover:text-foreground",
                    lang === l && "bg-accent text-foreground",
                  )}
                >
                  {l.toUpperCase()}
                  {missing && <span aria-hidden className="absolute top-0.5 right-0.5 size-1.5 rounded-full bg-amber-500" />}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="concept-set-name">{t("sd.conceptSets.name")}</Label>
          <Input
            id="concept-set-name"
            lang={lang}
            value={name}
            onChange={(e) => onLabel(lang, "name", e.target.value)}
            readOnly={readOnly}
            autoFocus={focusName && !readOnly}
            placeholder={namePlaceholder}
            aria-invalid={nameTaken || undefined}
            aria-describedby={nameTaken ? "concept-set-name-taken" : undefined}
          />
          {nameTaken && (
            <p id="concept-set-name-taken" className="text-xs text-destructive">
              {t("sd.conceptSets.nameTaken")}
            </p>
          )}
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="concept-set-category">{t("sd.conceptSets.category")}</Label>
            <Input
              id="concept-set-category"
              lang={lang}
              value={label("category")}
              onChange={(e) => onLabel(lang, "category", e.target.value)}
              readOnly={readOnly}
              list={`concept-set-categories-${lang}`}
            />
            <datalist id={`concept-set-categories-${lang}`}>
              {conceptSetCategories(sets, lang).map((c) => <option key={c} value={c} />)}
            </datalist>
          </div>
          <div className="space-y-2">
            <Label htmlFor="concept-set-subcategory">{t("sd.conceptSets.subcategory")}</Label>
            <Input
              id="concept-set-subcategory"
              lang={lang}
              value={label("subcategory")}
              onChange={(e) => onLabel(lang, "subcategory", e.target.value)}
              readOnly={readOnly}
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="concept-set-description">{t("sd.conceptSets.detail.description")}</Label>
          <Textarea
            id="concept-set-description"
            lang={lang}
            value={label("shortDescription")}
            onChange={(e) => onLabel(lang, "shortDescription", e.target.value)}
            readOnly={readOnly}
            rows={2}
          />
        </div>
      </div>

      <div className="space-y-3 rounded-lg border border-border bg-card p-4">
        <UcumUnitPicker
          value={set.retainedUnit || ""}
          label={t("sd.conceptSets.retainedUnit")}
          onChange={(code, unitLabel) => onChange({ retainedUnit: code, retainedUnitLabel: unitLabel })}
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
    </div>
  );
}
