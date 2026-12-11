import { useState, type ReactNode } from "react";
import { ChevronDown, ChevronRight, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormField } from "../ui/FormField";
import type { EventTableMapping, GenderValues, PatientTableMapping, SchemaMapping, VisitTableMapping } from "@/lib/study-designer/types";

interface SchemaMappingEditorProps {
  value: SchemaMapping;
  /** Omitted: the mapping is shown read-only. */
  onChange?: (next: SchemaMapping) => void;
  t: (key: string) => string;
}

type FieldSpec<K extends string> = { key: K; label: string; info: string };

const PATIENT_FIELDS: FieldSpec<keyof PatientTableMapping>[] = [
  { key: "table", label: "sd.schema.tableName", info: "sd.schema.tableNameInfo" },
  { key: "idColumn", label: "sd.schema.idColumn", info: "sd.schema.patientIdInfo" },
  { key: "birthDateColumn", label: "sd.schema.birthDateColumn", info: "sd.schema.birthDateInfo" },
  { key: "birthYearColumn", label: "sd.schema.birthYearColumn", info: "sd.schema.birthYearInfo" },
  { key: "genderColumn", label: "sd.schema.genderColumn", info: "sd.schema.genderInfo" },
  { key: "deathDateColumn", label: "sd.schema.deathDateColumn", info: "sd.schema.deathDateInfo" },
];

const VISIT_FIELDS: FieldSpec<keyof VisitTableMapping>[] = [
  { key: "table", label: "sd.schema.tableName", info: "sd.schema.tableNameInfo" },
  { key: "idColumn", label: "sd.schema.idColumn", info: "sd.schema.visitIdInfo" },
  { key: "patientIdColumn", label: "sd.schema.patientIdColumn", info: "sd.schema.patientIdColumnInfo" },
  { key: "startDateColumn", label: "sd.schema.startDateColumn", info: "sd.schema.startDateInfo" },
  { key: "endDateColumn", label: "sd.schema.endDateColumn", info: "sd.schema.endDateInfo" },
  { key: "careSiteColumn", label: "sd.schema.careSiteColumn", info: "sd.schema.careSiteInfo" },
];

const EVENT_FIELDS: FieldSpec<keyof EventTableMapping>[] = [
  { key: "table", label: "sd.schema.tableName", info: "sd.schema.tableNameInfo" },
  { key: "conceptIdColumn", label: "sd.schema.conceptIdColumn", info: "sd.schema.conceptIdInfo" },
  { key: "valueColumn", label: "sd.schema.valueColumn", info: "sd.schema.valueInfo" },
  { key: "dateColumn", label: "sd.schema.dateColumn", info: "sd.schema.dateInfo" },
  { key: "patientIdColumn", label: "sd.schema.patientIdColumn", info: "sd.schema.patientIdColumnInfo" },
  { key: "visitIdColumn", label: "sd.schema.visitIdColumn", info: "sd.schema.visitIdColumnInfo" },
];

const GENDER_FIELDS: FieldSpec<keyof GenderValues>[] = [
  { key: "male", label: "sd.schema.genderMale", info: "sd.schema.genderMaleInfo" },
  { key: "female", label: "sd.schema.genderFemale", info: "sd.schema.genderFemaleInfo" },
  { key: "unknown", label: "sd.schema.genderUnknown", info: "sd.schema.genderUnknownInfo" },
];

/**
 * A data model's mapping, table by table: patients, visits, event tables, the values
 * of the sex column. Edited on the data models page; read-only elsewhere.
 */
export default function SchemaMappingEditor({ value, onChange, t }: SchemaMappingEditorProps) {
  const readOnly = !onChange;
  const [open, setOpen] = useState<Record<string, boolean>>({ patient: true, visit: true });
  const toggle = (key: string) => setOpen((prev) => ({ ...prev, [key]: !prev[key] }));

  function update(changes: Partial<SchemaMapping>) {
    onChange?.({ ...value, ...changes });
  }

  function addEventTable() {
    let n = Object.keys(value.eventTables).length + 1;
    while (value.eventTables[`Event_${n}`]) n++;
    const name = `Event_${n}`;
    update({
      eventTables: {
        ...value.eventTables,
        [name]: {
          table: "",
          conceptIdColumn: "",
          valueColumn: "",
          valueStringColumn: "",
          dateColumn: "",
          patientIdColumn: value.patientTable.idColumn || "",
          visitIdColumn: value.visitTable.idColumn || "",
        },
      },
    });
    setOpen((prev) => ({ ...prev, events: true, [`event-${name}`]: true }));
  }

  function removeEventTable(key: string) {
    const next = { ...value.eventTables };
    delete next[key];
    update({ eventTables: next });
  }

  const group = (id: string, label: string, body: ReactNode, onRemove?: () => void, nested = false) => (
    <div className={nested ? "overflow-hidden rounded-md border" : "rounded-lg border bg-card"}>
      <div className={`flex items-center gap-2 py-2 ${nested ? "px-3" : "px-4"}`}>
        <button
          type="button"
          aria-expanded={!!open[id]}
          onClick={() => toggle(id)}
          className="flex items-center gap-1.5 rounded-sm text-sm font-medium text-foreground hover:text-foreground/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {open[id] ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          {label}
        </button>
        {onRemove && (
          <Button variant="ghost" size="icon-xs" className="ml-auto text-muted-foreground hover:text-destructive" aria-label={t("sd.schema.removeEventTable").replace("{name}", label)} onClick={onRemove}>
            <Trash2 size={14} />
          </Button>
        )}
      </div>
      {open[id] && <div className={nested ? "px-3 pb-3" : "px-4 pb-4"}>{body}</div>}
    </div>
  );

  const fields = <K extends string>(specs: FieldSpec<K>[], record: Record<K, string>, set: (key: K, v: string) => void, cols = "sm:grid-cols-2") => (
    <div className={`grid grid-cols-1 gap-3 ${cols}`}>
      {specs.map((f) => (
        <FormField key={f.key} label={t(f.label)} info={t(f.info)} value={record[f.key] ?? ""} onChange={(v) => set(f.key, v)} readOnly={readOnly} />
      ))}
    </div>
  );

  return (
    <div className="space-y-4">
      {group(
        "patient",
        t("sd.schema.patientTable"),
        fields(PATIENT_FIELDS, value.patientTable, (k, v) => update({ patientTable: { ...value.patientTable, [k]: v } })),
      )}
      {group(
        "visit",
        t("sd.schema.visitTable"),
        fields(VISIT_FIELDS, value.visitTable, (k, v) => update({ visitTable: { ...value.visitTable, [k]: v } })),
      )}
      {group(
        "events",
        t("sd.schema.eventTables"),
        <div className="space-y-3">
          {Object.entries(value.eventTables).map(([key, et]) => (
            <div key={key}>
              {group(
                `event-${key}`,
                key,
                fields(EVENT_FIELDS, et, (k, v) => update({ eventTables: { ...value.eventTables, [key]: { ...et, [k]: v } } })),
                readOnly ? undefined : () => removeEventTable(key),
                true,
              )}
            </div>
          ))}
          {!readOnly && (
            <Button variant="outline" className="w-full gap-1 border-dashed" onClick={addEventTable}>
              <Plus size={14} />
              {t("sd.schema.addEventTable")}
            </Button>
          )}
        </div>,
      )}
      {group(
        "gender",
        t("sd.schema.genderValues"),
        fields(GENDER_FIELDS, value.genderValues, (k, v) => update({ genderValues: { ...value.genderValues, [k]: v } }), "sm:grid-cols-3"),
      )}
    </div>
  );
}
