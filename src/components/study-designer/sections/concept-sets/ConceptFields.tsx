import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FieldInfo } from "../../ui/FormField";
import { domainOptions, STANDARD_CONCEPT_VALUES } from "@/lib/study-designer/concept-set-items";
import { formatConceptId, type CustomConceptIdError } from "@/lib/study-designer/custom-concepts";
import type { ConceptSetItem } from "@/lib/study-designer/types";

/** Radix Select has no empty value: this one stands for "no domain" / "non-standard". */
const NONE = "__none__";

export type ConceptFieldValues = ConceptSetItem["concept"];
export type ConceptFlag = "isExcluded" | "includeDescendants" | "includeMapped";
type TextKey = "conceptName" | "conceptId" | "vocabularyId" | "conceptClassId" | "conceptCode";

type T = (key: string) => string;

interface FieldsProps {
  concept: ConceptFieldValues;
  onChange: (changes: Partial<ConceptFieldValues>) => void;
  t: T;
}

/** A field's label, with its info icon when it has one: the same height either way, so fields side by side line up. */
function LabelRow({ htmlFor, label, info }: { htmlFor: string; label: string; info?: string }) {
  return (
    <div className="mb-1.5 flex min-h-6 items-center gap-1">
      <Label htmlFor={htmlFor}>{label}</Label>
      {info && <FieldInfo text={info} />}
    </div>
  );
}

function TextField({ concept, onChange, field, label, className, info, required }: FieldsProps & {
  field: TextKey;
  label: string;
  className?: string;
  info?: string;
  required?: boolean;
}) {
  return (
    <div className={className}>
      <LabelRow htmlFor={`concept-${field}`} label={label} info={info} />
      <Input
        id={`concept-${field}`}
        value={concept[field] ?? ""}
        onChange={(e) => onChange({ [field]: e.target.value })}
        className={field === "conceptId" || field === "conceptCode" ? "font-mono" : undefined}
        aria-required={required || undefined}
      />
    </div>
  );
}

function DomainField({ concept, onChange, t, className }: FieldsProps & { className?: string }) {
  return (
    <div className={className}>
      <LabelRow htmlFor="concept-domainId" label={t("sd.conceptSets.domainId")} />
      <Select value={concept.domainId || NONE} onValueChange={(v) => onChange({ domainId: v === NONE ? "" : v })}>
        <SelectTrigger id="concept-domainId" className="w-full"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE}>{t("sd.conceptSets.noDomain")}</SelectItem>
          {domainOptions(concept.domainId).map((d) => (
            <SelectItem key={d} value={d}>{d}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

/** Every field of an OHDSI concept, typed by hand: what the CONCEPT table holds. */
export function ConceptFields(props: FieldsProps) {
  const { concept, onChange, t } = props;
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
      <TextField {...props} field="conceptName" label={t("sd.conceptSets.conceptName")} className="sm:col-span-6" />
      <TextField {...props} field="conceptId" label={t("sd.conceptSets.conceptId")} className="sm:col-span-2" />
      <DomainField {...props} className="sm:col-span-2" />
      <div className="sm:col-span-2">
        <LabelRow htmlFor="concept-standardConcept" label={t("sd.conceptSets.standardConcept")} />
        <Select
          value={concept.standardConcept || NONE}
          onValueChange={(v) => onChange({ standardConcept: v === NONE ? "" : v })}
        >
          <SelectTrigger id="concept-standardConcept" className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>
            {STANDARD_CONCEPT_VALUES.map((s) => (
              <SelectItem key={s || NONE} value={s || NONE}>{t(`sd.conceptSets.standard.${s || "none"}`)}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <TextField {...props} field="vocabularyId" label={t("sd.conceptSets.vocabularyId")} className="sm:col-span-2" />
      <TextField {...props} field="conceptCode" label={t("sd.conceptSets.conceptCode")} className="sm:col-span-2" />
      <TextField {...props} field="conceptClassId" label={t("sd.conceptSets.conceptClassId")} className="sm:col-span-2" />
    </div>
  );
}

interface CustomConceptFieldsProps extends FieldsProps {
  /** Why the id is refused, shown under it; null when it is valid. */
  idError: CustomConceptIdError | null;
  /** The next free local id, offered when the field holds another one. */
  nextId: number | null;
}

/**
 * A local concept: what the protocol needs to name it (id in the OMOP local
 * band, name, domain) and where it comes from (local vocabulary and code).
 * No standard flag, class, descendants or mapped concepts: a local concept is
 * in no OHDSI hierarchy.
 */
export function CustomConceptFields({ concept, onChange, t, idError, nextId }: CustomConceptFieldsProps) {
  const props = { concept, onChange, t };
  const offerNext = nextId !== null && concept.conceptId.replace(/\s/g, "") !== String(nextId);
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
      <div className="sm:col-span-3">
        <LabelRow htmlFor="concept-conceptId" label={t("sd.conceptSets.conceptId")} info={t("sd.conceptSets.custom.idInfo")} />
        <Input
          id="concept-conceptId"
          value={concept.conceptId}
          onChange={(e) => onChange({ conceptId: e.target.value })}
          inputMode="numeric"
          className="font-mono"
          aria-invalid={idError ? true : undefined}
          aria-describedby={idError ? "concept-conceptId-error" : undefined}
        />
        {idError && (
          <p id="concept-conceptId-error" className="mt-1 text-xs text-destructive">
            {t(`sd.conceptSets.custom.error.${idError}`)}
          </p>
        )}
        {offerNext && (
          <Button
            type="button"
            variant="link"
            size="sm"
            className="h-auto px-0 text-xs"
            onClick={() => onChange({ conceptId: String(nextId) })}
          >
            {t("sd.conceptSets.custom.useNext").replace("{id}", formatConceptId(nextId!))}
          </Button>
        )}
        {nextId === null && <p className="mt-1 text-xs text-warning">{t("sd.conceptSets.custom.bandFull")}</p>}
      </div>
      <DomainField {...props} className="sm:col-span-3" />
      <TextField {...props} field="conceptName" label={t("sd.conceptSets.conceptName")} className="sm:col-span-6" required />
      <TextField
        {...props}
        field="vocabularyId"
        label={t("sd.conceptSets.vocabularyId")}
        className="sm:col-span-3"
        info={t("sd.conceptSets.custom.vocabularyInfo")}
      />
      <TextField
        {...props}
        field="conceptCode"
        label={t("sd.conceptSets.conceptCode")}
        className="sm:col-span-3"
        info={t("sd.conceptSets.custom.codeInfo")}
      />
    </div>
  );
}

/** The set's flags on one concept: exclude, descendants, mapped. */
export function ConceptFlags({ item, onChange, t, idPrefix = "concept" }: {
  item: Pick<ConceptSetItem, ConceptFlag>;
  /** Two sets of flags on one page (the dialog's tabs) need their own ids. */
  idPrefix?: string;
  onChange: (flag: ConceptFlag, value: boolean) => void;
  t: T;
}) {
  return (
    <div className="space-y-2 rounded-md border border-border px-3 py-2.5">
      {(["isExcluded", "includeDescendants", "includeMapped"] as const).map((key) => (
        <div key={key} className="flex items-center gap-2">
          <Checkbox id={`${idPrefix}-${key}`} checked={!!item[key]} onCheckedChange={(v) => onChange(key, v === true)} />
          <Label htmlFor={`${idPrefix}-${key}`} className="font-normal">{t(`sd.conceptSets.flag.${key}`)}</Label>
        </div>
      ))}
    </div>
  );
}
