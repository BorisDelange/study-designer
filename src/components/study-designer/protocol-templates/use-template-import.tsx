import { useRef, useState, type ReactNode } from "react";
import { localAttachmentIds } from "@/lib/study-designer/archive-store";
import { ErrorDialog } from "@/components/ui/error-dialog";
import { ImportConflictDialog } from "@/components/ui/import-conflict-dialog";
import { getStudyDesignerLabels } from "@/lib/i18n";
import { localizedText } from "@/lib/study-designer/protocol-template";
import {
  compareVersions,
  currentVersion,
  partitionTemplateImport,
  templateAsCopy,
  templateAsReplacement,
  unpackTemplates,
  upsertLibraryTemplate,
  type LibraryTemplate,
  type TemplateImportConflict,
} from "@/lib/study-designer/protocol-template-library";
import type { CatalogEntry } from "@/lib/study-designer/linkr-catalog";
import type { EntryInstallState } from "../catalog/CatalogBrowser";
import { storeExportFiles } from "./template-files";
import { releaseEntityAttachments, storeEntityAttachmentBytes } from "@/lib/study-designer/archive-store";

/** The "copy" word in both languages, for the names of copies (a copy is named in each). */
export function copyLabels(): { fr: string; en: string } {
  return { fr: getStudyDesignerLabels("fr")["sd.ptpl.copy"], en: getStudyDesignerLabels("en")["sd.ptpl.copy"] };
}

/** A catalog entry against the library: here (same lineage) at its version, at an older one, or not here. */
export function templateEntryState(templates: LibraryTemplate[], entry: CatalogEntry): EntryInstallState {
  const installed = templates.find((e) => entry.lineageId && e.template.lineageId === entry.lineageId);
  if (!installed) return "new";
  return entry.version && compareVersions(entry.version, currentVersion(installed).version) > 0 ? "update" : "installed";
}

/**
 * Bringing protocol templates in, from a ZIP (picked, a repository's, a catalog entry's): each is
 * added with its Word files, or, when its lineage is here, asked about (Replace or Keep both).
 */
export function useTemplateImport({ templates, save, t, locale }: { templates: LibraryTemplate[]; save: (list: LibraryTemplate[]) => Promise<void>; t: (key: string) => string; locale: string }): {
  receive: (data: ArrayBuffer) => Promise<void>;
  dialogs: ReactNode;
} {
  const [conflicts, setConflicts] = useState<TemplateImportConflict[]>([]);
  const [error, setError] = useState<string | null>(null);
  const conflict = conflicts[0];
  // A read resolves after the network or the disk: compare with the library stored by then.
  const current = useRef(templates);
  current.current = templates;

  function guard(run: () => void | Promise<void>) {
    return Promise.resolve()
      .then(run)
      .catch((err) => {
        console.error("Template storage failed:", err);
        setError(t("sd.ptpl.storageError"));
      });
  }

  async function receive(data: ArrayBuffer) {
    let read: Awaited<ReturnType<typeof unpackTemplates>>;
    try {
      read = await unpackTemplates(data, await localAttachmentIds());
    } catch {
      setError(t("sd.ptpl.notATemplate"));
      return;
    }
    const { fresh, conflicts: found } = partitionTemplateImport(
      current.current,
      read.map((r) => r.entry),
    );
    await guard(async () => {
      for (const r of read) {
        await storeExportFiles(r.files);
        await storeEntityAttachmentBytes([r.entry.template.attachments], r.attachmentFiles);
      }
      if (fresh.length) await save([...current.current, ...fresh]);
      setConflicts(found);
    });
  }

  const dialogs = (
    <>
      <ImportConflictDialog
        open={conflict !== undefined}
        onOpenChange={(open) => {
          if (!open) setConflicts((c) => c.slice(1));
        }}
        title={t("sd.ptpl.conflictTitle")}
        description={conflict ? t("sd.ptpl.conflictDesc").replace("{name}", localizedText(conflict.incoming.template.name, locale)) : ""}
        cancelLabel={t("sd.dialog.cancel")}
        duplicateLabel={t("sd.import.keepBoth")}
        overwriteLabel={t("sd.import.overwrite")}
        onDuplicate={() => {
          if (conflict) void guard(() => save([...current.current, templateAsCopy(conflict.incoming, current.current, copyLabels())]));
        }}
        onOverwrite={() => {
          if (conflict)
            void guard(async () => {
              await save(upsertLibraryTemplate(current.current, templateAsReplacement(conflict.incoming, conflict.existing)));
              // The files the replaced template's README held and the new one does not.
              await releaseEntityAttachments((conflict.existing.template.attachments ?? []).map((a) => a.id));
            });
        }}
      />
      <ErrorDialog open={error !== null} onClose={() => setError(null)} title={t("sd.ptpl.errorTitle")} message={error ?? ""} />
    </>
  );

  return { receive, dialogs };
}
