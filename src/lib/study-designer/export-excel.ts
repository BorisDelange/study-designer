import type { StudyProtocol } from "./types";
import ExcelJS from "exceljs";

const HEADER_FILL = {
  type: "pattern" as const,
  pattern: "solid" as const,
  fgColor: { argb: "FFE8E0F0" },
};

function styleHeader(sheet: any) {
  sheet.getRow(1).font = { bold: true };
  sheet.getRow(1).fill = HEADER_FILL;
}

/** Convert a variable name to a safe column identifier */
function toSqlId(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

export interface DataCollectionColumn {
  label: string;
  name: string;
}

export async function exportToExcel(
  protocol: StudyProtocol,
  t: (key: string) => string,
  dataCollectionColumns?: DataCollectionColumn[],
): Promise<Blob> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Linkr Study Designer";
  wb.created = new Date();

  const { generalInfo: gi, objectives, variables, analysis, timeline, conceptSets, anchors, criteria, customSections } = protocol;

  // Helper: resolve anchor name from anchor ID
  const anchorName = (id: string) => anchors.find((a) => a.id === id)?.name || id;

  // ── Summary sheet ──
  const summary = wb.addWorksheet(t("sd.export.summary"));
  summary.columns = [
    { header: t("sd.export.field"), key: "field", width: 30 },
    { header: t("sd.export.value"), key: "value", width: 60 },
  ];

  const addRow = (field: string, value: string) => {
    if (value) summary.addRow({ field, value });
  };

  addRow(t("sd.generalInfo.acronym"), gi.acronym);
  addRow(t("sd.generalInfo.studyTitle"), gi.title);
  addRow(t("sd.general.studyType"), gi.studyType ? (gi.studyType === "other" && gi.studyTypeOther ? gi.studyTypeOther : t(`sd.studyType.${gi.studyType}`)) : "");
  addRow(t("sd.general.version"), gi.version);
  addRow(t("sd.general.status"), gi.status ? t(`sd.status.${gi.status}`) : "");

  styleHeader(summary);

  // ── Authors sheet ──
  if (gi.authors.length > 0) {
    const authorsSheet = wb.addWorksheet(t("sd.general.authors"));
    authorsSheet.columns = [
      { header: t("sd.generalInfo.authorLastName"), key: "lastName", width: 20 },
      { header: t("sd.generalInfo.authorFirstName"), key: "firstName", width: 20 },
      { header: t("sd.generalInfo.authorRole"), key: "role", width: 20 },
      { header: t("sd.generalInfo.authorProfession"), key: "profession", width: 20 },
      { header: t("sd.generalInfo.authorInstitution"), key: "institution", width: 30 },
      { header: t("sd.generalInfo.authorEmail"), key: "email", width: 30 },
      { header: "ORCID", key: "orcid", width: 25 },
    ];
    gi.authors.forEach((a) => authorsSheet.addRow({
      ...a,
      profession: a.profession ? t(`sd.profession.${a.profession}`) : "",
    }));
    styleHeader(authorsSheet);
  }

  // ── Variables sheet ──
  if (variables.length > 0) {
    const varsSheet = wb.addWorksheet(t("sd.nav.variables"));
    varsSheet.columns = [
      { header: t("sd.variables.identifier"), key: "sqlId", width: 20 },
      { header: t("sd.variables.name"), key: "name", width: 25 },
      { header: t("sd.variables.description"), key: "description", width: 35 },
      { header: t("sd.variables.dataType"), key: "dataType", width: 15 },
      { header: t("sd.variables.unit"), key: "varUnit", width: 18 },
      { header: t("sd.variables.temporalAnchor"), key: "anchor", width: 20 },
      { header: t("sd.variables.timeWindowStart"), key: "start", width: 12 },
      { header: t("sd.variables.timeWindowEnd"), key: "end", width: 12 },
      { header: t("sd.variables.timeWindowUnit"), key: "twUnit", width: 18 },
      { header: t("sd.variables.aggregateFunction"), key: "agg", width: 15 },
    ];

    [...variables]
      .sort((a, b) => a.order - b.order)
      .forEach((v) => {
        varsSheet.addRow({
          name: v.name,
          sqlId: v.sqlId || toSqlId(v.name),
          description: v.description,
          dataType: v.dataType ? t(`sd.dataType.${v.dataType}`) : "",
          varUnit: v.unit,
          anchor: v.temporalAnchor ? anchorName(v.temporalAnchor) : "",
          start: v.timeWindowStart ?? "",
          end: v.timeWindowEnd ?? "",
          twUnit: (v.timeWindowStart != null || v.timeWindowEnd != null) && v.timeWindowUnit ? t(`sd.timeUnit.${v.timeWindowUnit}`) : "",
          agg: v.aggregateFunction ? t(`sd.agg.${v.aggregateFunction}`) : "",
        });
      });

    styleHeader(varsSheet);
  }

  // ── Timeline sheet ──
  if (timeline.phases.length > 0) {
    const tlSheet = wb.addWorksheet(t("sd.nav.timeline"));
    tlSheet.columns = [
      { header: t("sd.timeline.phaseName"), key: "name", width: 25 },
      { header: t("sd.general.startDate"), key: "startDate", width: 15 },
      { header: t("sd.general.endDate"), key: "endDate", width: 15 },
      { header: t("sd.variables.description"), key: "description", width: 50 },
    ];
    [...timeline.phases].sort((a, b) => a.order - b.order).forEach((p) => {
      tlSheet.addRow({ name: p.name, startDate: p.startDate, endDate: p.endDate, description: p.description });
    });
    styleHeader(tlSheet);
  }

  // ── Custom Sections sheet ──
  if (customSections.length > 0) {
    const csSheet = wb.addWorksheet(t("sd.nav.customSections"));
    csSheet.columns = [
      { header: t("sd.customSections.sectionTitle"), key: "title", width: 30 },
      { header: t("sd.variables.description"), key: "content", width: 60 },
    ];
    customSections.forEach((s) => {
      if (s.title || s.content) csSheet.addRow({ title: s.title, content: s.content });
    });
    styleHeader(csSheet);
  }

  // ── Data Collection sheet ──
  if (dataCollectionColumns && dataCollectionColumns.length > 0) {
    const dcSheet = wb.addWorksheet(t("sd.export.dataCollection"));

    // User-configured columns
    const fixedCols = dataCollectionColumns.map((col) => ({
      header: col.name,
      key: col.name,
      width: Math.max(14, col.name.length + 4),
    }));

    // Variable columns
    const sortedVars = [...variables].sort((a, b) => a.order - b.order);
    const varCols = sortedVars.map((v) => ({
      header: v.sqlId || toSqlId(v.name),
      key: v.sqlId || toSqlId(v.name),
      width: Math.max(14, (v.sqlId || toSqlId(v.name)).length + 4),
    }));

    dcSheet.columns = [...fixedCols, ...varCols];
    styleHeader(dcSheet);
  }

  const buffer = await wb.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}
