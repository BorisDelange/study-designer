import { useStudyDesigner } from "../context/StudyDesignerContext";
import { TruncatedText } from "@/components/ui/truncated-text";
import { SectionHeader } from "../ui/SectionHeader";
import { useConfirmDelete } from "../ui/useConfirmDelete";
import { FormField } from "../ui/FormField";
import { MarkdownEditor } from "../ui/MarkdownEditor";
import { generateId } from "@/lib/study-designer/defaults";
import type { CustomSection } from "@/lib/study-designer/types";
import { Plus, Trash2, ChevronDown, ChevronRight } from "lucide-react";
import { useState } from "react";

export default function CustomSectionsSection() {
  const { activeProject, dispatch, state, t } = useStudyDesigner();
  const { confirmDelete, dialog: confirmDialog } = useConfirmDelete(t);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  if (!activeProject) return null;

  const readOnly = !state.editMode;
  const sections = [...activeProject.customSections].sort(
    (a, b) => a.order - b.order,
  );
  const refs = activeProject.references;

  function updateSections(newSections: CustomSection[]) {
    dispatch({
      type: "UPDATE_SECTION",
      projectId: activeProject!.id,
      section: "customSections",
      data: newSections,
    });
  }

  function addSection() {
    const id = generateId();
    updateSections([
      ...activeProject!.customSections,
      { id, title: "", content: "", order: sections.length },
    ]);
    setExpanded((prev) => ({ ...prev, [id]: true }));
  }

  function updateSection(id: string, changes: Partial<CustomSection>) {
    updateSections(
      activeProject!.customSections.map((s) =>
        s.id === id ? { ...s, ...changes } : s,
      ),
    );
  }

  function removeSection(id: string) {
    updateSections(
      activeProject!.customSections
        .filter((s) => s.id !== id)
        .map((s, i) => ({ ...s, order: i })),
    );
  }

  function toggleExpand(id: string) {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  return (
    <div className="space-y-6">
      <SectionHeader title={t("sd.customSections.title")} description={t("sd.customSections.desc")} />
      <div className="rounded-lg border border-border bg-card p-6 space-y-3">
        {sections.length === 0 && (
          <p className="text-sm text-muted-foreground italic">
            {t("sd.customSections.empty")}
          </p>
        )}
        {sections.map((section) => (
          <div
            key={section.id}
            className="rounded-md border border-border overflow-hidden"
          >
            <div className="flex items-center gap-2 px-3 py-2 bg-muted/30">
              <button
                onClick={() => toggleExpand(section.id)}
                className="text-muted-foreground hover:text-foreground"
              >
                {expanded[section.id] ? (
                  <ChevronDown className="h-4 w-4" />
                ) : (
                  <ChevronRight className="h-4 w-4" />
                )}
              </button>
              <TruncatedText text={section.title || t("sd.customSections.sectionTitle")} className="flex-1 text-sm font-medium text-foreground" />
              {!readOnly && (
                <button
                  onClick={() => confirmDelete(section.title, () => removeSection(section.id))}
                  aria-label={t("sd.confirm.delete")}
                  className="rounded p-1 text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            {expanded[section.id] && (
              <div className="p-3 space-y-3">
                <FormField
                  label={t("sd.customSections.sectionTitle")}
                  info={t("sd.customSections.sectionTitleInfo")}
                  value={section.title}
                  onChange={(v) => updateSection(section.id, { title: v })}
                  readOnly={readOnly}
                />
                <MarkdownEditor
                  label={t("sd.customSections.sectionContent")}
                  info={t("sd.customSections.sectionContentInfo")}
                  value={section.content}
                  onChange={(v) => updateSection(section.id, { content: v })}
                  readOnly={readOnly}
                  references={refs}
                />
              </div>
            )}
          </div>
        ))}
        {!readOnly && (
          <button
            onClick={addSection}
            className="inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
          >
            <Plus className="h-3 w-3" />
            {t("sd.customSections.addSection")}
          </button>
        )}
      </div>
      {confirmDialog}
    </div>
  );
}
