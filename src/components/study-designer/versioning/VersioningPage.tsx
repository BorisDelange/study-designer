import { useCallback, useEffect, useState } from "react";
import { Download, HardDrive, Server, Upload } from "lucide-react";
import { ErrorDialog } from "@/components/ui/error-dialog";
import { PageContainer, PageHeader } from "@/components/ui/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUrlTab } from "@/hooks/use-url-tab";
import { isServerMode } from "@/lib/deployment";
import { cn } from "@/lib/utils";
import { emptyContents, type ArchiveContents } from "@/lib/study-designer/archive";
import { loadLocalContents, StoredStateUnreadableError } from "@/lib/study-designer/archive-store";
import ArchiveExportTab from "./ArchiveExportTab";
import ArchiveImportTab from "./ArchiveImportTab";

const TABS = ["export", "import"] as const;
type VersioningTab = (typeof TABS)[number];

interface VersioningPageProps {
  t: (key: string) => string;
  locale: string;
}

/**
 * Linkr's versioning page (`AppVersioningPage`): an Export tab that writes the archive of
 * everything and an Import tab that reads it back, through each kind's store (the browser's
 * client-only, the server's in server mode). No Git tab yet (docs/planning).
 */
export default function VersioningPage({ t, locale }: VersioningPageProps) {
  const server = isServerMode();
  const [tab, setTab] = useUrlTab<VersioningTab>({ key: "versioning", tabs: TABS, defaultTab: "export" });
  const [local, setLocal] = useState<ArchiveContents | null>(null);
  const [storageError, setStorageError] = useState<{ message: string; detail?: string } | null>(null);

  const fail = useCallback((err: unknown) => {
    console.error("Versioning page storage failed:", err);
    if (err instanceof StoredStateUnreadableError) setStorageError({ message: "sd.storage.unreadableWrite" });
    else setStorageError({ message: "sd.versioning.storageError", detail: err instanceof Error ? err.message : String(err) });
  }, []);

  const reload = useCallback(() => {
    loadLocalContents().then(setLocal, (err) => {
      fail(err);
      setLocal(emptyContents());
    });
  }, [fail]);

  useEffect(reload, [reload]);

  return (
    <PageContainer width="4xl" fill>
      <PageHeader title={t("sd.versioning.title")} description={t("sd.versioning.description")} />

      {/* Where the data lives. Client-only, in orange: clearing the browser loses what was not
          exported. In server mode, on the instance's server, which keeps it. */}
      <div role="note" className={cn("mt-6 flex items-start gap-3 rounded-lg border px-4 py-3", server ? "border-border bg-muted/40" : "border-warning/40 bg-warning/10")}>
        {server ? <Server size={16} className="mt-0.5 shrink-0 text-muted-foreground" /> : <HardDrive size={16} className="mt-0.5 shrink-0 text-warning" />}
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground">{t(server ? "sd.versioning.serverTitle" : "sd.versioning.localTitle")}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{t(server ? "sd.versioning.serverMessage" : "sd.versioning.localMessage")}</p>
        </div>
      </div>

      {/* The tab fills what is left of the window; its list scrolls inside its card. */}
      <Tabs value={tab} onValueChange={(v) => setTab(v as VersioningTab)} className="mt-6 min-h-0 flex-1">
        <TabsList>
          <TabsTrigger value="export" className="gap-1.5 px-3">
            <Download size={14} />
            {t("sd.versioning.tabExport")}
          </TabsTrigger>
          <TabsTrigger value="import" className="gap-1.5 px-3">
            <Upload size={14} />
            {t("sd.versioning.tabImport")}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="export" className="min-h-0">
          <ArchiveExportTab local={local} t={t} onError={fail} />
        </TabsContent>
        <TabsContent value="import" className="min-h-0 overflow-y-auto">
          <ArchiveImportTab local={local} t={t} locale={locale} onImported={reload} onError={fail} />
        </TabsContent>
      </Tabs>

      <ErrorDialog
        open={storageError !== null}
        onClose={() => setStorageError(null)}
        title={t("sd.versioning.errorTitle")}
        message={t(storageError?.message ?? "sd.versioning.storageError")}
        detail={storageError?.detail}
      />
    </PageContainer>
  );
}
