import { useMemo, useState } from "react";
import { ArrowRight, FileSpreadsheet, FlaskConical, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TooltipProvider } from "@/components/ui/tooltip";
import { generateId } from "@/lib/study-designer/defaults";
import { EXAMPLE_ROW_COUNT, dataCollectionTableColumns } from "@/lib/study-designer/data-collection";
import type { DataCollectionColumn } from "@/lib/study-designer/types";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { SectionHeader, SubsectionHeader } from "../ui/SectionHeader";
import { useConfirmDelete } from "../ui/useConfirmDelete";
import DataCollectionColumnDialog from "./data-collection/DataCollectionColumnDialog";
import DataCollectionColumnList from "./data-collection/DataCollectionColumnList";
import DataCollectionPreview from "./data-collection/DataCollectionPreview";

interface Editing {
  column: DataCollectionColumn;
  isNew: boolean;
}

/**
 * The data collection table: its own columns (identifiers, dates), then one per variable,
 * previewed with made-up identifiers. The Excel export writes the same table.
 */
export default function DataCollectionSection() {
  const { activeProject, dispatch, state, t } = useStudyDesigner();
  const { confirmDelete, dialog: confirmDialog } = useConfirmDelete(t);
  const [editing, setEditing] = useState<Editing | null>(null);

  const tableColumns = useMemo(() => (activeProject ? dataCollectionTableColumns(activeProject, t) : []), [activeProject, t]);

  if (!activeProject) return null;
  const project = activeProject;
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

        <section className="space-y-3" aria-labelledby="sd-dc-columns-title">
          <div className="flex items-center justify-between gap-3">
            <SubsectionHeader id="sd-dc-columns-title" title={t("sd.dataCollection.columnsTitle")} description={t("sd.dataCollection.columnsDesc")} />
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

        <section className="space-y-3" aria-labelledby="sd-dc-preview-title">
          <div className="flex flex-wrap items-center gap-2">
            <SubsectionHeader id="sd-dc-preview-title" title={t("sd.dataCollection.previewTitle")} description={t("sd.dataCollection.previewDesc")} />
            <Badge variant="outline" className="gap-1 border-warning/40 text-warning">
              <FlaskConical size={12} />
              {t("sd.dataCollection.exampleBadge")}
            </Badge>
            {/* The workbook is written on the export page, with the rest of the protocol. */}
            <Button
              variant="outline"
              size="sm"
              className="ml-auto"
              onClick={() => dispatch({ type: "SET_ACTIVE_SECTION", sectionId: "export" })}
            >
              <FileSpreadsheet size={14} />
              {t("sd.dataCollection.goToExport")}
              <ArrowRight size={14} />
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            {t("sd.dataCollection.exampleNote").replace("{count}", String(EXAMPLE_ROW_COUNT))}
          </p>
          <DataCollectionPreview columns={tableColumns} t={t} />
        </section>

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
