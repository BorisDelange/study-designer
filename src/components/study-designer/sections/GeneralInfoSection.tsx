import { useUrlTab } from "@/hooks/use-url-tab";
import { useConfirmDelete } from "../ui/useConfirmDelete";
import { isAcronymTaken } from "@/lib/study-designer/project-names";
import { Textarea } from "@/components/ui/textarea";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { FormField, FormSelect } from "../ui/FormField";
import { generateId } from "@/lib/study-designer/defaults";
import type { GeneralInfo, Author, StudyType, StudyObjective, StudyStatus } from "@/lib/study-designer/types";
import { Plus, Trash2, GripVertical, ClipboardList, FlaskConical, Compass, CircleDot, Tag, FileText, Users, UserRoundPlus } from "lucide-react";
import { profileDisplayName } from "@/lib/user-profile";
import { useProfile } from "@/hooks/use-profile";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { EmptyValue, FactTile, IconSquare, STATUS_STYLE, StatusPill, ValueChip } from "./general-info/parts";
import { StudyPeriodCard } from "./general-info/StudyPeriodCard";
import { AuthorCard, initials } from "./general-info/AuthorCard";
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

  if (readOnly) {
    return (
      <div ref={setNodeRef} style={style}>
        <AuthorCard author={author} t={t} />
      </div>
    );
  }

  // Full edit view
  return (
    <div ref={setNodeRef} style={style} className="rounded-xl border bg-card p-4 space-y-3 shadow-sm">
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
          <span className="flex size-7 items-center justify-center rounded-full bg-violet-500/15 text-xs font-semibold text-violet-700 dark:text-violet-300" aria-hidden>
            {initials(author)}
          </span>
          <span className="text-sm font-medium text-foreground">
            {fullName || t("sd.generalInfo.authorName")}
          </span>
        </div>
        <Button variant="ghost" size="icon-sm" onClick={() => onRemove(author.id)} aria-label={t("sd.dashboard.delete")} className="text-muted-foreground hover:text-destructive">
          <Trash2 size={14} />
        </Button>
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

const STUDY_TYPES: StudyType[] = [
  "retrospective_cohort",
  "prospective_cohort",
  "case_control",
  "nested_case_control",
  "cross_sectional",
  "randomized_controlled_trial",
  "other",
];
const STUDY_OBJECTIVES: StudyObjective[] = ["descriptive", "etiological", "prognostic", "diagnostic", "therapeutic", "predictive", "other"];
const STATUSES: StudyStatus[] = ["draft", "submitted", "approved", "archived"];

/** A choice among a few short values, as a row of chips: every option is visible, the chosen one coloured. */
function ChipChoice<V extends string>({
  options,
  value,
  onChange,
  label,
  selectedClass,
}: {
  options: { value: V; label: string }[];
  value: string;
  onChange: (v: V) => void;
  label: string;
  selectedClass: (v: V) => string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(o.value)}
            className={cn(
              "rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              selected ? cn("border-transparent", selectedClass(o.value)) : "text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

const GENERAL_INFO_TABS = ["details", "authors"] as const;

export default function GeneralInfoSection({ locale }: { locale: string }) {
  const { activeProject, dispatch, state, t } = useStudyDesigner();
  const profile = useProfile();
  const { confirmDelete, dialog: confirmDialog } = useConfirmDelete(t);
  const [tab, setTab] = useUrlTab({ key: `general-info:${activeProject?.id}`, tabs: GENERAL_INFO_TABS, defaultTab: "details" });
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor),
  );
  if (!activeProject) return null;

  const info = activeProject.generalInfo;
  const readOnly = !state.editMode;

  const acronymDuplicate = isAcronymTaken(state.projects, activeProject.id, info.acronym);

  function update(changes: Partial<GeneralInfo>) {
    dispatch({
      type: "UPDATE_SECTION",
      projectId: activeProject!.id,
      section: "generalInfo",
      data: { ...info, ...changes },
    });
  }

  function updateAuthor(id: string, changes: Partial<Author>) {
    update({ authors: info.authors.map((a) => (a.id === id ? { ...a, ...changes } : a)) });
  }

  function addAuthor() {
    update({
      authors: [
        ...info.authors,
        { id: generateId(), firstName: "", lastName: "", role: "", profession: "", institution: "", email: "", orcid: "" },
      ],
    });
  }

  // The user's profile as an author, unless it is already in the list.
  const profileName = profileDisplayName(profile);
  const profileListed = info.authors.some((a) => profileDisplayName(a).toLowerCase() === profileName.toLowerCase());
  function addMe() {
    update({
      authors: [
        ...info.authors,
        {
          id: generateId(),
          firstName: profile.firstName,
          lastName: profile.lastName,
          role: "",
          profession: profile.profession,
          institution: profile.affiliation,
          email: profile.email,
          orcid: profile.orcid,
        },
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

  const typeLabel = info.studyType === "other" && info.studyTypeOther ? info.studyTypeOther : info.studyType ? t(`sd.studyType.${info.studyType}`) : "";
  const objectiveLabel =
    info.studyObjective === "other" && info.studyObjectiveOther ? info.studyObjectiveOther : info.studyObjective ? t(`sd.studyObjective.${info.studyObjective}`) : "";

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold text-foreground">{t("sd.generalInfo.title")}</h2>
        <p className="text-sm text-muted-foreground mt-1">{t("sd.generalInfo.desc")}</p>
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as (typeof GENERAL_INFO_TABS)[number])}>
        <TabsList>
          <TabsTrigger value="details" className="gap-1.5 px-3">
            <FileText size={14} />
            {t("sd.generalInfo.tabDetails")}
          </TabsTrigger>
          <TabsTrigger value="authors" className="gap-1.5 px-3">
            <Users size={14} />
            {t("sd.generalInfo.tabAuthors")}
            {info.authors.length > 0 && <Badge variant="secondary" className="px-1.5">{info.authors.length}</Badge>}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="details" className="space-y-3">
          {/* Identity: what the protocol is called, and where it stands. */}
          <div className="rounded-xl border bg-card p-4 shadow-sm">
            {readOnly ? (
              <div className="flex items-start gap-3">
                <IconSquare icon={ClipboardList} hue="violet" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-muted-foreground">{t("sd.generalInfo.acronym")}</p>
                  <p className="text-base font-semibold text-foreground">{info.acronym || <EmptyValue />}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{info.title || <EmptyValue />}</p>
                  {info.description && (
                    <p className="mt-3 whitespace-pre-line border-t pt-3 text-sm leading-6 text-foreground/90">{info.description}</p>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-3">
                <IconSquare icon={ClipboardList} hue="violet" />
                <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-[minmax(0,14rem)_1fr]">
                  <div className="space-y-1.5">
                    <label htmlFor="sd-acronym" className="block text-sm font-medium text-foreground/80">{t("sd.generalInfo.acronym")}</label>
                    <Input id="sd-acronym" value={info.acronym} onChange={(e) => update({ acronym: e.target.value })} aria-invalid={acronymDuplicate || undefined} />
                    {acronymDuplicate && <p className="text-xs text-destructive">{t("sd.project.duplicateAcronym")}</p>}
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="sd-title" className="block text-sm font-medium text-foreground/80">{t("sd.generalInfo.studyTitle")}</label>
                    <Input id="sd-title" value={info.title} onChange={(e) => update({ title: e.target.value })} />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <label htmlFor="sd-description" className="block text-sm font-medium text-foreground/80">{t("sd.generalInfo.description")}</label>
                    <Textarea
                      id="sd-description"
                      value={info.description ?? ""}
                      onChange={(e) => update({ description: e.target.value })}
                      placeholder={t("sd.generalInfo.descriptionPlaceholder")}
                      rows={3}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <FactTile icon={FlaskConical} hue="blue" label={t("sd.generalInfo.studyType")} htmlFor={readOnly ? undefined : "sd-study-type"}>
              {readOnly ? (
                typeLabel ? <ValueChip hue="blue">{typeLabel}</ValueChip> : <EmptyValue />
              ) : (
                <div className="space-y-2">
                  <Select value={info.studyType || undefined} onValueChange={(v) => update({ studyType: v as StudyType })}>
                    <SelectTrigger id="sd-study-type" size="sm">
                      <SelectValue placeholder="—" />
                    </SelectTrigger>
                    <SelectContent>
                      {STUDY_TYPES.map((v) => (
                        <SelectItem key={v} value={v}>{t(`sd.studyType.${v}`)}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {info.studyType === "other" && (
                    <Input
                      value={info.studyTypeOther}
                      onChange={(e) => update({ studyTypeOther: e.target.value })}
                      placeholder={t("sd.generalInfo.studyTypeOther")}
                      aria-label={t("sd.generalInfo.studyTypeOther")}
                    />
                  )}
                </div>
              )}
            </FactTile>

            <FactTile icon={Compass} hue="amber" label={t("sd.generalInfo.studyObjective")}>
              {readOnly ? (
                objectiveLabel ? <ValueChip hue="amber">{objectiveLabel}</ValueChip> : <EmptyValue />
              ) : (
                <div className="space-y-2">
                  <ChipChoice
                    label={t("sd.generalInfo.studyObjective")}
                    options={STUDY_OBJECTIVES.map((v) => ({ value: v, label: t(`sd.studyObjective.${v}`) }))}
                    value={info.studyObjective}
                    onChange={(v) => update({ studyObjective: v })}
                    selectedClass={() => "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"}
                  />
                  {info.studyObjective === "other" && (
                    <Input
                      value={info.studyObjectiveOther}
                      onChange={(e) => update({ studyObjectiveOther: e.target.value })}
                      placeholder={t("sd.generalInfo.studyObjectiveOther")}
                      aria-label={t("sd.generalInfo.studyObjectiveOther")}
                    />
                  )}
                </div>
              )}
            </FactTile>

            <FactTile icon={CircleDot} hue="rose" label={t("sd.generalInfo.status")}>
              {readOnly ? (
                info.status ? <StatusPill status={info.status} label={t(`sd.status.${info.status}`)} /> : <EmptyValue />
              ) : (
                <ChipChoice
                  label={t("sd.generalInfo.status")}
                  options={STATUSES.map((v) => ({ value: v, label: t(`sd.status.${v}`) }))}
                  value={info.status}
                  onChange={(v) => update({ status: v })}
                  selectedClass={(v) => STATUS_STYLE[v].pill}
                />
              )}
            </FactTile>

            <FactTile icon={Tag} hue="slate" label={t("sd.generalInfo.version")} htmlFor={readOnly ? undefined : "sd-version"}>
              {readOnly ? (
                info.version ? <span className="font-mono">{info.version}</span> : <EmptyValue />
              ) : (
                <Input id="sd-version" value={info.version} onChange={(e) => update({ version: e.target.value })} placeholder="1.0.0" className="w-32 font-mono" />
              )}
            </FactTile>
          </div>

          <StudyPeriodCard
            startDate={info.startDate}
            endDate={info.endDate}
            onChange={update}
            readOnly={readOnly}
            locale={locale}
            t={t}
          />
        </TabsContent>

        <TabsContent value="authors">
          <div className="space-y-3">
            {info.authors.length === 0 && (
              <div className="rounded-xl border bg-card p-6 text-center text-sm text-muted-foreground">
                {t("sd.generalInfo.noAuthors")}
              </div>
            )}

            <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[restrictToVerticalAxis]} onDragEnd={handleDragEnd}>
              <SortableContext items={info.authors.map((a) => a.id)} strategy={verticalListSortingStrategy}>
                <div className={cn(readOnly ? "grid gap-3 sm:grid-cols-2" : "space-y-3")}>
                  {info.authors.map((author) => (
                    <SortableAuthorCard key={author.id} author={author} readOnly={readOnly} onUpdate={updateAuthor} onRemove={(id) => confirmDelete(profileDisplayName(author), () => removeAuthor(id))} t={t} />
                  ))}
                </div>
              </SortableContext>
            </DndContext>

            {!readOnly && (
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" className="gap-1.5" onClick={addAuthor}>
                  <Plus size={14} />
                  {t("sd.generalInfo.addAuthor")}
                </Button>
                {profileName && !profileListed && (
                  <Button variant="outline" size="sm" className="gap-1.5" onClick={addMe}>
                    <UserRoundPlus size={14} />
                    {t("sd.generalInfo.addMe")}
                  </Button>
                )}
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>
      {confirmDialog}
    </div>
  );
}
