import { describe, expect, it } from "vitest";
import { getStudyDesignerLabels } from "@/lib/i18n";
import { createDefaultProtocol } from "./defaults";
import { createExampleProtocol } from "./example-study";
import { exportToMarkdown } from "./export-markdown";

const labels = getStudyDesignerLabels("en");
const t = (key: string) => labels[key] ?? key;

describe("exportToMarkdown", () => {
  it("titles an empty protocol as untitled", () => {
    expect(exportToMarkdown(createDefaultProtocol(), t).split("\n")[0]).toBe(`# ${labels["sd.export.untitled"]}`);
  });

  it("uses only existing labels", () => {
    const md = exportToMarkdown(createExampleProtocol(), t);
    expect(md.match(/\bsd\.[\w.]+/g) ?? []).toEqual([]);
  });

  it("renders the example study stably", () => {
    expect(exportToMarkdown(createExampleProtocol(), t)).toMatchSnapshot();
  });
});
