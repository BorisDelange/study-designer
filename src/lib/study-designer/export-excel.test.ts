import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { dataCollectionTableColumns } from "./data-collection";
import { createExampleProtocol } from "./example-study";
import { exportToExcel } from "./export-excel";
import type { StudyProtocol } from "./types";

const t = (key: string) => (key === "sd.export.dataCollection" ? "Data collection" : key);

async function readWorkbook(protocol: StudyProtocol): Promise<ExcelJS.Workbook> {
  const blob = await exportToExcel(protocol, t);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await blob.arrayBuffer());
  return wb;
}

function headerRow(sheet: ExcelJS.Worksheet): string[] {
  const values = sheet.getRow(1).values as unknown[];
  return values.slice(1).map(String);
}

describe("exportToExcel: data collection sheet", () => {
  it("writes the same columns as the Data collection page, the protocol's own then the variables", async () => {
    const protocol = createExampleProtocol();
    const sheet = (await readWorkbook(protocol)).getWorksheet("Data collection")!;
    const expected = dataCollectionTableColumns(protocol, t).map((c) => c.name);
    expect(headerRow(sheet)).toEqual(expected);
    expect(expected.slice(0, 3)).toEqual(["patient_id", "hospitalization_id", "unit_stay_id"]);
    expect(expected.length).toBe(8 + protocol.variables.length);
    // The header's note says what the column holds.
    expect(sheet.getRow(1).getCell(1).note).toBe("sd.dataCollection.col.patientId");
  });

  it("follows the protocol's saved columns", async () => {
    const protocol = createExampleProtocol();
    protocol.dataCollection = { columns: [{ id: "c", name: "person_id", label: "Patient", kind: "patient_id" }] };
    protocol.variables = [];
    const sheet = (await readWorkbook(protocol)).getWorksheet("Data collection")!;
    expect(headerRow(sheet)).toEqual(["person_id"]);
  });

  it("has no data collection sheet when there is neither a column nor a variable", async () => {
    const protocol = createExampleProtocol();
    protocol.dataCollection = { columns: [] };
    protocol.variables = [];
    expect((await readWorkbook(protocol)).getWorksheet("Data collection")).toBeUndefined();
  });
});
