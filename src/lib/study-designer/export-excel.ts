import type { StudyProtocol } from "./types";
import { personAffiliation, professionLabel } from "./person";
import ExcelJS from "exceljs";
import { dataCollectionTableColumns, toSqlId } from "./data-collection";
import { localizedLabel } from "./localized-labels";
import { protocolTemplate, ownFieldsPage } from "./protocol-template";
import { fieldsPageOutput, type PageOutput } from "./fields-output";
import { stripMarkdown } from "./export-data";

const HEADER_FILL = {
  type: "pattern" as const,
  pattern: "solid" as const,
  fgColor: { argb: "FFE8E0F0" },
};

function styleHeader(sheet: any) {
  sheet.getRow(1).font = { bold: true };
  sheet.getRow(1).fill = HEADER_FILL;
}

export async function exportToExcel(
  protocol: StudyProtocol,
  t: (key: string) => string,
  /** The language of the labels written in each language (a variable's name). */
  locale = "fr",
): Promise<Blob> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Linkr Study Designer";
  wb.created = new Date();

  const { generalInfo: gi, objectives, variables, analysis, timeline, conceptSets, anchors, criteria, customSections } = protocol;

  // Helper: resolve anchor name from anchor ID
  const anchorName = (id: string) => {
    const a = anchors.find((x) => x.id === id);
    return (a && localizedLabel(a, "name", locale)) || id;
  };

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
      { header: t("sd.generalInfo.authorInstitution"), key: "affiliations", width: 40 },
      { header: t("sd.generalInfo.authorEmail"), key: "email", width: 30 },
      { header: "ORCID", key: "orcid", width: 25 },
    ];
    gi.authors.forEach((a) => authorsSheet.addRow({
      ...a,
      firstName: [a.title, a.firstName].map((x) => x?.trim()).filter(Boolean).join(" "),
      profession: professionLabel(a, t, locale),
      affiliations: personAffiliation(a, locale),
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
          name: localizedLabel(v, "name", locale),
          sqlId: v.sqlId || toSqlId(v.name),
          description: localizedLabel(v, "description", locale),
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
      tlSheet.addRow({ name: localizedLabel(p, "name", locale), startDate: p.startDate, endDate: p.endDate, description: localizedLabel(p, "description", locale) });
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
  // The protocol's own columns, then one per variable: the table the Data collection page
  // previews. Headers are identifiers; a header's note says what its column holds.
  const dcColumns = dataCollectionTableColumns(protocol, t, locale);
  if (dcColumns.length > 0) {
    const dcSheet = wb.addWorksheet(t("sd.export.dataCollection"));
    dcSheet.columns = dcColumns.map((col) => ({
      header: col.name,
      key: col.key,
      width: Math.max(14, col.name.length + 4),
    }));
    dcColumns.forEach((col, i) => {
      if (col.label && col.label !== col.name) dcSheet.getRow(1).getCell(i + 1).note = col.label;
    });
    styleHeader(dcSheet);
    dcSheet.views = [{ state: "frozen", ySplit: 1 }];
  }

  // ── The template's own fields (the app's data has its own sheets): a row per written field ──
  const pages = protocolTemplate(protocol)
    .sections.map((s) => ownFieldsPage(s))
    .map((s) => (s ? fieldsPageOutput(s, protocol.fields, t, locale) : null))
    .filter((o): o is PageOutput => o !== null);
  if (pages.length) {
    const sheet = wb.addWorksheet(t("sd.export.excelFields").slice(0, 31));
    sheet.columns = [
      { header: t("sd.export.excelPage"), key: "page", width: 25 },
      { header: t("sd.export.excelTab"), key: "tab", width: 20 },
      { header: t("sd.export.excelField"), key: "field", width: 30 },
      { header: t("sd.export.excelValue"), key: "value", width: 60 },
    ];
    for (const page of pages) {
      for (const part of page.parts) {
        for (const f of part.fields) {
          const value =
            f.kind === "list" ? f.items.join("\n") : f.kind === "table" ? [f.headers.join(" | "), ...f.rows.map((r) => r.join(" | "))].join("\n") : f.kind === "markdown" ? stripMarkdown(f.text) : f.text;
          sheet.addRow({ page: page.title, tab: part.title ?? "", field: f.label, value });
        }
      }
    }
    sheet.getColumn("value").alignment = { wrapText: true, vertical: "top" };
    styleHeader(sheet);
  }

  const buffer = await wb.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}
