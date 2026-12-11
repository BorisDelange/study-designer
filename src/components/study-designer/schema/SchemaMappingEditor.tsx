import { useState } from "react";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { FormField } from "../ui/FormField";
import { SCHEMA_PRESETS, getPresetMapping } from "./SchemaPresets";
import { useApplySchema } from "./use-apply-schema";
import { mappingOfPreset } from "@/lib/study-designer/schema-presets";
import type {
  SchemaMapping,
  SchemaPresetId,
  EventTableMapping,
  ConceptDictionaryMapping,
} from "@/lib/study-designer/types";
import { generateId } from "@/lib/study-designer/defaults";
import {
  ChevronDown,
  ChevronRight,
  Plus,
  Trash2,
  Settings,
} from "lucide-react";

interface SchemaMappingEditorProps {
  /** Opens the saved schemas (the tab beside this one). */
  onManagePresets: () => void;
}

export default function SchemaMappingEditor({ onManagePresets }: SchemaMappingEditorProps) {
  const { activeProject, dispatch, state, t } = useStudyDesigner();
  const applySchema = useApplySchema();
  const readOnly = !state.editMode;
  const [expandedSections, setExpandedSections] = useState<
    Record<string, boolean>
  >({ patient: true, visit: true });

  if (!activeProject) return null;

  const schema = activeProject.schema;

  function updateSchema(changes: Partial<SchemaMapping>) {
    dispatch({
      type: "UPDATE_SECTION",
      projectId: activeProject!.id,
      section: "schema",
      data: { ...activeProject!.schema, ...changes },
    });
  }

  function handlePresetChange(presetId: string) {
    const customPreset = state.customSchemaPresets.find((p) => p.id === presetId);
    applySchema(customPreset ? mappingOfPreset(customPreset) : getPresetMapping(presetId as SchemaPresetId));
  }

  function toggleSection(key: string) {
    setExpandedSections((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function updatePatientField(field: string, value: string) {
    updateSchema({
      patientTable: { ...schema.patientTable, [field]: value },
      presetId: "custom",
      presetLabel: "Custom",
    });
  }

  function updateVisitField(field: string, value: string) {
    updateSchema({
      visitTable: { ...schema.visitTable, [field]: value },
      presetId: "custom",
      presetLabel: "Custom",
    });
  }

  function updateEventTable(
    key: string,
    field: string,
    value: string,
  ) {
    updateSchema({
      eventTables: {
        ...schema.eventTables,
        [key]: { ...schema.eventTables[key], [field]: value },
      },
      presetId: "custom",
      presetLabel: "Custom",
    });
  }

  function addEventTable() {
    const name = `Event_${Object.keys(schema.eventTables).length + 1}`;
    updateSchema({
      eventTables: {
        ...schema.eventTables,
        [name]: {
          table: "",
          conceptIdColumn: "",
          valueColumn: "",
          valueStringColumn: "",
          dateColumn: "",
          patientIdColumn: schema.patientTable.idColumn || "",
          visitIdColumn: schema.visitTable.idColumn || "",
        },
      },
      presetId: "custom",
      presetLabel: "Custom",
    });
    setExpandedSections((prev) => ({ ...prev, [`event-${name}`]: true }));
  }

  function removeEventTable(key: string) {
    const updated = { ...schema.eventTables };
    delete updated[key];
    updateSchema({
      eventTables: updated,
      presetId: "custom",
      presetLabel: "Custom",
    });
  }

  const SectionHeader = ({
    id,
    label,
    onRemove,
  }: {
    id: string;
    label: string;
    onRemove?: () => void;
  }) => (
    <div className="flex items-center gap-2 py-2">
      <button
        onClick={() => toggleSection(id)}
        className="flex items-center gap-1.5 text-sm font-medium text-foreground hover:text-violet-600 transition-colors"
      >
        {expandedSections[id] ? (
          <ChevronDown className="h-4 w-4" />
        ) : (
          <ChevronRight className="h-4 w-4" />
        )}
        {label}
      </button>
      {onRemove && (
        <button
          onClick={onRemove}
          className="ml-auto rounded p-1 text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Preset selector */}
      <div className="flex items-end gap-3">
        <div className="flex-1 min-w-[200px]">
          <label className="block text-sm font-medium text-foreground/80 mb-1">
            {t("sd.schema.preset")}
          </label>
          <div className="flex items-center gap-1.5">
            <select
              value={schema.presetId}
              onChange={(e) => handlePresetChange(e.target.value)}
              disabled={readOnly}
              className="flex-1 rounded-md border border-input bg-background px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/50 disabled:opacity-60"
            >
              {SCHEMA_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
              {state.customSchemaPresets.length > 0 && (
                <>
                  <option disabled>───</option>
                  {state.customSchemaPresets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </>
              )}
            </select>
            {!readOnly && (
              <button
                onClick={onManagePresets}
                className="shrink-0 rounded-md border border-input p-1.5 text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
                title={t("sd.schema.managePresets")}
              >
                <Settings className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Patient table */}
      <div className="rounded-lg border border-border bg-card">
        <div className="px-4">
          <SectionHeader id="patient" label={t("sd.schema.patientTable")} />
        </div>
        {expandedSections["patient"] && (
          <div className="px-4 pb-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField
              label={t("sd.schema.tableName")}
              info={t("sd.schema.tableNameInfo")}
              value={schema.patientTable.table}
              onChange={(v) => updatePatientField("table", v)}
              readOnly={readOnly}
            />
            <FormField
              label={t("sd.schema.idColumn")}
              info={t("sd.schema.patientIdInfo")}
              value={schema.patientTable.idColumn}
              onChange={(v) => updatePatientField("idColumn", v)}
              readOnly={readOnly}
            />
            <FormField
              label={t("sd.schema.birthDateColumn")}
              info={t("sd.schema.birthDateInfo")}
              value={schema.patientTable.birthDateColumn}
              onChange={(v) => updatePatientField("birthDateColumn", v)}
              readOnly={readOnly}
            />
            <FormField
              label={t("sd.schema.birthYearColumn")}
              info={t("sd.schema.birthYearInfo")}
              value={schema.patientTable.birthYearColumn}
              onChange={(v) => updatePatientField("birthYearColumn", v)}
              readOnly={readOnly}
            />
            <FormField
              label={t("sd.schema.genderColumn")}
              info={t("sd.schema.genderInfo")}
              value={schema.patientTable.genderColumn}
              onChange={(v) => updatePatientField("genderColumn", v)}
              readOnly={readOnly}
            />
            <FormField
              label={t("sd.schema.deathDateColumn")}
              info={t("sd.schema.deathDateInfo")}
              value={schema.patientTable.deathDateColumn}
              onChange={(v) => updatePatientField("deathDateColumn", v)}
              readOnly={readOnly}
            />
          </div>
        )}
      </div>

      {/* Visit table */}
      <div className="rounded-lg border border-border bg-card">
        <div className="px-4">
          <SectionHeader id="visit" label={t("sd.schema.visitTable")} />
        </div>
        {expandedSections["visit"] && (
          <div className="px-4 pb-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField
              label={t("sd.schema.tableName")}
              info={t("sd.schema.tableNameInfo")}
              value={schema.visitTable.table}
              onChange={(v) => updateVisitField("table", v)}
              readOnly={readOnly}
            />
            <FormField
              label={t("sd.schema.idColumn")}
              info={t("sd.schema.visitIdInfo")}
              value={schema.visitTable.idColumn}
              onChange={(v) => updateVisitField("idColumn", v)}
              readOnly={readOnly}
            />
            <FormField
              label={t("sd.schema.patientIdColumn")}
              info={t("sd.schema.patientIdColumnInfo")}
              value={schema.visitTable.patientIdColumn}
              onChange={(v) => updateVisitField("patientIdColumn", v)}
              readOnly={readOnly}
            />
            <FormField
              label={t("sd.schema.startDateColumn")}
              info={t("sd.schema.startDateInfo")}
              value={schema.visitTable.startDateColumn}
              onChange={(v) => updateVisitField("startDateColumn", v)}
              readOnly={readOnly}
            />
            <FormField
              label={t("sd.schema.endDateColumn")}
              info={t("sd.schema.endDateInfo")}
              value={schema.visitTable.endDateColumn}
              onChange={(v) => updateVisitField("endDateColumn", v)}
              readOnly={readOnly}
            />
            <FormField
              label={t("sd.schema.careSiteColumn")}
              info={t("sd.schema.careSiteInfo")}
              value={schema.visitTable.careSiteColumn}
              onChange={(v) => updateVisitField("careSiteColumn", v)}
              readOnly={readOnly}
            />
          </div>
        )}
      </div>

      {/* Event tables */}
      <div className="rounded-lg border border-border bg-card">
        <div className="px-4">
          <SectionHeader id="events" label={t("sd.schema.eventTables")} />
        </div>
        {expandedSections["events"] && (
          <div className="px-4 pb-4 space-y-3">
            {Object.entries(schema.eventTables).map(([key, et]) => (
              <div
                key={key}
                className="rounded-md border border-border overflow-hidden"
              >
                <div className="px-3">
                  <SectionHeader
                    id={`event-${key}`}
                    label={key}
                    onRemove={readOnly ? undefined : () => removeEventTable(key)}
                  />
                </div>
                {expandedSections[`event-${key}`] && (
                  <div className="px-3 pb-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <FormField
                      label={t("sd.schema.tableName")}
                      info={t("sd.schema.tableNameInfo")}
                      value={et.table}
                      onChange={(v) => updateEventTable(key, "table", v)}
                      readOnly={readOnly}
                    />
                    <FormField
                      label={t("sd.schema.conceptIdColumn")}
                      info={t("sd.schema.conceptIdInfo")}
                      value={et.conceptIdColumn}
                      onChange={(v) =>
                        updateEventTable(key, "conceptIdColumn", v)
                      }
                      readOnly={readOnly}
                    />
                    <FormField
                      label={t("sd.schema.valueColumn")}
                      info={t("sd.schema.valueInfo")}
                      value={et.valueColumn}
                      onChange={(v) =>
                        updateEventTable(key, "valueColumn", v)
                      }
                      readOnly={readOnly}
                    />
                    <FormField
                      label={t("sd.schema.dateColumn")}
                      info={t("sd.schema.dateInfo")}
                      value={et.dateColumn}
                      onChange={(v) =>
                        updateEventTable(key, "dateColumn", v)
                      }
                      readOnly={readOnly}
                    />
                    <FormField
                      label={t("sd.schema.patientIdColumn")}
                      info={t("sd.schema.patientIdColumnInfo")}
                      value={et.patientIdColumn}
                      onChange={(v) =>
                        updateEventTable(key, "patientIdColumn", v)
                      }
                      readOnly={readOnly}
                    />
                    <FormField
                      label={t("sd.schema.visitIdColumn")}
                      info={t("sd.schema.visitIdColumnInfo")}
                      value={et.visitIdColumn}
                      onChange={(v) =>
                        updateEventTable(key, "visitIdColumn", v)
                      }
                      readOnly={readOnly}
                    />
                  </div>
                )}
              </div>
            ))}
            {!readOnly && (
              <button
                onClick={addEventTable}
                className="inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
              >
                <Plus className="h-3 w-3" />
                {t("sd.schema.addEventTable")}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Gender values */}
      <div className="rounded-lg border border-border bg-card">
        <div className="px-4">
          <SectionHeader
            id="gender"
            label={t("sd.schema.genderValues")}
          />
        </div>
        {expandedSections["gender"] && (
          <div className="px-4 pb-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FormField
              label={t("sd.schema.genderMale")}
              info={t("sd.schema.genderMaleInfo")}
              value={schema.genderValues.male}
              onChange={(v) =>
                updateSchema({
                  genderValues: { ...schema.genderValues, male: v },
                  presetId: "custom",
                  presetLabel: "Custom",
                })
              }
              readOnly={readOnly}
            />
            <FormField
              label={t("sd.schema.genderFemale")}
              info={t("sd.schema.genderFemaleInfo")}
              value={schema.genderValues.female}
              onChange={(v) =>
                updateSchema({
                  genderValues: { ...schema.genderValues, female: v },
                  presetId: "custom",
                  presetLabel: "Custom",
                })
              }
              readOnly={readOnly}
            />
            <FormField
              label={t("sd.schema.genderUnknown")}
              info={t("sd.schema.genderUnknownInfo")}
              value={schema.genderValues.unknown}
              onChange={(v) =>
                updateSchema({
                  genderValues: { ...schema.genderValues, unknown: v },
                  presetId: "custom",
                  presetLabel: "Custom",
                })
              }
              readOnly={readOnly}
            />
          </div>
        )}
      </div>
    </div>
  );
}
