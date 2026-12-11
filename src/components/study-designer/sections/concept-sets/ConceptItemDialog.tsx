import { useState } from "react";
import { DialogShell } from "@/components/ui/dialog-shell";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cleanConceptItem, domainOptions, STANDARD_CONCEPT_VALUES } from "@/lib/study-designer/concept-set-items";
import type { ConceptSetItem } from "@/lib/study-designer/types";

/** Radix Select has no empty value: this one stands for "no domain" / "non-standard". */
const NONE = "__none__";

type ConceptFields = ConceptSetItem["concept"];
type ConceptFlag = "isExcluded" | "includeDescendants" | "includeMapped";

interface ConceptItemDialogProps {
  open: boolean;
  /** The concept to edit; a fresh empty one to add. */
  initial: ConceptSetItem | null;
  isNew: boolean;
  onSave: (item: ConceptSetItem) => void;
  onClose: () => void;
  t: (key: string) => string;
}

/** Every field of one concept of a set, which does not fit on a table row. */
export default function ConceptItemDialog({ open, initial, isNew, onSave, onClose, t }: ConceptItemDialogProps) {
  const [draft, setDraft] = useState<ConceptSetItem | null>(initial);
  const [seen, setSeen] = useState<ConceptSetItem | null>(initial);
  // Another concept to edit replaces the draft (React's "adjust state on prop change").
  if (initial !== seen) {
    setSeen(initial);
    setDraft(initial);
  }
  if (!draft) return null;

  const c = draft.concept;
  const setConcept = (changes: Partial<ConceptFields>) =>
    setDraft((d) => (d ? { ...d, concept: { ...d.concept, ...changes } } : d));
  const setFlag = (flag: ConceptFlag, value: boolean) => setDraft((d) => (d ? { ...d, [flag]: value } : d));

  const unchanged = initial !== null && JSON.stringify(cleanConceptItem(draft)) === JSON.stringify(cleanConceptItem(initial));
  const empty = !c.conceptName.trim() && !c.conceptId.trim();

  const textField = (key: "conceptName" | "conceptId" | "vocabularyId" | "conceptClassId" | "conceptCode", label: string, className?: string) => (
    <div className={className}>
      <Label htmlFor={`concept-${key}`} className="mb-1.5">{label}</Label>
      <Input
        id={`concept-${key}`}
        value={c[key] ?? ""}
        onChange={(e) => setConcept({ [key]: e.target.value })}
        className={key === "conceptId" || key === "conceptCode" ? "font-mono" : undefined}
      />
    </div>
  );

  const flag = (key: ConceptFlag, label: string) => (
    <div className="flex items-center gap-2">
      <Checkbox id={`concept-${key}`} checked={!!draft[key]} onCheckedChange={(v) => setFlag(key, v === true)} />
      <Label htmlFor={`concept-${key}`} className="font-normal">{label}</Label>
    </div>
  );

  return (
    <DialogShell
      open={open}
      onOpenChange={(o) => { if (!o) onClose(); }}
      kind="form"
      className="sm:max-w-xl"
      title={isNew ? t("sd.conceptSets.addConcept") : t("sd.conceptSets.editConcept")}
      onConfirm={() => onSave(cleanConceptItem(draft))}
      confirmLabel={isNew ? t("sd.conceptSets.add") : undefined}
      confirmDisabled={(!isNew && unchanged) || empty}
      dirtyTracked
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
        {textField("conceptName", t("sd.conceptSets.conceptName"), "sm:col-span-6")}
        {textField("conceptId", t("sd.conceptSets.conceptId"), "sm:col-span-2")}
        <div className="sm:col-span-2">
          <Label htmlFor="concept-domainId" className="mb-1.5">{t("sd.conceptSets.domainId")}</Label>
          <Select value={c.domainId || NONE} onValueChange={(v) => setConcept({ domainId: v === NONE ? "" : v })}>
            <SelectTrigger id="concept-domainId" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>{t("sd.conceptSets.noDomain")}</SelectItem>
              {domainOptions(c.domainId).map((d) => (
                <SelectItem key={d} value={d}>{d}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="concept-standardConcept" className="mb-1.5">{t("sd.conceptSets.standardConcept")}</Label>
          <Select
            value={c.standardConcept || NONE}
            onValueChange={(v) => setConcept({ standardConcept: v === NONE ? "" : v })}
          >
            <SelectTrigger id="concept-standardConcept" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              {STANDARD_CONCEPT_VALUES.map((s) => (
                <SelectItem key={s || NONE} value={s || NONE}>{t(`sd.conceptSets.standard.${s || "none"}`)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {textField("vocabularyId", t("sd.conceptSets.vocabularyId"), "sm:col-span-2")}
        {textField("conceptCode", t("sd.conceptSets.conceptCode"), "sm:col-span-2")}
        {textField("conceptClassId", t("sd.conceptSets.conceptClassId"), "sm:col-span-2")}
      </div>
      <div className="space-y-2 rounded-md border border-border px-3 py-2.5">
        {flag("isExcluded", t("sd.conceptSets.flag.isExcluded"))}
        {flag("includeDescendants", t("sd.conceptSets.flag.includeDescendants"))}
        {flag("includeMapped", t("sd.conceptSets.flag.includeMapped"))}
      </div>
    </DialogShell>
  );
}
