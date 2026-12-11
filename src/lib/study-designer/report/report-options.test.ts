import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_REPORT_EXPORT_OPTIONS,
  REPORT_OPTIONS_STORAGE_KEY,
  datedFileStem,
  loadReportExportOptions,
  normalizeReportExportOptions,
  reportFileName,
  saveReportExportOptions,
} from "./report-options";

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    clear: () => data.clear(),
  };
}

describe("report export options", () => {
  beforeEach(() => vi.stubGlobal("localStorage", memoryStorage()));
  afterEach(() => vi.unstubAllGlobals());

  it("starts from the defaults: sections flowing, all portrait, no date", () => {
    expect(loadReportExportOptions("p1")).toEqual({ sectionPageBreak: false, landscape: [], fileDate: "none" });
    expect(DEFAULT_REPORT_EXPORT_OPTIONS.fileDate).toBe("none");
  });

  it("keeps the choices per protocol", () => {
    saveReportExportOptions("p1", { sectionPageBreak: true, landscape: ["variables-table"], fileDate: "date" });
    saveReportExportOptions("p2", { sectionPageBreak: false, landscape: [], fileDate: "datetime" });
    expect(loadReportExportOptions("p1")).toEqual({ sectionPageBreak: true, landscape: ["variables-table"], fileDate: "date" });
    expect(loadReportExportOptions("p2").fileDate).toBe("datetime");
  });

  it("gives a protocol without choices the last ones used", () => {
    saveReportExportOptions("p1", { sectionPageBreak: true, landscape: ["gantt"], fileDate: "date" });
    expect(loadReportExportOptions("new")).toEqual({ sectionPageBreak: true, landscape: ["gantt"], fileDate: "date" });
    const stored = JSON.parse(localStorage.getItem(REPORT_OPTIONS_STORAGE_KEY)!);
    expect(stored.version).toBe(1);
    expect(Object.keys(stored.projects)).toEqual(["p1"]);
  });

  it("repairs what it cannot read, and keeps landscape keys it does not know", () => {
    expect(normalizeReportExportOptions({ sectionPageBreak: "yes", landscape: ["old-element", 3, "old-element"], fileDate: "weekly" })).toEqual({
      sectionPageBreak: false,
      landscape: ["old-element"],
      fileDate: "none",
    });
    expect(normalizeReportExportOptions(null)).toEqual(DEFAULT_REPORT_EXPORT_OPTIONS);
    localStorage.setItem(REPORT_OPTIONS_STORAGE_KEY, "not json");
    expect(loadReportExportOptions("p1")).toEqual(DEFAULT_REPORT_EXPORT_OPTIONS);
    localStorage.setItem(REPORT_OPTIONS_STORAGE_KEY, JSON.stringify({ version: 1, projects: { p1: { fileDate: "date" } } }));
    expect(loadReportExportOptions("p1")).toEqual({ ...DEFAULT_REPORT_EXPORT_OPTIONS, fileDate: "date" });
  });

  it("names the file with no date, the date, or the date and local time", () => {
    const now = new Date(2026, 10, 3, 23, 32, 12);
    expect(reportFileName("ases", "html", "none", now)).toBe("ases.html");
    expect(reportFileName("ases", "html", "date", now)).toBe("ases-2026-11-03.html");
    expect(reportFileName("ases", "pdf", "datetime", now)).toBe("ases-2026-11-03_23-32-12.pdf");
    expect(datedFileStem("ases", "datetime", new Date(2027, 0, 5, 4, 5, 6))).toBe("ases-2027-01-05_04-05-06");
  });
});
