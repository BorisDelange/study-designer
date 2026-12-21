import { describe, expect, it } from "vitest";
import { createDefaultProtocol, createDefaultDataCollectionColumns } from "./defaults";
import { createExampleProtocol } from "./example-study";
import {
  FIRST_EXAMPLE_IDS,
  buildExampleRows,
  dataCollectionColumnLabel,
  dataCollectionTableColumns,
  normalizeDataCollection,
  toSqlId,
  variableDimensions,
  validateColumnName,
  type DataCollectionTableColumn,
  variableIdError,
} from "./data-collection";
import type { DataCollectionColumn, StudyProtocol, VariableDefinition } from "./types";

const t = (key: string) => `[${key}]`;

function variable(id: string, name: string, order: number, sqlId?: string): VariableDefinition {
  return {
    id,
    name,
    sqlId,
    description: "",
    role: "covariate",
    dataType: "continuous",
    variableType: "concept_set",
    excludedConceptIds: [],
    temporalAnchor: "",
    timeWindowUnit: "days",
    aggregateFunction: "",
    unit: "",
    order,
  } as VariableDefinition;
}

function col(name: string, kind: DataCollectionColumn["kind"], extra: Partial<DataCollectionColumn> = {}): DataCollectionColumn {
  return { id: name, name, label: "", kind, ...extra };
}

function tableCol(name: string, kind: DataCollectionTableColumn["kind"]): DataCollectionTableColumn {
  return { key: name, name, label: name, kind };
}

describe("variableIdError", () => {
  const variables = [
    { id: "v1", name: "Heart rate", sqlId: "hr" },
    { id: "v2", name: "Lactate max" },
  ];
  it("requires an identifier", () => {
    expect(variableIdError("  ", variables)).toBe("empty");
  });
  it("is a plain SQL identifier: letters, digits and _, not starting with a digit", () => {
    expect(variableIdError("hr 24", variables)).toBe("invalid");
    expect(variableIdError("24h", variables)).toBe("invalid");
    expect(variableIdError("hr_h24", variables)).toBeNull();
  });
  it("refuses one another variable has, its own or derived from its name", () => {
    expect(variableIdError("HR", variables)).toBe("duplicate");
    expect(variableIdError("lactate_max", variables)).toBe("duplicate");
    expect(variableIdError("hr", variables, "v1")).toBeNull();
  });
});

describe("default columns", () => {
  it("start with the three identifiers, then the dates, labels left to the translation", () => {
    const cols = createDefaultDataCollectionColumns();
    expect(cols.map((c) => [c.name, c.kind])).toEqual([
      ["patient_id", "patient_id"],
      ["hospitalization_id", "visit_id"],
      ["unit_stay_id", "visit_detail_id"],
      ["birth_date", "date"],
      ["hosp_admission_dt", "datetime"],
      ["hosp_discharge_dt", "datetime"],
      ["unit_admission_dt", "datetime"],
      ["unit_discharge_dt", "datetime"],
    ]);
    expect(cols.every((c) => c.label === "" && c.builtIn)).toBe(true);
    expect(new Set(cols.map((c) => c.id)).size).toBe(cols.length);
  });

  it("are given to a new protocol and to the example study", () => {
    expect(createDefaultProtocol().dataCollection.columns).toHaveLength(8);
    expect(createExampleProtocol().dataCollection.columns).toHaveLength(8);
  });
});

describe("dataCollectionColumnLabel", () => {
  it("prefers the user's label, then the translated default, then the name", () => {
    expect(dataCollectionColumnLabel(col("patient_id", "patient_id", { builtIn: "patientId", label: "  N° patient " }), t)).toBe("N° patient");
    expect(dataCollectionColumnLabel(col("patient_id", "patient_id", { builtIn: "patientId" }), t)).toBe("[sd.dataCollection.col.patientId]");
    expect(dataCollectionColumnLabel(col("care_site", "other"), t)).toBe("care_site");
  });
});

