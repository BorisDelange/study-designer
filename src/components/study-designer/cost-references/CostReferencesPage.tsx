import { loadEntityAttachmentBytes, releaseEntityAttachments } from "@/lib/study-designer/archive-store";
import { useState } from "react";
import { Coins, Plus, Search, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CardGrid } from "@/components/ui/card-grid";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorDialog } from "@/components/ui/error-dialog";
import { PageContainer, PageHeader } from "@/components/ui/page-header";
import { SearchInput } from "@/components/ui/search-input";
import { useCostReferences } from "@/hooks/use-cost-references";
import { navigate, useLocation } from "@/hooks/use-location";
import { useOrganizationLibrary } from "@/hooks/use-organization-library";
import { costTableHref, resolveCostTable, tableParamOf } from "@/lib/study-designer/cost-reference-routes";
import {
  costTableName,
  costTableZipName,
  duplicateCostTable,
  matchesCostSearch,
  packCostTable,
  updateCostTable,
  upsertCostTable,
  type LibraryCostTable,
} from "@/lib/study-designer/cost-references";
import { fetchEntryZip } from "@/lib/study-designer/git-import";
import { downloadBlob } from "@/lib/study-designer/persistence";
import { stampAuthored } from "@/lib/user-profile";
import { APP_VERSION } from "@/lib/version";
import ImportDialog from "../catalog/ImportDialog";
import { useConfirmDelete } from "../ui/useConfirmDelete";
import CostTableCard from "./CostTableCard";
import CostTablePage from "./CostTablePage";
import CostTableDialog from "./CostTableDialog";
import { costEntryState, useCostImport } from "./use-cost-import";

/**
 * The cost references (plan: `docs/planning/budget-plan.md`): the tables of costs a budget takes
 * its costs from (a row each: a job or an item, its amount per a period), each citing its
 * sources, versioned like templates. The list
 * (Import, New, a card each) and, at `?table=`, a table's own page.
 */
export default function CostReferencesPage({ t, locale }: { t: (key: string) => string; locale: string }) {
  const { tables, loaded, save } = useCostReferences(locale);
  const { organizations } = useOrganizationLibrary(locale);
  const location = useLocation();
  const param = tableParamOf(location);
  const opened = param ? resolveCostTable(tables, param) : undefined;
  const [search, setSearch] = useState("");
  const [newOpen, setNewOpen] = useState(false);
  // The table whose dialog is open (Edit, from its card's menu or its page's chip).
  const [editing, setEditing] = useState<LibraryCostTable | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const { confirmDelete, dialog: confirmDialog } = useConfirmDelete(t);
  const costImport = useCostImport({ tables, save, t, locale });
  const listHref = () => window.location.pathname;

  async function store(list: LibraryCostTable[]): Promise<boolean> {
    try {
      await save(list);
      return true;
    } catch (err) {
      console.error("Saving the cost references failed:", err);
      setStorageError(true);
      return false;
    }
  }

  const open = (entry: LibraryCostTable, list = tables) => navigate(costTableHref(window.location.pathname, entry, list));

  async function exportZip(entry: LibraryCostTable) {
    downloadBlob(new Blob([await packCostTable(entry, APP_VERSION, await loadEntityAttachmentBytes([entry.table.attachments]))], { type: "application/zip" }), costTableZipName(entry.table));
  }

  function remove(entry: LibraryCostTable) {
    confirmDelete(costTableName(entry.table, locale), async () => {
      if (!(await store(tables.filter((e) => e.table.id !== entry.table.id)))) return;
      // Its README's files, once nothing else holds them.
      void releaseEntityAttachments((entry.table.attachments ?? []).map((a) => a.id));
      if (opened?.table.id === entry.table.id) navigate(listHref(), { replace: true });
    });
  }

  const dialogs = (
    <>
      <CostTableDialog
        table={editing?.table ?? null}
        open={newOpen || editing !== null}
        onOpenChange={(o) => {
          if (o) return;
          setNewOpen(false);
          setEditing(null);
        }}
        onSave={async (table) => {
          if (editing) return void store(upsertCostTable(tables, updateCostTable(editing, table)));
          const entry: LibraryCostTable = { table: { ...table, ...stampAuthored() } };
          const list = [...tables, entry];
          if (await store(list)) open(entry, list);
        }}
        organizations={organizations}
        t={t}
        locale={locale}
      />
      {confirmDialog}
      {costImport.dialogs}
      <ErrorDialog open={storageError} onClose={() => setStorageError(false)} title={t("sd.cost.errorTitle")} message={t("sd.cost.storageError")} />
    </>
  );

  // Nothing until the list is read: the server render knows neither the stored tables nor the address.
  if (!loaded) return null;

  if (param) {
    return (
      <>
        <CostTablePage
          key={param}
          entry={opened}
          listHref={listHref()}
          onBack={() => navigate(listHref())}
          onChange={(table) => opened && store(upsertCostTable(tables, updateCostTable(opened, table)))}
          onExport={() => opened && exportZip(opened)}
          onDelete={() => opened && remove(opened)}
          onEdit={() => opened && setEditing(opened)}
          t={t}
          locale={locale}
        />
        {dialogs}
      </>
    );
  }

  const shown = tables.filter((e) => matchesCostSearch(e, search));

  return (
    <PageContainer width="wide">
      <PageHeader
        title={t("sd.cost.title")}
        description={t("sd.cost.description")}
        actions={
          <>
            <Button variant="outline" size="sm" className="gap-1 text-xs" onClick={() => setImportOpen(true)}>
              <Upload size={14} />
              {t("sd.cost.import")}
            </Button>
            <Button size="sm" className="gap-1 text-xs" onClick={() => setNewOpen(true)}>
              <Plus size={14} />
              {t("sd.cost.new")}
            </Button>
          </>
        }
      />

      {tables.length > 0 && <SearchInput value={search} onChange={setSearch} placeholder={t("sd.cost.search")} clearLabel={t("sd.common.clear")} className="mt-6" />}

      {tables.length === 0 ? (
        <Card className="mt-6">
          <EmptyState icon={Coins} title={t("sd.cost.empty")} description={t("sd.cost.emptyDesc")} />
        </Card>
      ) : shown.length === 0 ? (
        <EmptyState icon={Search} title={t("sd.cost.noMatch")} variant="filtered" />
      ) : (
        <CardGrid className="mt-4">
          {shown.map((entry) => (
            <CostTableCard
              key={entry.table.id}
              entry={entry}
              t={t}
              locale={locale}
              onOpen={() => open(entry)}
              onDuplicate={() => {
                const copy = duplicateCostTable(entry, Object.fromEntries(Object.entries(entry.table.name).map(([k, v]) => [k, `${v} (${t("sd.project.copyLabel")})`])), { authored: stampAuthored() });
                store([...tables, copy]);
              }}
              onEdit={() => setEditing(entry)}
              onExport={() => exportZip(entry)}
              onDelete={() => remove(entry)}
            />
          ))}
        </CardGrid>
      )}

      <ImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        title={t("sd.cost.importTitle")}
        accept=".zip,application/zip"
        hint={t("sd.cost.importHint")}
        onFile={async (file) => costImport.receive(await file.arrayBuffer())}
        catalog={{
          type: "cost-reference",
          stateOf: (entry) => costEntryState(tables, entry),
          onInstall: async (entry) => {
            try {
              await costImport.receive(await (await fetchEntryZip(entry)).arrayBuffer());
            } catch {
              costImport.fail(t("sd.cost.installError"));
            }
          },
        }}
        t={t}
        locale={locale}
      />

      {dialogs}
    </PageContainer>
  );
}
