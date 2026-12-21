import { useEffect, useRef, useState } from "react";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { SectionHeader } from "../ui/SectionHeader";
import { FieldInfo } from "../ui/FormField";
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
  Pencil,
  Search,
  Loader2,
  FileText,
  GripVertical,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogShell } from "@/components/ui/dialog-shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useConfirmDelete } from "../ui/useConfirmDelete";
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

const REFERENCE_TYPES: ReferenceType[] = ["article", "book", "chapter", "conference", "thesis", "report", "web", "other"];

/** One reference as a line: its citation in the chosen style, with Edit and Delete. */
function SortableRefCard({
  reference,
  index,
  readOnly,
  citationStyle,
  onEdit,
  onRemove,
  t,
}: {
  reference: ReferenceItem;
  index: number;
  readOnly: boolean;
  citationStyle: CitationStyle;
  onEdit: () => void;
  onRemove: () => void;
  t: (key: string) => string;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: reference.id });
  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };
  const citation = formatReferenceCitation(reference, citationStyle);

  return (
    <div ref={setNodeRef} style={style} data-testid="reference-item" className="group flex items-start gap-1.5 rounded-md border border-border bg-background px-3 py-2">
      {!readOnly && (
        <button
          type="button"
          className="mt-0.5 shrink-0 cursor-grab rounded p-0.5 text-muted-foreground/40 hover:text-muted-foreground active:cursor-grabbing"
          {...attributes}
          {...listeners}
        >
          <GripVertical className="h-3.5 w-3.5" />
        </button>
      )}
      <span className="mt-0.5 w-6 shrink-0 text-right text-xs tabular-nums text-muted-foreground/70">{index + 1}.</span>
      <p className="min-w-0 flex-1 text-sm leading-6 text-foreground">
        {citation || reference.text || <span className="italic text-muted-foreground/50">—</span>}
      </p>
      {!readOnly && (
        <TooltipProvider delayDuration={300}>
          <div className="flex shrink-0 items-center gap-0.5">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon-sm-tight" onClick={onEdit} aria-label={t("sd.references.edit")}>
                  <Pencil />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{t("sd.references.edit")}</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon-sm-tight" onClick={onRemove} aria-label={t("sd.references.delete")} className="text-muted-foreground hover:text-destructive">
                  <Trash2 />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{t("sd.references.delete")}</TooltipContent>
            </Tooltip>
          </div>
        </TooltipProvider>
      )}
    </div>
  );
}

