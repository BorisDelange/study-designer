import { useState } from "react";
import { AlertTriangle, Database, Library, RefreshCw, Save, Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DialogShell } from "@/components/ui/dialog-shell";
import { ErrorDialog } from "@/components/ui/error-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useDataModelLibrary } from "@/hooks/use-data-model-library";
import { getLocalizedPath, languages, type Locale } from "@/lib/i18n";
import { newDataModel, protocolDataModel } from "@/lib/study-designer/data-model-library";
import { mappingOfPreset } from "@/lib/study-designer/schema-presets";
import { createDefaultSchema } from "@/lib/study-designer/defaults";
import { stampAuthored } from "@/lib/user-profile";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { SectionHeader, SubsectionHeader } from "../ui/SectionHeader";
import DataModelSummary from "../schema/DataModelSummary";
import { useApplySchema } from "../schema/use-apply-schema";

/** The value the select shows for a mapping that is not one of the user's models. */
const CURRENT = "__current";
/** The default OMOP CDM v5.4 mapping, always offered so a protocol can go back to it. */
const DEFAULT = "__default";

function dataModelsPageHref(tab?: "catalog"): string {
  const lang = document.documentElement.lang;
  const path = getLocalizedPath("/data-models", (lang in languages ? lang : "fr") as Locale);
  return tab ? `${path}?tab=${tab}` : path;
}

/**
 * The data model the protocol uses: one of the user's models, managed on the data
 * models page, or the default OMOP CDM v5.4 mapping a new protocol starts on. The
 * protocol keeps a copy of its mapping (what the SQL and its backups read); when the
 * model changed since, it can take the new one.
 */
