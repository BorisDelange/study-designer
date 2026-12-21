import { AlertTriangle, Download, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useStudyDesigner } from "./context/StudyDesignerContext";

/**
 * What the app says about this browser's storage, above the page: stored protocols it could not
 * read (kept aside, with a copy to download), and a save the browser refused (tried again on the
 * next change). Nothing when all is well.
 */
export default function StudyDesignerAppNotices() {
  const { storage, t, hydrated } = useStudyDesigner();
  if (!hydrated || !storage) return null;
  const { load, saveFailed, savingBlocked } = storage;

  const loadMessage = !load
    ? null
    : load.source === "unreadable"
      ? t(load.keptAside ? "sd.storage.unreadable" : "sd.storage.unreadableNoCopy")
      : load.skipped
        ? t(load.keptAside ? "sd.storage.skipped" : "sd.storage.skippedNoCopy").replace("{n}", String(load.skipped))
        : t("sd.storage.newer");

  if (!loadMessage && !saveFailed) return null;
  return (
    <div className="shrink-0 space-y-2 px-4 pt-3 lg:px-8">
      {loadMessage && (
        <div role="alert" className="flex items-start gap-3 rounded-lg border border-warning/40 bg-warning/10 px-4 py-3">
          <AlertTriangle size={16} className="mt-0.5 shrink-0 text-warning" />
          <p className="min-w-0 flex-1 text-sm text-foreground">{loadMessage}</p>
          <Button variant="outline" size="sm" className="shrink-0 gap-1 text-xs" onClick={storage.downloadStoredCopy}>
            <Download size={14} />
            {t("sd.storage.download")}
          </Button>
          {!savingBlocked && (
            <Button variant="ghost" size="icon-xs" aria-label={t("sd.dialog.close")} onClick={storage.dismissLoadNotice}>
              <X size={14} />
            </Button>
          )}
        </div>
      )}
      {saveFailed && (
        <div role="alert" className="flex items-start gap-3 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3">
          <AlertTriangle size={16} className="mt-0.5 shrink-0 text-destructive" />
          <p className="min-w-0 flex-1 text-sm text-foreground">{t("sd.storage.saveFailed")}</p>
        </div>
      )}
    </div>
  );
}
