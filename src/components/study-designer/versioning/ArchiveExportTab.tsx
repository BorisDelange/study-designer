import { useEffect, useState } from "react";
import { Download, Info, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InfoTip } from "../ui/InfoTip";
import {
  archiveFileName,
  buildArchive,
  emptyContents,
  selectAll,
  selectContents,
  totalCount,
  type ArchiveContents,
  type ArchiveSelection,
} from "@/lib/study-designer/archive";
import { downloadBlob } from "@/lib/study-designer/persistence";
import { loadAttachmentBytes, loadEntityAttachmentBytes, loadTemplateFiles } from "@/lib/study-designer/archive-store";
import ArchiveSelectionList from "./ArchiveSelectionList";

interface ArchiveExportTabProps {
  /** What this browser holds; null while it is read. */
  local: ArchiveContents | null;
  t: (key: string) => string;
  onError: (err: unknown) => void;
}

/** Linkr's export card: pick sections and elements (everything by default), download one ZIP. */
export default function ArchiveExportTab({ local, t, onError }: ArchiveExportTabProps) {
  const contents = local ?? emptyContents();
  const [selection, setSelection] = useState<ArchiveSelection>(() => selectAll(contents));
  const [exporting, setExporting] = useState(false);

  // Everything is picked again whenever what is stored changes (an import, a reload).
  useEffect(() => {
    if (local) setSelection(selectAll(local));
  }, [local]);

  const picked = selectContents(contents, selection);
  const pickedCount = totalCount(picked);

  async function handleDownload() {
    setExporting(true);
    try {
      // The protocols' files, and those of the templates' and cost tables' READMEs.
      const attachmentFiles = new Map([
        ...(await loadAttachmentBytes(picked.protocols)),
        ...(await loadEntityAttachmentBytes([...picked.templates.map((e) => e.template.attachments), ...picked.costReferences.map((e) => e.table.attachments)])),
      ]);
      const zip = await buildArchive(picked, { attachmentFiles, templateFiles: await loadTemplateFiles() });
      downloadBlob(new Blob([zip], { type: "application/zip" }), archiveFileName());
    } catch (err) {
      onError(err);
    } finally {
      setExporting(false);
    }
  }

  return (
    <Card className="h-full max-h-full gap-4">
      <CardHeader>
        <div className="flex items-center gap-1">
          <CardTitle className="text-sm">{t("sd.versioning.exportTitle")}</CardTitle>
          <InfoTip label={t("sd.versioning.exportHelp")}>{t("sd.versioning.exportDesc")}</InfoTip>
        </div>
        <div className="flex items-center gap-2 pt-1 text-xs text-muted-foreground">
          <button type="button" className="underline hover:text-foreground" onClick={() => setSelection(selectAll(contents))}>
            {t("sd.versioning.selectAll")}
          </button>
          <span>/</span>
          <button type="button" className="underline hover:text-foreground" onClick={() => setSelection(selectAll(emptyContents()))}>
            {t("sd.versioning.selectNone")}
          </button>
        </div>
      </CardHeader>
      {/* The list scrolls here, between the header and the download button. */}
      <CardContent className="min-h-0 flex-1 space-y-4 overflow-y-auto">
        {local === null ? (
          <Loader2 size={16} className="animate-spin text-muted-foreground" aria-label={t("sd.versioning.loading")} />
        ) : (
          <ArchiveSelectionList
            idPrefix="export"
            contents={contents}
            selection={selection}
            onChange={setSelection}
            t={t}
            emptyLabel={t("sd.versioning.nothingToExport")}
          />
        )}
        <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
          <Info size={14} className="mt-px shrink-0" />
          {t("sd.versioning.vocabulariesLeftOut")}
        </p>
      </CardContent>
      <div className="flex justify-end border-t px-6 pt-4">
        <Button onClick={handleDownload} disabled={exporting || local === null || pickedCount === 0} className="gap-1.5">
          {exporting ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
          {t("sd.versioning.download")}
        </Button>
      </div>
    </Card>
  );
}