describe("normalizeDataCollection", () => {
  it("gives the default columns when the section is missing or malformed", () => {
    for (const raw of [undefined, null, "x", {}, { columns: "nope" }]) {
      expect(normalizeDataCollection(raw).columns.map((c) => c.name)).toEqual(createDefaultDataCollectionColumns().map((c) => c.name));
    }
  });

  it("keeps an empty list: the user removed every column", () => {
    expect(normalizeDataCollection({ columns: [] }).columns).toEqual([]);
  });

  it("repairs each column and drops what is not one", () => {
    const { columns } = normalizeDataCollection({
      columns: [
        { id: "a", name: "patient_id", label: "Patient", kind: "patient_id", builtIn: "patientId" },
        { name: "weird", kind: "blood_type", builtIn: "nope" },
        42,
        null,
      ],
    });
    expect(columns).toHaveLength(2);
    expect(columns[0]).toEqual({ id: "a", name: "patient_id", label: "Patient", kind: "patient_id", builtIn: "patientId" });
    expect(columns[1]).toMatchObject({ name: "weird", label: "", kind: "other" });
    expect(columns[1].id).toBeTruthy();
    expect(columns[1]).not.toHaveProperty("builtIn");
  });
});

describe("validateColumnName", () => {
  it("accepts a plain SQL identifier", () => {
    expect(validateColumnName("care_site_2", [])).toBeNull();
    expect(validateColumnName("_tmp", [])).toBeNull();
  });

  it("refuses an empty name, spaces, accents, a leading digit", () => {
    expect(validateColumnName("  ", [])).toBe("empty");
    expect(validateColumnName("care site", [])).toBe("invalid");
    expect(validateColumnName("unité", [])).toBe("invalid");
    expect(validateColumnName("2nd_visit", [])).toBe("invalid");
  });

  it("refuses a reserved word of SQL, the cohort view's name, and more than 63 characters", () => {
    expect(validateColumnName("group", [])).toBe("reserved");
    expect(validateColumnName("ORDER", [])).toBe("reserved");
    expect(validateColumnName("Cohort", [])).toBe("reserved");
    expect(validateColumnName("value", [])).toBeNull();
    expect(validateColumnName("a".repeat(63), [])).toBeNull();
    expect(validateColumnName("a".repeat(64), [])).toBe("tooLong");
  });

  it("refuses a name already taken, whatever its case", () => {
    expect(validateColumnName("Patient_ID", ["patient_id"])).toBe("duplicate");
    expect(validateColumnName(" patient_id ", ["patient_id"])).toBe("duplicate");
  });
});

describe("toSqlId", () => {
  it("turns a name into an identifier", () => {
    expect(toSqlId("Fréquence cardiaque (bpm)")).toBe("frequence_cardiaque_bpm");
    expect(toSqlId("  Âge  ")).toBe("age");
  });
});

describe("dataCollectionTableColumns", () => {
  it("lists the protocol's columns, then one per variable in the variables' order", () => {
    const protocol: StudyProtocol = {
      ...createDefaultProtocol(),
      dataCollection: {
        columns: [
          col("patient_id", "patient_id", { builtIn: "patientId" }),
          col("", "other"),
          col("care_site", "other", { label: "Unité" }),
        ],
      },
      variables: [variable("v2", "Lactate", 2), variable("v1", "Fréquence cardiaque", 1, "hr_max"), variable("v3", "  ", 3)],
    };
    const unset = variableDimensions(variable("x", "x", 0), [], t);
    expect(dataCollectionTableColumns(protocol, t)).toEqual([
      { key: "col:patient_id", name: "patient_id", label: "[sd.dataCollection.col.patientId]", kind: "patient_id" },
      { key: "col:care_site", name: "care_site", label: "Unité", kind: "other" },
      { key: "var:v1", name: "hr_max", label: "Fréquence cardiaque", kind: "variable", details: unset },
      { key: "var:v2", name: "lactate", label: "Lactate", kind: "variable", details: unset },
    ]);
  });
});