export default function SchemaSection() {
  const { activeProject, state, t } = useStudyDesigner();
  const { models, save } = useDataModelLibrary();
  const applySchema = useApplySchema();
  const [saveName, setSaveName] = useState<string | null>(null);
  const [storageError, setStorageError] = useState(false);

  if (!activeProject) return null;
  const schema = activeProject.schema;
  const editMode = state.editMode;
  const current = protocolDataModel(schema, models);
  const listed = current.kind === "library";
  const name = listed
    ? current.model.label
    : current.kind === "default"
      ? t("sd.dataModels.defaultName")
      : current.kind === "custom"
        ? t("sd.dataModels.customName")
        : schema.presetLabel || t("sd.dataModels.customName");

  function choose(id: string) {
    if (id === DEFAULT) {
      applySchema(createDefaultSchema());
      return;
    }
    const saved = models.find((m) => m.id === id);
    if (saved) applySchema(mappingOfPreset(saved));
  }

  function saveToLibrary() {
    const label = saveName?.trim();
    if (!label) return;
    const model = newDataModel(label, schema, models, "", stampAuthored());
    try {
      save([...models, model]);
    } catch (err) {
      console.error("Saving the data models failed:", err);
      setStorageError(true);
      return;
    }
    applySchema(model.mapping);
    setSaveName(null);
  }

  return (
    <div className="space-y-6">
      <SectionHeader title={t("sd.schema.title")} description={t("sd.schema.desc")} />

      <Card className="gap-4 p-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-sky-500/10">
              <Database size={20} className="text-sky-600 dark:text-sky-400" />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <Label htmlFor="sd-protocol-data-model" className="text-muted-foreground">{t("sd.dataModels.protocolModel")}</Label>
              {editMode ? (
                <Select value={listed ? current.model.id : current.kind === "default" ? DEFAULT : CURRENT} onValueChange={choose}>
                  <SelectTrigger id="sd-protocol-data-model" className="w-full max-w-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {!listed && current.kind !== "default" && <SelectItem value={CURRENT}>{name}</SelectItem>}
                    <SelectItem value={DEFAULT}>{t("sd.dataModels.defaultName")}</SelectItem>
                    {models.length > 0 && <SelectSeparator />}
                    {models.length > 0 && (
                      <SelectGroup>
                        <SelectLabel>{t("sd.dataModels.mineGroup")}</SelectLabel>
                        {models.map((m) => <SelectItem key={m.id} value={m.id}>{m.label}</SelectItem>)}
                      </SelectGroup>
                    )}
                  </SelectContent>
                </Select>
              ) : (
                <p id="sd-protocol-data-model" className="text-sm font-medium text-foreground">{name}</p>
              )}
            </div>
          </div>
          <Button variant="outline" className="shrink-0 gap-1" asChild>
            <a href={dataModelsPageHref()}>
              <Settings2 size={14} />
              {t("sd.dataModels.manage")}
            </a>
          </Button>
        </div>

        {listed && current.outdated && (
          <div role="status" className="flex flex-col gap-2 rounded-md border border-warning/40 bg-warning/5 p-3 text-sm sm:flex-row sm:items-center">
            <AlertTriangle size={16} className="shrink-0 text-warning" />
            <p className="min-w-0 flex-1">{t("sd.dataModels.outdated").replace("{name}", current.model.label)}</p>
            {editMode && (
              <Button variant="outline" className="shrink-0 gap-1" onClick={() => applySchema(current.model.mapping)}>
                <RefreshCw size={14} />
                {t("sd.dataModels.takeUpdate")}
              </Button>
            )}
          </div>
        )}
        {current.kind === "default" && (
          <div role="status" className="flex flex-col gap-2 rounded-md border bg-muted/40 p-3 text-sm sm:flex-row sm:items-center">
            <p className="min-w-0 flex-1 text-muted-foreground">{t("sd.dataModels.defaultNotice")}</p>
            <Button variant="outline" className="shrink-0 gap-1" asChild>
              <a href={dataModelsPageHref("catalog")}>
                <Library size={14} />
                {t("sd.dataModels.openCatalog")}
              </a>
            </Button>
          </div>
        )}
        {(current.kind === "custom" || current.kind === "missing") && (
          <div role="status" className="flex flex-col gap-2 rounded-md border bg-muted/40 p-3 text-sm sm:flex-row sm:items-center">
            <p className="min-w-0 flex-1 text-muted-foreground">
              {t(current.kind === "custom" ? "sd.dataModels.customNotice" : "sd.dataModels.missingNotice")}
            </p>
            {editMode && (
              <Button
                variant="outline"
                className="shrink-0 gap-1"
                onClick={() => setSaveName(current.kind === "missing" && schema.presetLabel ? schema.presetLabel : activeProject.generalInfo.acronym || activeProject.name)}
              >
                <Save size={14} />
                {t("sd.dataModels.saveToLibrary")}
              </Button>
            )}
          </div>
        )}
      </Card>

      <Card className="gap-4 p-4">
        <SubsectionHeader title={t("sd.dataModels.summaryTitle")} description={t("sd.dataModels.summaryDesc")} />
        <DataModelSummary mapping={schema} t={t} />
      </Card>

      <DialogShell
        open={saveName !== null}
        onOpenChange={(open) => { if (!open) setSaveName(null); }}
        title={t("sd.dataModels.saveToLibrary")}
        onConfirm={saveToLibrary}
        confirmLabel={t("sd.dialog.save")}
        confirmDisabled={!saveName?.trim()}
        cancelLabel={t("sd.dialog.cancel")}
      >
        <div className="space-y-2">
          <Label htmlFor="sd-data-model-save-name">{t("sd.dataModels.name")}</Label>
          <Input id="sd-data-model-save-name" autoFocus value={saveName ?? ""} onChange={(e) => setSaveName(e.target.value)} />
        </div>
      </DialogShell>

      <ErrorDialog
        open={storageError}
        onClose={() => setStorageError(false)}
        title={t("sd.dataModels.errorTitle")}
        message={t("sd.dataModels.storageError")}
      />
    </div>
  );
}
