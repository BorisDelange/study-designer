import { useMemo, useState } from "react";
import { ArrowRight, Columns3, FileSpreadsheet, FlaskConical, Plus, Table2, Variable } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { presetTab, useUrlTab } from "@/hooks/use-url-tab";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TooltipProvider } from "@/components/ui/tooltip";
import { generateId } from "@/lib/study-designer/defaults";
import { EXAMPLE_ROW_COUNT, dataCollectionTableColumns } from "@/lib/study-designer/data-collection";
import { pageHolding, protocolTemplate } from "@/lib/study-designer/protocol-template";
import { EXPORT_BLOCK } from "@/lib/study-designer/template-builtins";
import type { DataCollectionColumn } from "@/lib/study-designer/types";
import type { ColumnVisibility } from "@/lib/data-table";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { SectionHeader, SubsectionHeader } from "../ui/SectionHeader";
import { useConfirmDelete } from "../ui/useConfirmDelete";
import DataCollectionColumnDialog from "./data-collection/DataCollectionColumnDialog";
import DataCollectionColumnList from "./data-collection/DataCollectionColumnList";
import DataCollectionPreview from "./data-collection/DataCollectionPreview";
import DataCollectionVariableList from "./data-collection/DataCollectionVariableList";

const DATA_COLLECTION_TABS = ["columns", "preview"] as const;

interface Editing {
  column: DataCollectionColumn;
  isNew: boolean;
}

/**
 * The data collection table: its own columns (identifiers, dates), then one per variable,
 * previewed with made-up identifiers. The Excel export writes the same table.
 */
