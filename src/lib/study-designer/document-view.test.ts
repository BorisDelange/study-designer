import { describe, expect, it } from "vitest";
import { getStudyDesignerLabels } from "@/lib/i18n";
import { createExampleProtocol } from "./example-study";
import { exportToMarkdown } from "./export-markdown";
import { documentLabels, documentProtocol } from "./document-view";
import { DEFAULT_TEMPLATE } from "./protocol-template";
import { removeField, removePage, updateField, updatePage } from "./template-edit";

const labels = getStudyDesignerLabels("en");
const t = (key: string) => labels[key] ?? key;

/** A call's template: Context renamed, the primary objective renamed, the timeline and the analyses left out. */
const call = (() => {
  let tpl = updatePage(DEFAULT_TEMPLATE, "context", { label: { fr: "État de l'art", en: "State of the art" } });
  tpl = updateField(tpl, "primary-objective", { label: { fr: "Question", en: "Research question" } });
  tpl = removePage(tpl, "timeline");
  return removeField(tpl, "analyses");
})();

describe("the built-in documents under a protocol's template", () => {
  it("write a protocol on the default template as before", () => {
    const p = createExampleProtocol();
    expect(documentProtocol(p)).toBe(p);
    expect(documentLabels(t, DEFAULT_TEMPLATE, "en")).toBe(t);
  });

  it("title what the template renamed with its new name", () => {
    const labelsOf = documentLabels(t, call, "en");
    expect(labelsOf("sd.nav.context")).toBe("State of the art");
    expect(labelsOf("sd.objectives.primaryObjective")).toBe("Research question");
    expect(labelsOf("sd.nav.objectives")).toBe(t("sd.nav.objectives"));
  });

  it("leave out what the template does not hold, keeping what the rest points to", () => {
    const p = { ...createExampleProtocol(), template: call };
    const view = documentProtocol(p);
    expect(view.timeline.phases).toEqual([]);
    expect(view.analysis.analyses).toEqual([]);
    expect(view.analysis.software).toBe(p.analysis.software);
    // The variables and concept sets stay: the page of variables is there.
    expect(view.variables).toBe(p.variables);
    expect(view.references).toBe(p.references);
    const md = exportToMarkdown(p, t, "en");
    expect(md).toContain("## State of the art");
    expect(md).toContain("### Research question");
    expect(md).not.toContain(`## ${t("sd.nav.timeline")}`);
  });
});
