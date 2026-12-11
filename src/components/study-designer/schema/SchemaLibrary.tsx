import { useState } from "react";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import ConfirmDialog from "../ui/ConfirmDialog";
import { useApplySchema } from "./use-apply-schema";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CardGrid } from "@/components/ui/card-grid";
import { DialogShell } from "@/components/ui/dialog-shell";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { TruncatedText } from "@/components/ui/truncated-text";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { downloadBlob } from "@/lib/study-designer/persistence";
import { LINKR_TARGET_VERSION } from "@/lib/study-designer/linkr-format";
import { buildLinkrPresetZip, parsePresetFile, type ImportedPreset } from "@/lib/study-designer/linkr-preset-io";
import { stampAuthored } from "@/lib/user-profile";
import { createSchemaPreset, mappingOfPreset } from "@/lib/study-designer/schema-presets";
import type { SchemaPresetSaved } from "@/lib/study-designer/types";
import { cardMenuTriggerClass } from "@/lib/utils";
import { Check, Database, Download, MoreHorizontal, Pencil, Plus, Save, Trash2, Upload } from "lucide-react";

interface SchemaLibraryProps {
  onImported: (imported: ImportedPreset) => void;
  onImportFailed: (err: unknown) => void;
}

/**
 * The schemas saved in this browser, shared by every protocol: save the current
 * one, import one (a Linkr schema export, or a file Study Designer exported
 * before), export one for Linkr, rename, delete, use it for this protocol.
 */
export default function SchemaLibrary({ onImported, onImportFailed }: SchemaLibraryProps) {
  const { activeProject, state, dispatch, t } = useStudyDesigner();
  const applySchema = useApplySchema();
  const [saveOpen, setSaveOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [renameTarget, setRenameTarget] = useState<SchemaPresetSaved | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<SchemaPresetSaved | null>(null);

  if (!activeProject) return null;
  const presets = state.customSchemaPresets;
  const editMode = state.editMode;
  const lang = document.documentElement.lang || "fr";

  function handleSave() {
    const name = newName.trim();
    if (!name) return;
    dispatch({ type: "ADD_SCHEMA_PRESET", preset: createSchemaPreset(name, activeProject!.schema, presets, newDescription, stampAuthored()) });
    setSaveOpen(false);
    setNewName("");
    setNewDescription("");
  }

  function handleRename() {
    const label = renameValue.trim();
    if (!renameTarget || !label) return;
    dispatch({ type: "UPDATE_SCHEMA_PRESET", id: renameTarget.id, label });
    setRenameTarget(null);
  }

  function handleImport() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".zip,.json";
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      try {
        onImported(await parsePresetFile(file, lang));
      } catch (err) {
        onImportFailed(err);
      }
    };
    input.click();
  }

  async function handleExport(preset: SchemaPresetSaved) {
    try {
      const { blob, filename } = await buildLinkrPresetZip(preset);
      downloadBlob(blob, filename);
    } catch (err) {
      console.error("Schema export failed:", err);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <p className="text-sm text-muted-foreground">
          {t("sd.schema.libraryDesc").replace("{version}", LINKR_TARGET_VERSION)}
        </p>
        <div className="flex shrink-0 gap-2">
          <Button variant="outline" className="gap-1" onClick={handleImport}>
            <Upload size={14} />
            {t("sd.export.import")}
          </Button>
          <Button className="gap-1" onClick={() => setSaveOpen(true)}>
            <Save size={14} />
            {t("sd.schema.saveCurrent")}
          </Button>
        </div>
      </div>

      {presets.length === 0 ? (
        <Card>
          <EmptyState icon={Database} title={t("sd.schema.noSavedSchemas")} description={t("sd.schema.noSavedSchemasDesc")} />
        </Card>
      ) : (
        <CardGrid>
          {presets.map((preset) => {
            const inUse = activeProject.schema.presetId === preset.id;
            return (
              <Card key={preset.id} className="flex flex-col gap-3 p-4">
                <div className="flex items-start gap-2.5">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-teal-500/10">
                    <Database size={20} className="text-teal-600 dark:text-teal-400" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <TruncatedText text={preset.label} className="text-sm font-medium text-card-foreground" />
                    <div className="mt-1 flex flex-wrap gap-1">
                      {preset.linkr && <Badge variant="secondary">Linkr</Badge>}
                      {preset.version && <Badge variant="outline">v{preset.version}</Badge>}
                    </div>
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm" className={cardMenuTriggerClass} aria-label={t("sd.common.actions")}>
                        <MoreHorizontal size={14} />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => { setRenameTarget(preset); setRenameValue(preset.label); }}>
                        <Pencil size={14} />
                        {t("sd.project.rename")}
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => handleExport(preset)}>
                        <Download size={14} />
                        {t("sd.schema.exportForLinkr")}
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={() => setDeleteTarget(preset)} className="text-destructive focus:text-destructive">
                        <Trash2 size={14} className="text-destructive" />
                        {t("sd.schema.deletePreset")}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                {preset.description && (
                  <TruncatedText text={preset.description} lines={2} className="text-xs text-muted-foreground" />
                )}
                <div className="mt-auto flex items-center justify-end">
                  {inUse ? (
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <Check size={14} />
                      {t("sd.schema.inUse")}
                    </span>
                  ) : editMode ? (
                    <Button variant="outline" className="gap-1" onClick={() => applySchema(mappingOfPreset(preset))}>
                      <Plus size={14} />
                      {t("sd.schema.usePreset")}
                    </Button>
                  ) : null}
                </div>
              </Card>
            );
          })}
        </CardGrid>
      )}

      <DialogShell
        open={saveOpen}
        onOpenChange={setSaveOpen}
        title={t("sd.schema.saveCurrent")}
        onConfirm={handleSave}
        confirmLabel={t("sd.dialog.save")}
        confirmDisabled={!newName.trim()}
        cancelLabel={t("sd.dialog.cancel")}
      >
        <div className="space-y-2">
          <Label htmlFor="sd-schema-name">{t("sd.schema.presetName")}</Label>
          <Input
            id="sd-schema-name"
            autoFocus
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={t("sd.schema.presetNamePlaceholder")}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="sd-schema-description">{t("sd.schema.presetDescription")}</Label>
          <Textarea
            id="sd-schema-description"
            value={newDescription}
            onChange={(e) => setNewDescription(e.target.value)}
            rows={3}
          />
        </div>
      </DialogShell>

      <DialogShell
        open={renameTarget !== null}
        onOpenChange={(open) => { if (!open) setRenameTarget(null); }}
        title={t("sd.schema.renameTitle")}
        onConfirm={handleRename}
        confirmLabel={t("sd.dialog.save")}
        confirmDisabled={!renameValue.trim()}
        cancelLabel={t("sd.dialog.cancel")}
      >
        <div className="space-y-2">
          <Label htmlFor="sd-schema-rename">{t("sd.schema.presetName")}</Label>
          <Input id="sd-schema-rename" autoFocus value={renameValue} onChange={(e) => setRenameValue(e.target.value)} />
        </div>
      </DialogShell>

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) dispatch({ type: "DELETE_SCHEMA_PRESET", id: deleteTarget.id });
          setDeleteTarget(null);
        }}
        title={t("sd.schema.deletePreset")}
        message={t("sd.schema.deletePresetMessage").replace("{name}", deleteTarget?.label ?? "")}
        confirmLabel={t("sd.project.delete")}
        cancelLabel={t("sd.dialog.cancel")}
        variant="destructive"
      />
    </div>
  );
}
