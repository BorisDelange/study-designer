import { useStudyDesigner } from "../context/StudyDesignerContext";
import { FormField, FormSelect, FormDate } from "../ui/FormField";
import { generateId } from "@/lib/study-designer/defaults";
import type { GeneralInfo, Author, StudyType, StudyObjective, StudyStatus } from "@/lib/study-designer/types";
import { Plus, Trash2, GripVertical } from "lucide-react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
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

function SortableAuthorCard({
  author,
  readOnly,
  onUpdate,
  onRemove,
  t,
}: {
  author: Author;
  readOnly: boolean;
  onUpdate: (id: string, changes: Partial<Author>) => void;
  onRemove: (id: string) => void;
  t: (key: string) => string;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: author.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  const fullName = `${author.firstName} ${author.lastName}`.trim();
  const professionLabel = author.profession ? t(`sd.profession.${author.profession}`) : "";
  const roleInstitution = [author.role, professionLabel, author.institution].filter(Boolean).join(" — ");

  // Compact read-only view
  if (readOnly) {
    return (
      <div ref={setNodeRef} style={style} className="flex items-center gap-3 rounded-md border border-border px-4 py-2.5">
        <span className="text-sm font-medium text-foreground">
          {fullName || t("sd.generalInfo.authorName")}
        </span>
        {roleInstitution && (
          <>
            <span className="text-muted-foreground/30">|</span>
            <span className="text-xs text-muted-foreground">{roleInstitution}</span>
          </>
        )}
        {author.email && (
          <>
            <span className="text-muted-foreground/30">|</span>
            <a href={`mailto:${author.email}`} className="text-xs text-violet-600 dark:text-violet-400 hover:underline">{author.email}</a>
          </>
        )}
        {author.orcid && (
          <>
            <span className="text-muted-foreground/30">|</span>
            <a href={`https://orcid.org/${author.orcid}`} target="_blank" rel="noopener noreferrer" className="text-xs text-muted-foreground font-mono hover:underline">{author.orcid}</a>
          </>
        )}
      </div>
    );
  }

  // Full edit view
  return (
    <div ref={setNodeRef} style={style} className="rounded-md border border-border p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button
            type="button"
            {...attributes}
            {...listeners}
            className="cursor-grab active:cursor-grabbing text-muted-foreground/50 hover:text-muted-foreground touch-none"
          >
            <GripVertical className="h-4 w-4" />
          </button>
          <span className="text-sm font-medium text-foreground">
            {fullName || t("sd.generalInfo.authorName")}
          </span>
        </div>
        <button
          onClick={() => onRemove(author.id)}
          className="rounded p-1 text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <FormField
          label={t("sd.generalInfo.authorFirstName")}
          value={author.firstName}
          onChange={(v) => onUpdate(author.id, { firstName: v })}
        />
        <FormField
          label={t("sd.generalInfo.authorLastName")}
          value={author.lastName}
          onChange={(v) => onUpdate(author.id, { lastName: v })}
        />
        <FormField
          label={t("sd.generalInfo.authorRole")}
          value={author.role}
          onChange={(v) => onUpdate(author.id, { role: v })}
          tooltip={t("sd.generalInfo.roleTooltip")}
        />
        <FormSelect
          label={t("sd.generalInfo.authorProfession")}
          value={author.profession}
          onChange={(v) => onUpdate(author.id, { profession: v })}
          options={[
            { value: "data_scientist", label: t("sd.profession.data_scientist") },
            { value: "clinician", label: t("sd.profession.clinician") },
            { value: "statistician", label: t("sd.profession.statistician") },
            { value: "other", label: t("sd.profession.other") },
          ]}
          placeholder="—"
          tooltip={t("sd.generalInfo.professionTooltip")}
        />
        <FormField
          label={t("sd.generalInfo.authorInstitution")}
          value={author.institution}
          onChange={(v) => onUpdate(author.id, { institution: v })}
          tooltip={t("sd.generalInfo.institutionTooltip")}
        />
        <FormField
          label={t("sd.generalInfo.authorEmail")}
          value={author.email}
          onChange={(v) => onUpdate(author.id, { email: v })}
          type="email"
          tooltip={t("sd.generalInfo.emailTooltip")}
        />
        <FormField
          label={t("sd.generalInfo.authorOrcid")}
          value={author.orcid}
          onChange={(v) => onUpdate(author.id, { orcid: v })}
          placeholder="0000-0000-0000-0000"
          tooltip={t("sd.generalInfo.orcidTooltip")}
        />
      </div>
    </div>
  );
}

export default function GeneralInfoSection() {
  const { activeProject, dispatch, state, t } = useStudyDesigner();
  if (!activeProject) return null;

  const info = activeProject.generalInfo;
  const readOnly = !state.editMode;

  const acronymDuplicate = info.acronym.trim() !== "" && state.projects.some(
    (p) => p.id !== activeProject.id && p.generalInfo?.acronym?.trim().toLowerCase() === info.acronym.trim().toLowerCase(),
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor),
  );

  function update(changes: Partial<GeneralInfo>) {
    dispatch({
      type: "UPDATE_SECTION",
      projectId: activeProject!.id,
      section: "generalInfo",
      data: { ...info, ...changes },
    });
  }

  function updateAuthor(id: string, changes: Partial<Author>) {
    update({
      authors: info.authors.map((a) =>
        a.id === id ? { ...a, ...changes } : a,
      ),
    });
  }

  function addAuthor() {
    update({
      authors: [
        ...info.authors,
        { id: generateId(), firstName: "", lastName: "", role: "", profession: "", institution: "", email: "", orcid: "" },
      ],
    });
  }

  function removeAuthor(id: string) {
    update({ authors: info.authors.filter((a) => a.id !== id) });
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = info.authors.findIndex((a) => a.id === active.id);
    const newIndex = info.authors.findIndex((a) => a.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    update({ authors: arrayMove(info.authors, oldIndex, newIndex) });
  }

  const studyTypeOptions: { value: StudyType; label: string }[] = [
    { value: "retrospective_cohort", label: t("sd.studyType.retrospective_cohort") },
    { value: "prospective_cohort", label: t("sd.studyType.prospective_cohort") },
    { value: "case_control", label: t("sd.studyType.case_control") },
    { value: "nested_case_control", label: t("sd.studyType.nested_case_control") },
    { value: "cross_sectional", label: t("sd.studyType.cross_sectional") },
    { value: "randomized_controlled_trial", label: t("sd.studyType.randomized_controlled_trial") },
    { value: "other", label: t("sd.studyType.other") },
  ];

  const studyObjectiveOptions: { value: StudyObjective; label: string }[] = [
    { value: "descriptive", label: t("sd.studyObjective.descriptive") },
    { value: "etiological", label: t("sd.studyObjective.etiological") },
    { value: "prognostic", label: t("sd.studyObjective.prognostic") },
    { value: "diagnostic", label: t("sd.studyObjective.diagnostic") },
    { value: "therapeutic", label: t("sd.studyObjective.therapeutic") },
    { value: "predictive", label: t("sd.studyObjective.predictive") },
    { value: "other", label: t("sd.studyObjective.other") },
  ];

  const statusOptions: { value: StudyStatus; label: string }[] = [
    { value: "draft", label: t("sd.status.draft") },
    { value: "submitted", label: t("sd.status.submitted") },
    { value: "approved", label: t("sd.status.approved") },
    { value: "archived", label: t("sd.status.archived") },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold text-foreground">
          {t("sd.generalInfo.title")}
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          {t("sd.generalInfo.desc")}
        </p>
      </div>

      <Tabs defaultValue="details">
        <TabsList className="w-full justify-center">
          <TabsTrigger value="details">{t("sd.generalInfo.tabDetails")}</TabsTrigger>
          <TabsTrigger value="authors">{t("sd.generalInfo.tabAuthors")}</TabsTrigger>
        </TabsList>

        <TabsContent value="details">
          <div className="rounded-lg border border-border bg-card p-6 space-y-4">
            <FormField
              label={t("sd.generalInfo.acronym")}
              value={info.acronym}
              onChange={(v) => update({ acronym: v })}
              readOnly={readOnly}
              error={acronymDuplicate ? t("sd.project.duplicateAcronym") : undefined}
            />
            <FormField
              label={t("sd.generalInfo.studyTitle")}
              value={info.title}
              onChange={(v) => update({ title: v })}
              readOnly={readOnly}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <FormSelect
                  label={t("sd.generalInfo.studyType")}
                  value={info.studyType}
                  onChange={(v) => update({ studyType: v as StudyType })}
                  options={studyTypeOptions}
                  placeholder="—"
                  readOnly={readOnly}
                />
                {info.studyType === "other" && !readOnly && (
                  <FormField
                    label={t("sd.generalInfo.studyTypeOther")}
                    value={info.studyTypeOther}
                    onChange={(v) => update({ studyTypeOther: v })}
                    readOnly={readOnly}
                  />
                )}
              </div>
              <div className="space-y-2">
                <FormSelect
                  label={t("sd.generalInfo.studyObjective")}
                  value={info.studyObjective}
                  onChange={(v) => update({ studyObjective: v as StudyObjective })}
                  options={studyObjectiveOptions}
                  placeholder="—"
                  readOnly={readOnly}
                />
                {info.studyObjective === "other" && !readOnly && (
                  <FormField
                    label={t("sd.generalInfo.studyObjectiveOther")}
                    value={info.studyObjectiveOther}
                    onChange={(v) => update({ studyObjectiveOther: v })}
                    readOnly={readOnly}
                  />
                )}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormDate
                label={t("sd.generalInfo.startDate")}
                value={info.startDate}
                onChange={(v) => update({ startDate: v })}
                readOnly={readOnly}
              />
              <FormDate
                label={t("sd.generalInfo.endDate")}
                value={info.endDate}
                onChange={(v) => update({ endDate: v })}
                readOnly={readOnly}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField
                label={t("sd.generalInfo.version")}
                value={info.version}
                onChange={(v) => update({ version: v })}
                placeholder="1.0.0"
                readOnly={readOnly}
              />
              <FormSelect
                label={t("sd.generalInfo.status")}
                value={info.status}
                onChange={(v) => update({ status: v as StudyStatus })}
                options={statusOptions}
                placeholder="—"
                readOnly={readOnly}
              />
            </div>
          </div>
        </TabsContent>

        <TabsContent value="authors">
          <div className="rounded-lg border border-border bg-card p-6 space-y-4">
            {info.authors.length === 0 && (
              <p className="text-sm text-muted-foreground italic">
                {readOnly ? "—" : t("sd.generalInfo.noAuthors")}
              </p>
            )}

            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              modifiers={[restrictToVerticalAxis]}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={info.authors.map((a) => a.id)}
                strategy={verticalListSortingStrategy}
              >
                {info.authors.map((author) => (
                  <SortableAuthorCard
                    key={author.id}
                    author={author}
                    readOnly={readOnly}
                    onUpdate={updateAuthor}
                    onRemove={removeAuthor}
                    t={t}
                  />
                ))}
              </SortableContext>
            </DndContext>

            {!readOnly && (
              <button
                onClick={addAuthor}
                className="inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
              >
                <Plus className="h-3 w-3" />
                {t("sd.generalInfo.addAuthor")}
              </button>
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
