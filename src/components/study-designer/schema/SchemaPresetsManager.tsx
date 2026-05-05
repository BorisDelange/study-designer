import { useState } from "react";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import ConfirmDialog from "../ui/ConfirmDialog";
import { generateId } from "@/lib/study-designer/defaults";
import type { SchemaMapping, SchemaPresetSaved } from "@/lib/study-designer/types";
import { Plus, Trash2, Download, Upload, Pencil, Check, X } from "lucide-react";

interface SchemaPresetsManagerProps {
  open: boolean;
  onClose: () => void;
  currentSchema: SchemaMapping;
}

export default function SchemaPresetsManager({ open, onClose, currentSchema }: SchemaPresetsManagerProps) {
  const { state, dispatch, t } = useStudyDesigner();
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingLabel, setEditingLabel] = useState("");
  const [deleteId, setDeleteId] = useState<string | null>(null);

  if (!open) return null;

  const presets = state.customSchemaPresets;

  function handleSaveCurrent() {
    if (!newName.trim()) return;
    const preset: SchemaPresetSaved = {
      id: generateId(),
      label: newName.trim(),
      mapping: JSON.parse(JSON.stringify(currentSchema)),
    };
    dispatch({ type: "ADD_SCHEMA_PRESET", preset });
    setNewName("");
  }

  function handleRename(id: string) {
    if (!editingLabel.trim()) return;
    dispatch({ type: "UPDATE_SCHEMA_PRESET", id, label: editingLabel.trim() });
    setEditingId(null);
  }

  function handleDelete() {
    if (deleteId) {
      dispatch({ type: "DELETE_SCHEMA_PRESET", id: deleteId });
      setDeleteId(null);
    }
  }

  function handleExport(preset: SchemaPresetSaved) {
    const blob = new Blob([JSON.stringify({ label: preset.label, mapping: preset.mapping }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `schema-preset-${preset.label.replace(/[^a-zA-Z0-9_-]/g, "_")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleImport() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        const preset: SchemaPresetSaved = {
          id: generateId(),
          label: parsed.label || file.name.replace(".json", ""),
          mapping: parsed.mapping || parsed,
        };
        dispatch({ type: "ADD_SCHEMA_PRESET", preset });
      } catch {
        alert("Invalid preset JSON file");
      }
    };
    input.click();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative z-10 w-full max-w-lg rounded-lg border border-border bg-card shadow-xl mx-4 max-h-[80vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <h3 className="text-base font-semibold text-foreground">{t("sd.schema.presetsManager")}</h3>
          <button onClick={onClose} className="rounded p-1 text-muted-foreground hover:text-foreground transition-colors">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {/* Save current */}
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">{t("sd.schema.saveCurrentAsPreset")}</label>
            <div className="flex items-center gap-2">
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSaveCurrent()}
                placeholder={t("sd.schema.presetNamePlaceholder")}
                className="flex-1 rounded-md border border-border bg-background px-3 py-1.5 text-sm focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
              />
              <button
                onClick={handleSaveCurrent}
                disabled={!newName.trim()}
                className="inline-flex items-center gap-1 rounded-md bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 px-3 py-1.5 text-xs font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
              >
                <Plus className="h-3 w-3" />
                {t("sd.conceptSets.create")}
              </button>
            </div>
          </div>

          {/* Import */}
          <button
            onClick={handleImport}
            className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
          >
            <Upload className="h-3 w-3" />
            {t("sd.schema.importPreset")}
          </button>

          {/* Preset list */}
          {presets.length === 0 ? (
            <p className="text-sm text-muted-foreground italic py-4 text-center">{t("sd.schema.noCustomPresets")}</p>
          ) : (
            <div className="space-y-2">
              {presets.map((p) => (
                <div key={p.id} className="flex items-center gap-2 rounded-md border border-border p-3">
                  {editingId === p.id ? (
                    <>
                      <input
                        value={editingLabel}
                        onChange={(e) => setEditingLabel(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && handleRename(p.id)}
                        className="flex-1 rounded-md border border-border bg-background px-2 py-1 text-sm focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
                        autoFocus
                      />
                      <button onClick={() => handleRename(p.id)} className="rounded p-1 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 transition-colors">
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button onClick={() => setEditingId(null)} className="rounded p-1 text-muted-foreground hover:text-foreground transition-colors">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="flex-1 text-sm font-medium text-foreground truncate">{p.label}</span>
                      <button
                        onClick={() => { setEditingId(p.id); setEditingLabel(p.label); }}
                        className="rounded p-1 text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
                        title={t("sd.project.rename")}
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        onClick={() => handleExport(p)}
                        className="rounded p-1 text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
                        title={t("sd.schema.exportPreset")}
                      >
                        <Download className="h-3 w-3" />
                      </button>
                      <button
                        onClick={() => setDeleteId(p.id)}
                        className="rounded p-1 text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                        title={t("sd.schema.deletePreset")}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <ConfirmDialog
          open={deleteId !== null}
          onClose={() => setDeleteId(null)}
          onConfirm={handleDelete}
          title={t("sd.schema.deletePreset")}
          message={t("sd.schema.deletePresetMessage")}
          confirmLabel={t("sd.project.delete")}
          cancelLabel={t("sd.dialog.cancel")}
          variant="destructive"
        />
      </div>
    </div>
  );
}