/** Every field of a reference in a dialog, with the citation previewed as it will be printed. */
function ReferenceDialog({
  open,
  initial,
  isNew,
  citationStyle,
  onSave,
  onClose,
  t,
}: {
  open: boolean;
  initial: ReferenceItem | null;
  isNew: boolean;
  citationStyle: CitationStyle;
  onSave: (ref: ReferenceItem) => void;
  onClose: () => void;
  t: (key: string) => string;
}) {
  const [draft, setDraft] = useState<ReferenceItem | null>(initial);
  const [seen, setSeen] = useState<ReferenceItem | null>(initial);
  // A new reference to edit replaces the draft (React's "adjust state on prop change").
  if (initial !== seen) {
    setSeen(initial);
    setDraft(initial);
  }
  if (!draft) return null;

  const set = (changes: Partial<ReferenceItem>) => setDraft((d) => (d ? { ...d, ...changes } : d));
  const citation = formatReferenceCitation(draft, citationStyle);
  const unchanged = JSON.stringify(draft) === JSON.stringify(initial);
  const empty = !draft.authors && !draft.title && !draft.text;

  const field = (key: keyof ReferenceItem, label: string, className?: string) => (
    <div className={className}>
      <Label htmlFor={`ref-${key}`} className="mb-1.5">{label}</Label>
      <Input id={`ref-${key}`} value={String(draft[key] ?? "")} onChange={(e) => set({ [key]: e.target.value } as Partial<ReferenceItem>)} />
    </div>
  );

  return (
    <DialogShell
      open={open}
      onOpenChange={(o) => { if (!o) onClose(); }}
      kind="form"
      className="sm:max-w-2xl"
      title={isNew ? t("sd.references.addTitle") : t("sd.references.editTitle")}
      onConfirm={() => onSave(draft)}
      confirmLabel={isNew ? t("sd.references.add") : undefined}
      confirmDisabled={(!isNew && unchanged) || empty}
      dirtyTracked
    >
      <div className="rounded-md bg-muted/40 px-3 py-2">
        <p className="text-xs font-medium text-muted-foreground">{t("sd.references.preview")}</p>
        <p className="mt-0.5 min-h-5 text-sm text-foreground">{citation || draft.text || "—"}</p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
        <div className="sm:col-span-2">
          <Label htmlFor="ref-type" className="mb-1.5">{t("sd.references.type")}</Label>
          <Select value={draft.type} onValueChange={(v) => set({ type: v as ReferenceType })}>
            <SelectTrigger id="ref-type" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              {REFERENCE_TYPES.map((rt) => (
                <SelectItem key={rt} value={rt}>{t(`sd.references.refType.${rt}`)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {field("authors", t("sd.references.authors"), "sm:col-span-4")}
        {field("title", t("sd.references.refTitle"), "sm:col-span-6")}
        {field("journal", t("sd.references.journal"), "sm:col-span-4")}
        {field("year", t("sd.references.year"), "sm:col-span-2")}
        {field("volume", t("sd.references.volume"), "sm:col-span-2")}
        {field("issue", t("sd.references.issue"), "sm:col-span-2")}
        {field("pages", t("sd.references.pages"), "sm:col-span-2")}
        {field("doi", t("sd.references.doi"), "sm:col-span-3")}
        {field("url", t("sd.references.url"), "sm:col-span-3")}
        <div className="sm:col-span-6">
          <Label htmlFor="ref-text" className="mb-1.5">{t("sd.references.text")}</Label>
          <Textarea id="ref-text" rows={2} value={draft.text} onChange={(e) => set({ text: e.target.value })} />
        </div>
      </div>
    </DialogShell>
  );
}

export default function ReferencesSection() {
  const { activeProject, dispatch, state, t } = useStudyDesigner();
  const { confirmDelete, dialog: confirmDialog } = useConfirmDelete(t);
  // The reference in the dialog; `isNew` until it is saved.
  const [editing, setEditing] = useState<{ ref: ReferenceItem; isNew: boolean } | null>(null);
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
  // The protocol as it is now, for what is added once a lookup answers: references may have
  // been added or removed while it ran.
  const latest = useRef(activeProject);
  useEffect(() => {
    latest.current = activeProject;
  }, [activeProject]);
  const messageTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(messageTimer.current), []);
  if (!activeProject) return null;

  const readOnly = !state.editMode;
  const refs = [...activeProject.references].sort((a, b) => a.order - b.order);

  function updateRefs(newRefs: ReferenceItem[]) {
    dispatch({
      type: "UPDATE_SECTION",
      projectId: activeProject!.id,
      section: "references",
      data: newRefs,
    });
  }

  function addRef() {
    setEditing({ ref: { ...createDefaultReference(), order: refs.length }, isNew: true });
  }

  function saveRef(ref: ReferenceItem) {
    const exists = activeProject!.references.some((r) => r.id === ref.id);
    updateRefs(exists ? activeProject!.references.map((r) => (r.id === ref.id ? ref : r)) : [...activeProject!.references, ref]);
    setEditing(null);
  }

  function removeRef(id: string) {
    updateRefs(
      activeProject!.references
        .filter((r) => r.id !== id)
        .map((r, i) => ({ ...r, order: i })),
    );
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
      const projectId = activeProject!.id;
      const partial = await fetchDoi(doiInput.trim());
      const now = latest.current;
      // Another protocol opened meanwhile: the reference was asked for this one only.
      if (!now || now.id !== projectId) return;
      updateRefs([...now.references, createReferenceFromPartial(partial, now.references.length)]);
      setDoiInput("");
    } catch (e: unknown) {
      console.warn("DOI lookup failed:", e);
      setDoiError(t("sd.references.doiError"));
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
    clearTimeout(messageTimer.current);
    messageTimer.current = setTimeout(() => setImportMessage(""), 3000);
  }

  const citationStyle = activeProject.citationStyle || "vancouver";
  const citationStyleOptions: { value: CitationStyle; label: string }[] = [
    { value: "vancouver", label: t("sd.references.style.vancouver") },
    { value: "apa", label: t("sd.references.style.apa") },
    { value: "harvard", label: t("sd.references.style.harvard") },
    { value: "ama", label: t("sd.references.style.ama") },
    { value: "chicago", label: t("sd.references.style.chicago") },
    { value: "ieee", label: t("sd.references.style.ieee") },
    { value: "mla", label: t("sd.references.style.mla") },
    { value: "nature", label: t("sd.references.style.nature") },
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
      <SectionHeader title={t("sd.references.title")} description={t("sd.references.desc")} />
      {/* The citation style, its label beside it, at the left under the title. */}
      <div className="flex items-center gap-2">
        <Label htmlFor="citation-style" className="whitespace-nowrap">{t("sd.references.citationStyle")}</Label>
        <FieldInfo text={t("sd.references.citationStyleInfo")} />
        <Select value={citationStyle} onValueChange={(v) => setCitationStyle(v as CitationStyle)}>
          <SelectTrigger id="citation-style" className="w-56">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {citationStyleOptions.map((o) => (
              <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Import toolbar */}
      {!readOnly && (
        <div className="rounded-lg border border-border bg-card p-4 space-y-3">
          {/* DOI lookup */}
          <div className="flex items-center gap-2">
            <Search className="h-4 w-4 text-muted-foreground shrink-0" />
            <Input
              value={doiInput}
              onChange={(e) => setDoiInput(e.target.value)}
              placeholder={t("sd.references.doiPlaceholder")}
              aria-label={t("sd.references.doiLookup")}
              className="flex-1"
              onKeyDown={(e) => e.key === "Enter" && handleDoiLookup()}
            />
            <FieldInfo text={t("sd.references.doiInfo")} />
            <Button size="sm" className="gap-1 text-xs" onClick={handleDoiLookup} disabled={doiLoading || !doiInput.trim()}>
              {doiLoading ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
              {t("sd.references.doiImport")}
            </Button>
          </div>
          {doiError && <p className="text-xs text-destructive">{doiError}</p>}

          {/* Import buttons */}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              aria-pressed={importMode === "bibtex"}
              onClick={() => setImportMode(importMode === "bibtex" ? "" : "bibtex")}
              className="gap-1 text-xs aria-pressed:border-primary aria-pressed:bg-accent"
            >
              <FileText size={14} />
              {t("sd.references.bibtexImport")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              aria-pressed={importMode === "ris"}
              onClick={() => setImportMode(importMode === "ris" ? "" : "ris")}
              className="gap-1 text-xs aria-pressed:border-primary aria-pressed:bg-accent"
            >
              <FileText size={14} />
              {t("sd.references.risImport")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              aria-pressed={importMode === "zotero"}
              onClick={() => setImportMode(importMode === "zotero" ? "" : "zotero")}
              className="gap-1 text-xs aria-pressed:border-primary aria-pressed:bg-accent"
            >
              <FileText size={14} />
              {t("sd.references.zoteroImport")}
            </Button>
          </div>

          {/* Import textarea */}
          {importMode && (
            <div className="space-y-2">
              <Textarea
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder={t("sd.references.importPlaceholder")}
                rows={6}
                className="font-mono text-xs"
              />
              <div className="flex items-center gap-2">
                <Button size="sm" className="text-xs" onClick={handleImport} disabled={!importText.trim()}>
                  {t("sd.references.import")}
                </Button>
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
                citationStyle={citationStyle}
                onEdit={() => setEditing({ ref: r, isNew: false })}
                onRemove={() => confirmDelete(r.title || r.text, () => removeRef(r.id))}
                t={t}
              />
            ))}
          </SortableContext>
        </DndContext>

        {!readOnly && (
          <div className="flex justify-end">
            <Button size="sm" className="gap-1 text-xs" onClick={addRef}>
              <Plus size={14} />
              {t("sd.references.addManual")}
            </Button>
          </div>
        )}
      </div>

      <ReferenceDialog
        open={editing !== null}
        initial={editing?.ref ?? null}
        isNew={editing?.isNew ?? false}
        citationStyle={citationStyle}
        onSave={saveRef}
        onClose={() => setEditing(null)}
        t={t}
      />
      {confirmDialog}
    </div>
  );
}
