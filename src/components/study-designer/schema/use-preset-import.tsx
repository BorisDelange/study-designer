import { useRef, useState, type ReactNode } from "react";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { ImportConflictDialog } from "@/components/ui/import-conflict-dialog";
import { DialogShell } from "@/components/ui/dialog-shell";
import { CatalogError } from "@/lib/study-designer/linkr-catalog";
import { LINKR_TARGET_VERSION } from "@/lib/study-designer/linkr-format";
import { PresetImportError, type ImportedPreset } from "@/lib/study-designer/linkr-preset-io";
import { findExistingPreset, presetAsCopy, presetAsReplacement } from "@/lib/study-designer/schema-presets";
import type { SchemaPresetSaved } from "@/lib/study-designer/types";

export interface PresetImportNotice {
  label: string;
  /** The schema holds parts Study Designer does not show (kept for export). */
  partial: boolean;
}

/**
 * Bringing a schema in, from a file or the catalog, on the protocols' model: one
 * already saved (same lineage, else same readable id) is asked about, Replace or
 * Keep both, in Linkr's `ImportConflictDialog`.
 */
export function usePresetImport(): {
  receive: (imported: ImportedPreset) => void;
  fail: (err: unknown) => void;
  notice: PresetImportNotice | null;
  clearNotice: () => void;
  dialogs: ReactNode;
} {
  const { state, dispatch, t } = useStudyDesigner();
  const [conflict, setConflict] = useState<{ incoming: ImportedPreset; existing: SchemaPresetSaved } | null>(null);
  const [notice, setNotice] = useState<PresetImportNotice | null>(null);
  const [error, setError] = useState<string | null>(null);
  // An install resolves after a network round trip: compare with the schemas saved by then.
  const presets = useRef(state.customSchemaPresets);
  presets.current = state.customSchemaPresets;

  function added(imported: ImportedPreset, preset: SchemaPresetSaved) {
    setNotice({ label: preset.label, partial: imported.unsupported.length > 0 });
  }

  function receive(imported: ImportedPreset) {
    const existing = findExistingPreset(presets.current, imported.preset);
    if (existing) {
      setConflict({ incoming: imported, existing });
      return;
    }
    dispatch({ type: "ADD_SCHEMA_PRESET", preset: imported.preset });
    added(imported, imported.preset);
  }

  function fail(err: unknown) {
    if (err instanceof PresetImportError) {
      if (err.code === "wrong-type") setError(t("sd.schema.importWrongType"));
      else if (err.code === "too-new") {
        setError(t("sd.schema.importTooNew").replace("{version}", err.detail ?? "").replace("{target}", LINKR_TARGET_VERSION));
      } else setError(t("sd.schema.importInvalid"));
      return;
    }
    if (err instanceof CatalogError) {
      setError(t(err.kind === "network" ? "sd.schema.catalogNetworkError" : "sd.schema.installError"));
      return;
    }
    console.error("Schema import failed:", err);
    setError(t("sd.schema.importInvalid"));
  }

  const dialogs = (
    <>
      <ImportConflictDialog
        open={conflict !== null}
        onOpenChange={(open) => { if (!open) setConflict(null); }}
        title={t("sd.schema.conflictTitle")}
        description={conflict ? t("sd.schema.conflictDesc").replace("{name}", conflict.existing.label) : ""}
        cancelLabel={t("sd.dialog.cancel")}
        duplicateLabel={t("sd.import.keepBoth")}
        overwriteLabel={t("sd.import.overwrite")}
        onDuplicate={() => {
          if (!conflict) return;
          const copy = presetAsCopy(conflict.incoming.preset, presets.current, t("sd.project.copyLabel"));
          dispatch({ type: "ADD_SCHEMA_PRESET", preset: copy });
          added(conflict.incoming, copy);
        }}
        onOverwrite={() => {
          if (!conflict) return;
          const replacement = presetAsReplacement(conflict.incoming.preset, conflict.existing);
          dispatch({ type: "REPLACE_SCHEMA_PRESET", preset: replacement });
          added(conflict.incoming, replacement);
        }}
      />
      {/* No confirm action: the footer is a single Close button. */}
      <DialogShell
        open={error !== null}
        onOpenChange={(open) => { if (!open) setError(null); }}
        title={t("sd.schema.importErrorTitle")}
        description={error ?? ""}
      >
        {null}
      </DialogShell>
    </>
  );

  return { receive, fail, notice, clearNotice: () => setNotice(null), dialogs };
}
