import { localizedText, templateFields, templateSection, type ProtocolTemplate } from "@/lib/study-designer/protocol-template";
import type { TemplateProblem } from "@/lib/study-designer/template-edit";

/** One problem of the check, in words. */
export function problemText(p: TemplateProblem, t: (key: string) => string, locale: string, template: ProtocolTemplate): string {
  const pageName = (id: string) => templateSection(template, id, t, locale)?.label ?? id;
  switch (p.kind) {
    case "no-export-page":
      return t("sd.ptpl.problem.noExportPage");
    case "no-identity-page":
      return t("sd.ptpl.problem.noIdentityPage");
    case "page-id":
      return t("sd.ptpl.problem.pageId").replace("{id}", p.page);
    case "no-options":
      return t("sd.ptpl.problem.noOptions").replace("{id}", p.id).replace("{page}", pageName(p.page));
    case "empty-group":
      return t("sd.ptpl.problem.emptyGroup").replace("{id}", localizedText(template.groups.find((g) => g.id === p.id)?.label, locale) || p.id);
    case "no-tag": {
      const field = templateFields(template).find((f) => f.id === p.id);
      return t("sd.ptpl.problem.noTag").replace("{id}", localizedText(field?.label, locale) || p.id).replace("{page}", pageName(p.page));
    }
    case "missing-text":
      return t("sd.ptpl.problem.missingText")
        .replace("{what}", t(`sd.ptpl.target.${p.target}`))
        .replace("{id}", p.target === "page" ? pageName(p.id) : p.id)
        .replace("{lang}", t(`sd.ptpl.lang.${p.lang}`));
  }
}