describe("variableDimensions", () => {
  const anchors = [{ id: "adm", name: "Admission", description: "", type: "admission", order: 0 }] as StudyProtocol["anchors"];

  it("gives what is measured, the anchor, the window and the aggregation", () => {
    const v = { ...variable("v", "Lactate", 0), conceptSetName: "Lactate", temporalAnchor: "adm", timeWindowStart: 0, timeWindowEnd: 24, timeWindowUnit: "hours", aggregateFunction: "max" } as VariableDefinition;
    expect(variableDimensions(v, anchors, t)).toEqual([
      { label: "[sd.variables.conceptSet]", value: "Lactate" },
      { label: "[sd.variables.temporalAnchor]", value: "Admission" },
      { label: "[sd.variables.timeWindow]", value: "0 → +24 [sd.timeUnit.hours]" },
      { label: "[sd.variables.aggregateFunction]", value: "[sd.agg.max]" },
    ]);
  });

  it("names the concept set in the page's language while the protocol holds it, else by the name kept", () => {
    const set = { id: "cs", name: "Heart rate", expression: { items: [] }, metadata: { translations: { fr: { name: "Fréquence cardiaque", category: "" }, en: { name: "Heart rate", category: "" } } } };
    const v = { ...variable("v", "FC", 0), conceptSetId: "cs", conceptSetName: "Heart rate" } as VariableDefinition;
    expect(variableDimensions(v, anchors, t, "fr", [set])[0].value).toBe("Fréquence cardiaque");
    expect(variableDimensions(v, anchors, t, "fr", [])[0].value).toBe("Heart rate");
  });

  it("names what a computed variable computes, and puts a dash where nothing is set", () => {
    const v = { ...variable("v", "Age", 0), variableType: "computed", computedKind: "age" } as VariableDefinition;
    expect(variableDimensions(v, anchors, t).map((d) => d.value)).toEqual(["[sd.variables.computedKind.age]", "—", "—", "—"]);
  });
});

describe("buildExampleRows", () => {
  it("gives 15 rows, one per unit stay, with sequential ids nested patient > hospitalization > stay", () => {
    const columns = [tableCol("patient_id", "patient_id"), tableCol("hosp", "visit_id"), tableCol("stay", "visit_detail_id"), tableCol("birth_date", "date"), tableCol("hr", "variable")];
    const rows = buildExampleRows(columns);
    expect(rows).toHaveLength(15);
    expect(rows.slice(0, 4).map((r) => r.values)).toEqual([
      { patient_id: 1001, hosp: 20001, stay: 300001, birth_date: null, hr: null },
      { patient_id: 1001, hosp: 20002, stay: 300002, birth_date: null, hr: null },
      { patient_id: 1001, hosp: 20002, stay: 300003, birth_date: null, hr: null },
      { patient_id: 1002, hosp: 20003, stay: 300004, birth_date: null, hr: null },
    ]);
    // Every stay is new; a hospitalization belongs to one patient only.
    expect(new Set(rows.map((r) => r.values.stay)).size).toBe(15);
    const patientOfVisit = new Map<unknown, unknown>();
    for (const r of rows) {
      if (patientOfVisit.has(r.values.hosp)) expect(patientOfVisit.get(r.values.hosp)).toBe(r.values.patient_id);
      patientOfVisit.set(r.values.hosp, r.values.patient_id);
    }
    // Some patients have several hospitalizations, some hospitalizations several stays.
    expect(new Set(rows.map((r) => r.values.patient_id)).size).toBeLessThan(new Set(rows.map((r) => r.values.hosp)).size);
    expect(new Set(rows.map((r) => r.values.hosp)).size).toBeLessThan(15);
  });

  it("is the same on every call", () => {
    const columns = [tableCol("patient_id", "patient_id"), tableCol("stay", "visit_detail_id")];
    expect(buildExampleRows(columns)).toEqual(buildExampleRows(columns));
  });

  it("gives one row per hospitalization when there is no unit stay column", () => {
    const rows = buildExampleRows([tableCol("patient_id", "patient_id"), tableCol("hosp", "visit_id")]);
    expect(new Set(rows.map((r) => r.values.hosp)).size).toBe(15);
    expect(rows[0].values).toEqual({ patient_id: FIRST_EXAMPLE_IDS.patient_id, hosp: FIRST_EXAMPLE_IDS.visit_id });
  });

  it("gives one row per patient when only patients are identified", () => {
    const rows = buildExampleRows([tableCol("patient_id", "patient_id"), tableCol("x", "other")], 5);
    expect(rows.map((r) => r.values)).toEqual([1001, 1002, 1003, 1004, 1005].map((id) => ({ patient_id: id, x: null })));
  });

  it("fills two columns of the same kind alike, and leaves empty rows without identifiers", () => {
    const [row] = buildExampleRows([tableCol("a", "patient_id"), tableCol("b", "patient_id")], 1);
    expect(row.values).toEqual({ a: 1001, b: 1001 });
    expect(buildExampleRows([tableCol("d", "datetime")], 3).map((r) => r.values)).toEqual([{ d: null }, { d: null }, { d: null }]);
  });
});