export default function DataCollectionSection() {
  const { activeProject, dispatch, state, t, locale } = useStudyDesigner();
  const [tab, setTab] = useUrlTab({ key: `data-collection:${activeProject?.id}`, tabs: DATA_COLLECTION_TABS, defaultTab: "columns" });
  const { confirmDelete, dialog: confirmDialog } = useConfirmDelete(t);
  const [editing, setEditing] = useState<Editing | null>(null);
  // The preview's shown columns, for this visit only (the columns are the protocol's own and
  // change with it), held here so they survive a switch to the Columns tab.
  const [previewVisibility, setPreviewVisibility] = useState<ColumnVisibility>({});

  const tableColumns = useMemo(() => (activeProject ? dataCollectionTableColumns(activeProject, t, locale) : []), [activeProject, t, locale]);

  if (!activeProject) return null;
  const project = activeProject;
  const variableColumns = tableColumns.filter((c) => c.kind === "variable");
  // The pages the template places the variables and the export on, if it has them.
  const template = protocolTemplate(project);
  const variablesPage = pageHolding(template, { block: "variables" });
  const exportPage = pageHolding(template, { block: EXPORT_BLOCK });

  // To the variables' page, on its Variables tab.
  function openVariables(page: string) {
    presetTab(`variables:${project.id}`, "variables");
    dispatch({ type: "SET_ACTIVE_SECTION", sectionId: page });
  }
  const readOnly = !state.editMode;
  const columns = project.dataCollection?.columns ?? [];

  function setColumns(next: DataCollectionColumn[]) {
    dispatch({
      type: "UPDATE_SECTION",
      projectId: project.id,
      section: "dataCollection",
      data: { ...project.dataCollection, columns: next },
    });
  }

  function save(column: DataCollectionColumn) {
    const exists = columns.some((c) => c.id === column.id);
    setColumns(exists ? columns.map((c) => (c.id === column.id ? column : c)) : [...columns, column]);
    setEditing(null);
  }

  // The names a column cannot take: the other columns' and the variables'.
  const takenNames = editing
    ? tableColumns.filter((c) => c.key !== `col:${editing.column.id}`).map((c) => c.name)
    : [];

  return (
    <TooltipProvider delayDuration={300}>
      <div className="space-y-8">
        <SectionHeader title={t("sd.dataCollection.title")} description={t("sd.dataCollection.desc")} />

        {/* The columns and the table they make, in two tabs rather than one under the other. */}
        <Tabs value={tab} onValueChange={(v) => setTab(v as (typeof DATA_COLLECTION_TABS)[number])}>
          <TabsList>
            <TabsTrigger value="columns" className="gap-1.5 px-3">
              <Columns3 size={14} />
              {t("sd.dataCollection.columnsTitle")}
              <Badge variant="secondary" className="px-1.5">{columns.length + variableColumns.length}</Badge>
            </TabsTrigger>
            <TabsTrigger value="preview" className="gap-1.5 px-3">
              <Table2 size={14} />
              {t("sd.dataCollection.previewTitle")}
            </TabsTrigger>
          </TabsList>
        <TabsContent value="columns">
        <section className="space-y-3" aria-labelledby="sd-dc-columns-title">
          <div className="flex items-center justify-between gap-3">
            <SubsectionHeader id="sd-dc-columns-title" title={t("sd.dataCollection.ownColumnsTitle")} description={t("sd.dataCollection.columnsDesc")} />
            {!readOnly && (
              <Button
                size="sm"
                onClick={() => setEditing({ column: { id: generateId(), name: "", label: "", kind: "other" }, isNew: true })}
              >
                <Plus size={14} />
                {t("sd.dataCollection.addColumn")}
              </Button>
            )}
          </div>
          <DataCollectionColumnList
            columns={columns}
            readOnly={readOnly}
            onReorder={setColumns}
            onEdit={(column) => setEditing({ column, isNew: false })}
            onDelete={(column) => confirmDelete(column.name, () => setColumns(columns.filter((c) => c.id !== column.id)))}
            t={t}
          />
        </section>

        {/* The variables' columns, after the protocol's own: listed here, defined on the Variables page. */}
        <section className="mt-8 space-y-3" aria-labelledby="sd-dc-variables-title">
          <div className="flex items-center justify-between gap-3">
            <SubsectionHeader id="sd-dc-variables-title" title={t("sd.dataCollection.variablesTitle")} description={t("sd.dataCollection.variablesDesc")} />
            {variablesPage && (
              <Button variant="outline" size="sm" onClick={() => openVariables(variablesPage)}>
                <Variable size={14} />
                {t("sd.dataCollection.manageVariables")}
                <ArrowRight size={14} />
              </Button>
            )}
          </div>
          <DataCollectionVariableList columns={variableColumns} t={t} />
        </section>
        </TabsContent>

        <TabsContent value="preview">
        <section className="space-y-3" aria-labelledby="sd-dc-preview-title">
          <div className="flex flex-wrap items-center gap-2">
            <SubsectionHeader id="sd-dc-preview-title" title={t("sd.dataCollection.previewTitle")} description={t("sd.dataCollection.previewDesc")} />
            <Badge variant="outline" className="gap-1 border-warning/40 text-warning">
              <FlaskConical size={12} />
              {t("sd.dataCollection.exampleBadge")}
            </Badge>
            {/* The workbook is written on the export page, with the rest of the protocol. */}
            {exportPage && (
              <Button
                variant="outline"
                size="sm"
                className="ml-auto"
                onClick={() => dispatch({ type: "SET_ACTIVE_SECTION", sectionId: exportPage })}
              >
                <FileSpreadsheet size={14} />
                {t("sd.dataCollection.goToExport")}
                <ArrowRight size={14} />
              </Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            {t("sd.dataCollection.exampleNote").replace("{count}", String(EXAMPLE_ROW_COUNT))}
          </p>
          <DataCollectionPreview columns={tableColumns} t={t} visibility={previewVisibility} onVisibilityChange={setPreviewVisibility} />
        </section>
        </TabsContent>
        </Tabs>

        <DataCollectionColumnDialog
          open={editing !== null}
          initial={editing?.column ?? null}
          isNew={editing?.isNew ?? false}
          takenNames={takenNames}
          onSave={save}
          onClose={() => setEditing(null)}
          t={t}
        />
        {confirmDialog}
      </div>
    </TooltipProvider>
  );
}
