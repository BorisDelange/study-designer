import { useRef, useState, type ReactNode } from "react";
import { localAttachmentIds } from "@/lib/study-designer/archive-store";
import { ErrorDialog } from "@/components/ui/error-dialog";
import { ImportConflictDialog } from "@/components/ui/import-conflict-dialog";
import {
  costTableAsCopy,
  costTableAsReplacement,
  costTableName,
  partitionCostImport,
  unpackCostTables,
  upsertCostTable,
  type CostTableConflict,
  type LibraryCostTable,
  type ReadCostTable,
} from "@/lib/study-designer/cost-references";
import { releaseEntityAttachments, storeEntityAttachmentBytes } from "@/lib/study-designer/archive-store";
import { compareVersions } from "@/lib/study-designer/linkr-format";
import type { CatalogEntry } from "@/lib/study-designer/linkr-catalog";
import type { EntryInstallState } from "../catalog/CatalogBrowser";

/** A catalog entry against the list: here (same lineage) at its version, at an older one, or not here. */
export function costEntryState(tables: LibraryCostTable[], entry: CatalogEntry): EntryInstallState {
  const installed = tables.find((e) => entry.lineageId && e.table.lineageId === entry.lineageId);
  if (!installed) return "new";
  return entry.version && compareVersions(entry.version, installed.table.version) > 0 ? "update" : "installed";
}

/**
 * Bringing cost tables in from a ZIP (picked, a repository's, a catalog entry's): each added, or,
 * when its lineage is here, asked about (Replace or Keep both).
 */
export function useCostImport({ tables, save, t, locale }: { tables: LibraryCostTable[]; save: (list: LibraryCostTable[]) => Promise<void>; t: (key: string) => string; locale: string }): {
  receive: (data: ArrayBuffer) => Promise<void>;
  fail: (message: string) => void;
  dialogs: ReactNode;
} {
  const [conflicts, setConflicts] = useState<CostTableConflict[]>([]);
  const [error, setError] = useState<string | null>(null);
  const current = useRef(tables);
  current.current = tables;
  const conflict = conflicts[0];

  async function store(list: LibraryCostTable[]) {
    try {
      await save(list);
    } catch (err) {
      console.error("Saving the cost references failed:", err);
      setError(t("sd.cost.storageError"));
    }
  }

  async function receive(data: ArrayBuffer) {
    let read: ReadCostTable[];
    try {
      read = await unpackCostTables(data, await localAttachmentIds());
    } catch {
      setError(t("sd.cost.notACostTable"));
      return;
    }
    try {
      for (const r of read) await storeEntityAttachmentBytes([r.entry.table.attachments], r.attachmentFiles);
    } catch (err) {
      console.error("Storing a cost table's files failed:", err);
      setError(t("sd.cost.storageError"));
      return;
    }
    const { fresh, conflicts: found } = partitionCostImport(
      current.current,
      read.map((r) => r.entry),
    );
    if (fresh.length) store([...current.current, ...fresh]);
    setConflicts(found);
  }

  const dialogs = (
    <>
      <ImportConflictDialog
        open={conflict !== undefined}
        onOpenChange={(open) => {
          if (!open) setConflicts((c) => c.slice(1));
        }}
        title={t("sd.cost.conflictTitle")}
        description={conflict ? t("sd.cost.conflictDesc").replace("{name}", costTableName(conflict.incoming.table, locale)) : ""}
        cancelLabel={t("sd.dialog.cancel")}
        duplicateLabel={t("sd.import.keepBoth")}
        overwriteLabel={t("sd.import.overwrite")}
        onDuplicate={() => {
          if (conflict) store([...current.current, costTableAsCopy(conflict.incoming, { fr: "copie", en: "copy" })]);
        }}
        onOverwrite={() => {
          if (!conflict) return;
          store(upsertCostTable(current.current, costTableAsReplacement(conflict.incoming, conflict.existing)));
          // The files the replaced table's README held and the new one does not.
          void releaseEntityAttachments((conflict.existing.table.attachments ?? []).map((a) => a.id));
        }}
      />
      <ErrorDialog open={error !== null} onClose={() => setError(null)} title={t("sd.cost.errorTitle")} message={error ?? ""} />
    </>
  );

  return { receive, fail: setError, dialogs };
}
