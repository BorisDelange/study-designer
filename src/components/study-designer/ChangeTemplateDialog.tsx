import { useEffect, useMemo, useState } from "react";
import { DialogShell } from "@/components/ui/dialog-shell";
import { useProtocolTemplates } from "@/hooks/use-protocol-templates";
import { DEFAULT_TEMPLATE_ID, localizedText, protocolTemplate, templateSection, withFieldDefaults, type ProtocolTemplate } from "@/lib/study-designer/protocol-template";
import { currentVersion, templateChange, defaultTemplateEntry, ownTemplates } from "@/lib/study-designer/protocol-template-library";
import type { StudyProtocol } from "@/lib/study-designer/types";
import { useStudyDesigner } from "./context/StudyDesignerContext";

/**
 * Changes a protocol's template, or moves it to its template's newer version: the template
 * picked, then what changes (pages gained and lost, values written in fields the new template
 * lacks, which stay in the protocol, shown apart on its Summary) before doing it.
 */
export default function ChangeTemplateDialog({ project, open, onOpenChange }: { project: StudyProtocol; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { dispatch, t, locale } = useStudyDesigner();
  const { templates } = useProtocolTemplates();
  const current = protocolTemplate(project);
  const defaults = defaultTemplateEntry(templates);
  const choices = useMemo(
    () => [{ id: DEFAULT_TEMPLATE_ID, template: currentVersion(defaultTemplateEntry(templates).entry) }, ...ownTemplates(templates).map((e) => ({ id: e.template.id, template: currentVersion(e) }))],
    [templates],
  );
  const [picked, setPicked] = useState(DEFAULT_TEMPLATE_ID);

  // Opens on the protocol's own template: its newer version, when there is one.
  useEffect(() => {
    if (!open) return;
    setPicked(choices.find((c) => c.template.lineageId === current.lineageId)?.id ?? DEFAULT_TEMPLATE_ID);
  }, [open, choices, current.lineageId]);

  const target: ProtocolTemplate | undefined = choices.find((c) => c.id === picked)?.template;
  const change = target ? templateChange(current, target, project.fields) : null;
  const same = !!target && target.lineageId === current.lineageId && target.version === current.version;
  const pageName = (tpl: ProtocolTemplate, id: string) => templateSection(tpl, id, t, locale)?.label ?? id;

  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      kind="form"
      title={t("sd.summary.changeTemplate")}
      description={t("sd.summary.changeTemplateDesc")}
      confirmLabel={t("sd.summary.changeTemplateConfirm")}
      confirmDisabled={!target || same}
      onConfirm={() => {
        if (!target) return;
        const template = target.id === DEFAULT_TEMPLATE_ID && !defaults.changed ? undefined : structuredClone(target);
        // The new template's default values fill what is still empty.
        dispatch({ type: "REPLACE_PROJECT", project: withFieldDefaults({ ...project, template }, target, locale) });
        onOpenChange(false);
      }}
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="sd-change-template" className="text-sm font-medium text-foreground/80">
            {t("sd.project.template")}
          </label>
          <select id="sd-change-template" value={picked} onChange={(e) => setPicked(e.target.value)} className="h-8 w-full rounded-md border border-input bg-transparent px-3 text-[13px]">
            {choices.map((c) => (
              <option key={c.id} value={c.id}>
                {localizedText(c.template.name, locale)} · v{c.template.version}
              </option>
            ))}
          </select>
          <p className="text-xs text-muted-foreground">
            {t("sd.summary.templateNow").replace("{name}", localizedText(current.name, locale)).replace("{version}", current.version)}
          </p>
        </div>
        {target && change && !same && (
          <div className="space-y-2 rounded-lg border bg-muted/30 p-3 text-sm" aria-live="polite">
            {change.added.length === 0 && change.removed.length === 0 && change.orphaned.length === 0 && <p className="text-muted-foreground">{t("sd.summary.changeNothing")}</p>}
            {change.added.length > 0 && (
              <p>
                <span className="font-medium">{t("sd.summary.changeAdded")}</span> {change.added.map((id) => pageName(target, id)).join(", ")}
              </p>
            )}
            {change.removed.length > 0 && (
              <p>
                <span className="font-medium">{t("sd.summary.changeRemoved")}</span> {change.removed.map((id) => pageName(current, id)).join(", ")}
              </p>
            )}
            {change.orphaned.length > 0 && <p className="text-amber-700 dark:text-amber-400">{t("sd.summary.changeOrphaned").replace("{n}", String(change.orphaned.length))}</p>}
          </div>
        )}
      </div>
    </DialogShell>
  );
}
