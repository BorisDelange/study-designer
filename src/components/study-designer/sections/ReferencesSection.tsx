import { useState } from "react";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { FormField, FormSelect } from "../ui/FormField";
import { createDefaultReference } from "@/lib/study-designer/defaults";
import type { ReferenceItem, ReferenceType, CitationStyle } from "@/lib/study-designer/types";
import {
  formatReferenceCitation,
  fetchDoi,
  parseBibtex,
  parseRis,
  parseZoteroClipboard,
  createReferenceFromPartial,
} from "@/lib/study-designer/reference-utils";
import {
  Plus,
  Trash2,
  ChevronDown,
  ChevronRight,
  Search,
  Loader2,
  FileText,
  GripVertical,
} from "lucide-react";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
  arrayMove,
} from "@dnd-kit/sortable";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import { CSS } from "@dnd-kit/utilities";

function SortableRefCard({
  reference,
  index,
  readOnly,
  expanded,
  citationStyle,
  onToggle,
  onUpdate,
  onRemove,
  t,
}: {
  reference: ReferenceItem;
  index: number;
  readOnly: boolean;
  expanded: boolean;
  citationStyle: CitationStyle;
  onToggle: () => void;
  onUpdate: (id: string, changes: Partial<ReferenceItem>) => void;
  onRemove: (id: string) => void;
  t: (key: string) => string;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: reference.id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  const citation = formatReferenceCitation(reference, citationStyle);
  const typeOptions: { value: string; label: string }[] = [
    { value: "article", label: t("sd.references.refType.article") },
    { value: "book", label: t("sd.references.refType.book") },
    { value: "chapter", label: t("sd.references.refType.chapter") },
    { value: "conference", label: t("sd.references.refType.conference") },
    { value: "thesis", label: t("sd.references.refType.thesis") },
    { value: "report", label: t("sd.references.refType.report") },
    { value: "web", label: t("sd.references.refType.web") },
    { value: "other", label: t("sd.references.refType.other") },
  ];

  return (
    <div ref={setNodeRef} style={style} className="rounded-md border border-border">
      {/* Header row */}
      <div className="flex items-center gap-1.5 px-3 py-2">
        {!readOnly && (
          <button
            type="button"
            className="shrink-0 cursor-grab rounded p-0.5 text-muted-foreground/40 hover:text-muted-foreground active:cursor-grabbing"
            {...attributes}
            {...listeners}
          >
            <GripVertical className="h-3.5 w-3.5" />
          </button>
        )}
        <span className="text-xs text-muted-foreground/60 w-5 shrink-0 text-right">{index + 1}.</span>
        <button onClick={onToggle} className="shrink-0 rounded p-0.5 text-muted-foreground hover:text-foreground">
          {expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        </button>
        <div className="flex-1 min-w-0 text-sm text-foreground truncate">
          {citation || reference.text || <span className="italic text-muted-foreground/50">—</span>}
        </div>
        {!readOnly && (
          <button
            onClick={() => onRemove(reference.id)}
            className="shrink-0 rounded p-1 text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Expanded detail */}
      {expanded && (
        <div className="border-t border-border px-4 py-3 space-y-3">
          {/* Citation preview */}
          {citation && (
            <div className="rounded-md bg-muted/30 px-3 py-2">
              <span className="text-xs font-medium text-muted-foreground">{t("sd.references.preview")}</span>
              <p className="text-sm text-foreground mt-0.5">{citation}</p>
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <FormSelect
              label={t("sd.references.type")}
              value={reference.type}
              onChange={(v) => onUpdate(reference.id, { type: v as ReferenceType })}
              options={typeOptions}
              readOnly={readOnly}
            />
            <FormField
              label={t("sd.references.authors")}
              value={reference.authors}
              onChange={(v) => onUpdate(reference.id, { authors: v })}
              readOnly={readOnly}
            />
            <FormField
              label={t("sd.references.refTitle")}
              value={reference.title}
              onChange={(v) => onUpdate(reference.id, { title: v })}
              readOnly={readOnly}
              className="md:col-span-2"
            />
            <FormField
              label={t("sd.references.journal")}
              value={reference.journal}
              onChange={(v) => onUpdate(reference.id, { journal: v })}
              readOnly={readOnly}
            />
            <FormField
              label={t("sd.references.year")}
              value={reference.year}
              onChange={(v) => onUpdate(reference.id, { year: v })}
              readOnly={readOnly}
            />
            <FormField
              label={t("sd.references.volume")}
              value={reference.volume}
              onChange={(v) => onUpdate(reference.id, { volume: v })}
              readOnly={readOnly}
            />
            <FormField
              label={t("sd.references.issue")}
              value={reference.issue}
              onChange={(v) => onUpdate(reference.id, { issue: v })}
              readOnly={readOnly}
            />
            <FormField
              label={t("sd.references.pages")}
              value={reference.pages}
              onChange={(v) => onUpdate(reference.id, { pages: v })}
              readOnly={readOnly}
            />
            <FormField
              label={t("sd.references.doi")}
              value={reference.doi}
              onChange={(v) => onUpdate(reference.id, { doi: v })}
              readOnly={readOnly}
            />
            <FormField
              label={t("sd.references.url")}
              value={reference.url}
              onChange={(v) => onUpdate(reference.id, { url: v })}
              readOnly={readOnly}
              className="md:col-span-2"
            />
            <FormField
              label={t("sd.references.text")}
              value={reference.text}
              onChange={(v) => onUpdate(reference.id, { text: v })}
              readOnly={readOnly}
              className="md:col-span-2"
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default function ReferencesSection() {
  const { activeProject, dispatch, state, t } = useStudyDesigner();
  if (!activeProject) return null;

  const readOnly = !state.editMode;
  const refs = [...activeProject.references].sort((a, b) => a.order - b.order);

  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [doiInput, setDoiInput] = useState("");
  const [doiLoading, setDoiLoading] = useState(false);
  const [doiError, setDoiError] = useState("");
  const [importText, setImportText] = useState("");
  const [importMode, setImportMode] = useState<"" | "bibtex" | "ris" | "zotero">("");
  const [importMessage, setImportMessage] = useState("");

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor),
  );

  function updateRefs(newRefs: ReferenceItem[]) {
    dispatch({
      type: "UPDATE_SECTION",
      projectId: activeProject!.id,
      section: "references",
      data: newRefs,
    });
  }

  function addRef() {
    const newRef = { ...createDefaultReference(), order: refs.length };
    updateRefs([...activeProject!.references, newRef]);
    setExpandedIds((prev) => new Set(prev).add(newRef.id));
  }

  function updateRef(id: string, changes: Partial<ReferenceItem>) {
    updateRefs(
      activeProject!.references.map((r) =>
        r.id === id ? { ...r, ...changes } : r,
      ),
    );
  }

  function removeRef(id: string) {
    updateRefs(
      activeProject!.references
        .filter((r) => r.id !== id)
        .map((r, i) => ({ ...r, order: i })),
    );
    setExpandedIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  }

  function toggleExpand(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = refs.findIndex((r) => r.id === active.id);
    const newIndex = refs.findIndex((r) => r.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    const reordered = arrayMove(refs, oldIndex, newIndex).map((r, i) => ({ ...r, order: i }));
    updateRefs(reordered);
  }

  async function handleDoiLookup() {
    if (!doiInput.trim()) return;
    setDoiLoading(true);
    setDoiError("");
    try {
      const partial = await fetchDoi(doiInput.trim());
      const newRef = createReferenceFromPartial(partial, refs.length);
      updateRefs([...activeProject!.references, newRef]);
      setExpandedIds((prev) => new Set(prev).add(newRef.id));
      setDoiInput("");
    } catch (e: any) {
      setDoiError(e.message || "DOI lookup failed");
    } finally {
      setDoiLoading(false);
    }
  }

  function handleImport() {
    if (!importText.trim() || !importMode) return;
    let partials: Partial<ReferenceItem>[] = [];
    if (importMode === "bibtex") partials = parseBibtex(importText);
    else if (importMode === "ris") partials = parseRis(importText);
    else if (importMode === "zotero") partials = parseZoteroClipboard(importText);

    if (partials.length === 0) return;

    const currentRefs = activeProject!.references;
    const newRefs = partials.map((p, i) => createReferenceFromPartial(p, currentRefs.length + i));
    updateRefs([...currentRefs, ...newRefs]);
    setImportMessage(`${newRefs.length} ${t("sd.references.importedCount")}`);
    setImportText("");
    setTimeout(() => setImportMessage(""), 3000);
  }

  const citationStyle = activeProject.citationStyle || "vancouver";
  const citationStyleOptions: { value: CitationStyle; label: string }[] = [
    { value: "vancouver", label: t("sd.references.style.vancouver") },
    { value: "apa", label: t("sd.references.style.apa") },
    { value: "harvard", label: t("sd.references.style.harvard") },
  ];

  function setCitationStyle(style: CitationStyle) {
    dispatch({
      type: "UPDATE_SECTION",
      projectId: activeProject!.id,
      section: "citationStyle",
      data: style,
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-foreground">{t("sd.references.title")}</h2>
          <p className="text-sm text-muted-foreground mt-1">{t("sd.references.desc")}</p>
        </div>
        <div className="shrink-0 space-y-1">
          <label className="block text-xs font-medium text-muted-foreground">{t("sd.references.citationStyle")}</label>
          <select
            value={citationStyle}
            onChange={(e) => setCitationStyle(e.target.value as CitationStyle)}
            className="h-8 rounded-md border border-border bg-background px-2 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
          >
            {citationStyleOptions.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Import toolbar */}
      {!readOnly && (
        <div className="rounded-lg border border-border bg-card p-4 space-y-3">
          {/* DOI lookup */}
          <div className="flex items-center gap-2">
            <Search className="h-4 w-4 text-muted-foreground shrink-0" />
            <input
              value={doiInput}
              onChange={(e) => setDoiInput(e.target.value)}
              placeholder={t("sd.references.doiPlaceholder")}
              className="flex-1 rounded-md border border-border bg-background px-3 py-1.5 text-sm focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
              onKeyDown={(e) => e.key === "Enter" && handleDoiLookup()}
            />
            <button
              onClick={handleDoiLookup}
              disabled={doiLoading || !doiInput.trim()}
              className="inline-flex items-center gap-1 rounded-md bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 px-3 py-1.5 text-xs font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
            >
              {doiLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Search className="h-3 w-3" />}
              {t("sd.references.doiImport")}
            </button>
          </div>
          {doiError && <p className="text-xs text-destructive">{doiError}</p>}

          {/* Import buttons */}
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setImportMode(importMode === "bibtex" ? "" : "bibtex")}
              className={`inline-flex items-center gap-1 rounded-md border px-3 py-1.5 text-xs transition-colors ${importMode === "bibtex" ? "border-violet-500 bg-violet-50 text-violet-700 dark:bg-violet-950 dark:text-violet-300" : "border-border text-muted-foreground hover:text-foreground hover:bg-accent"}`}
            >
              <FileText className="h-3 w-3" />
              {t("sd.references.bibtexImport")}
            </button>
            <button
              onClick={() => setImportMode(importMode === "ris" ? "" : "ris")}
              className={`inline-flex items-center gap-1 rounded-md border px-3 py-1.5 text-xs transition-colors ${importMode === "ris" ? "border-violet-500 bg-violet-50 text-violet-700 dark:bg-violet-950 dark:text-violet-300" : "border-border text-muted-foreground hover:text-foreground hover:bg-accent"}`}
            >
              <FileText className="h-3 w-3" />
              {t("sd.references.risImport")}
            </button>
            <button
              onClick={() => setImportMode(importMode === "zotero" ? "" : "zotero")}
              className={`inline-flex items-center gap-1 rounded-md border px-3 py-1.5 text-xs transition-colors ${importMode === "zotero" ? "border-violet-500 bg-violet-50 text-violet-700 dark:bg-violet-950 dark:text-violet-300" : "border-border text-muted-foreground hover:text-foreground hover:bg-accent"}`}
            >
              <FileText className="h-3 w-3" />
              {t("sd.references.zoteroImport")}
            </button>
          </div>

          {/* Import textarea */}
          {importMode && (
            <div className="space-y-2">
              <textarea
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder={t("sd.references.importPlaceholder")}
                rows={6}
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs font-mono focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
              />
              <div className="flex items-center gap-2">
                <button
                  onClick={handleImport}
                  disabled={!importText.trim()}
                  className="inline-flex items-center gap-1 rounded-md bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 px-3 py-1.5 text-xs font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
                >
                  {t("sd.references.import")}
                </button>
                {importMessage && <span className="text-xs text-emerald-600">{importMessage}</span>}
              </div>
            </div>
          )}
        </div>
      )}

      {/* References list */}
      <div className="rounded-lg border border-border bg-card p-6 space-y-3">
        {refs.length === 0 && (
          <p className="text-sm text-muted-foreground italic">{t("sd.references.empty")}</p>
        )}

        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          modifiers={[restrictToVerticalAxis]}
          onDragEnd={handleDragEnd}
        >
          <SortableContext items={refs.map((r) => r.id)} strategy={verticalListSortingStrategy}>
            {refs.map((r, i) => (
              <SortableRefCard
                key={r.id}
                reference={r}
                index={i}
                readOnly={readOnly}
                expanded={expandedIds.has(r.id)}
                citationStyle={citationStyle}
                onToggle={() => toggleExpand(r.id)}
                onUpdate={updateRef}
                onRemove={removeRef}
                t={t}
              />
            ))}
          </SortableContext>
        </DndContext>

        {!readOnly && (
          <button
            onClick={addRef}
            className="inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
          >
            <Plus className="h-3 w-3" />
            {t("sd.references.addManual")}
          </button>
        )}
      </div>
    </div>
  );
}
