import { useRef, useState, type ReactNode } from "react";
import { ErrorDialog } from "@/components/ui/error-dialog";
import { ImportConflictDialog } from "@/components/ui/import-conflict-dialog";
import { CatalogError } from "@/lib/study-designer/linkr-catalog";
import { LINKR_TARGET_VERSION } from "@/lib/study-designer/linkr-format";
import { PresetImportError, type ImportedPreset } from "@/lib/study-designer/linkr-preset-io";
import { findExistingPreset, presetAsCopy, presetAsReplacement } from "@/lib/study-designer/schema-presets";
import { upsertDataModel } from "@/lib/study-designer/data-model-library";
import type { SchemaPresetSaved } from "@/lib/study-designer/types";

export interface PresetImportNotice {
  label: string;
  /** The model holds parts Study Designer does not show (kept for export). */
  partial: boolean;
}

interface PresetImportOptions {
  models: SchemaPresetSaved[];
  /** Stores the whole library; throws when the browser refuses. */
  save: (models: SchemaPresetSaved[]) => Promise<void>;
  /** The browser refused to store. */
  onStorageError: () => void;
  t: (key: string) => string;
}

/**
 * Bringing a data model in, from a file or the catalog, on the protocols' model: one
 * already here (same lineage, else same readable id) is asked about, Replace or Keep
 * both, in Linkr's `ImportConflictDialog`.
 */
export function usePresetImport({ models, save, onStorageError, t }: PresetImportOptions): {
  receive: (imported: ImportedPreset) => void;
  fail: (err: unknown) => void;
  notice: PresetImportNotice | null;
  clearNotice: () => void;
  dialogs: ReactNode;
} {
  const [conflict, setConflict] = useState<{ incoming: ImportedPreset; existing: SchemaPresetSaved } | null>(null);
  const [notice, setNotice] = useState<PresetImportNotice | null>(null);
  const [error, setError] = useState<string | null>(null);
  // An install resolves after a network round trip: compare with the models stored by then.
  const current = useRef(models);
  current.current = models;

  async function store(next: SchemaPresetSaved[], imported: ImportedPreset, preset: SchemaPresetSaved) {
    try {
      await save(next);
    } catch (err) {
      console.error("Saving the data models failed:", err);
      onStorageError();
      return;
    }
    setNotice({ label: preset.label, partial: imported.unsupported.length > 0 });
  }

  function receive(imported: ImportedPreset) {
    const existing = findExistingPreset(current.current, imported.preset);
    if (existing) {
      setConflict({ incoming: imported, existing });
      return;
    }
    store([...current.current, imported.preset], imported, imported.preset);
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
    console.error("Data model import failed:", err);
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
          const copy = presetAsCopy(conflict.incoming.preset, current.current, t("sd.project.copyLabel"));
          store([...current.current, copy], conflict.incoming, copy);
        }}
        onOverwrite={() => {
          if (!conflict) return;
          const replacement = presetAsReplacement(conflict.incoming.preset, conflict.existing);
          store(upsertDataModel(current.current, replacement), conflict.incoming, replacement);
        }}
      />
      <ErrorDialog
        open={error !== null}
        onClose={() => setError(null)}
        title={t("sd.schema.importErrorTitle")}
        message={error}
      />
    </>
  );

  return { receive, fail, notice, clearNotice: () => setNotice(null), dialogs };
}
