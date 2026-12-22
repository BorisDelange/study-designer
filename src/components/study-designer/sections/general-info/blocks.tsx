/**
 * General information's blocks, each placed by the protocol's template on a page
 * (`template-builtins.ts`): the identity (acronym, title, description), the study's type,
 * objective, status and version, its period, and its authors. They read and write
 * `protocol.generalInfo`. A block's label and help are the template's when it gives them.
 */
import { isAcronymTaken } from "@/lib/study-designer/project-names";
import { Textarea } from "@/components/ui/textarea";
import { useStudyDesigner } from "../../context/StudyDesignerContext";
import { FieldInfo } from "../../ui/FormField";
import type { GeneralInfo, StudyType, StudyObjective, StudyStatus } from "@/lib/study-designer/types";
import { ClipboardList, FlaskConical, Compass, CircleDot, Tag } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { EmptyValue, FactTile, IconSquare, StatusPill, ValueChip } from "./parts";
import { useProtocolStatuses } from "@/hooks/use-protocol-statuses";
import { useCan } from "@/hooks/use-session";
import { statusChoices, statusName, statusStyle } from "@/lib/study-designer/protocol-statuses";
import { StudyPeriodCard } from "./StudyPeriodCard";
import AuthorsPanel from "./AuthorsPanel";
import { VersionField } from "@/components/ui/version-field";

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

/** A choice among a few short values, as a row of chips: every option is visible, the chosen one coloured. */
function ChipChoice<V extends string>({
  options,
  value,
  onChange,
  label,
  selectedClass,
}: {
  options: { value: V; label: string; disabled?: boolean }[];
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
            disabled={o.disabled}
            onClick={() => onChange(o.value)}
            className={cn(
              "rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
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

/** What a block is given by its page: the template's label and help, if any. */
export interface BlockProps {
  label?: string;
  help?: string;
  locale: string;
}

/** The protocol's general information, its writer, and whether it is being edited. */
function useGeneralInfo() {
  const { activeProject, dispatch, state, t } = useStudyDesigner();
  const info = activeProject?.generalInfo;
  const update = (changes: Partial<GeneralInfo>) => {
    if (!activeProject) return;
    dispatch({ type: "UPDATE_SECTION", projectId: activeProject.id, section: "generalInfo", data: { ...activeProject.generalInfo, ...changes } });
  };
  return { info, update, readOnly: !state.editMode, t, state, activeProject };
}

/** What the protocol is called: its acronym (unique among the protocols), title and description. */
export function IdentityBlock(_: BlockProps) {
  const { info, update, readOnly, t, state, activeProject } = useGeneralInfo();
  if (!info || !activeProject) return null;
  const acronymDuplicate = isAcronymTaken(state.projects, activeProject.id, info.acronym);
  return (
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
            <div className="flex items-center gap-1">
              <label htmlFor="sd-acronym" className="block text-sm font-medium text-foreground/80">{t("sd.generalInfo.acronym")}</label>
              <FieldInfo text={t("sd.generalInfo.acronymInfo")} />
            </div>
            <Input id="sd-acronym" value={info.acronym} onChange={(e) => update({ acronym: e.target.value })} aria-invalid={acronymDuplicate || undefined} />
            {acronymDuplicate && <p className="text-xs text-destructive">{t("sd.project.duplicateAcronym")}</p>}
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center gap-1">
              <label htmlFor="sd-title" className="block text-sm font-medium text-foreground/80">{t("sd.generalInfo.studyTitle")}</label>
              <FieldInfo text={t("sd.generalInfo.studyTitleInfo")} />
            </div>
            <Input id="sd-title" value={info.title} onChange={(e) => update({ title: e.target.value })} />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <div className="flex items-center gap-1">
              <label htmlFor="sd-description" className="block text-sm font-medium text-foreground/80">{t("sd.generalInfo.description")}</label>
              <FieldInfo text={t("sd.generalInfo.descriptionInfo")} />
            </div>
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
  );
}

export function StudyTypeBlock({ label, help }: BlockProps) {
  const { info, update, readOnly, t } = useGeneralInfo();
  if (!info) return null;
  const typeLabel = info.studyType === "other" && info.studyTypeOther ? info.studyTypeOther : info.studyType ? t(`sd.studyType.${info.studyType}`) : "";
  return (
    <FactTile icon={FlaskConical} hue="blue" label={label || t("sd.generalInfo.studyType")} info={help || t("sd.generalInfo.studyTypeInfo")} htmlFor={readOnly ? undefined : "sd-study-type"}>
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
  );
}

export function StudyObjectiveBlock({ label, help }: BlockProps) {
  const { info, update, readOnly, t } = useGeneralInfo();
  if (!info) return null;
  const objectiveLabel =
    info.studyObjective === "other" && info.studyObjectiveOther ? info.studyObjectiveOther : info.studyObjective ? t(`sd.studyObjective.${info.studyObjective}`) : "";
  return (
    <FactTile icon={Compass} hue="amber" label={label || t("sd.generalInfo.studyObjective")} info={help || t("sd.generalInfo.studyObjectiveInfo")}>
      {readOnly ? (
        objectiveLabel ? <ValueChip hue="amber">{objectiveLabel}</ValueChip> : <EmptyValue />
      ) : (
        <div className="space-y-2">
          <ChipChoice
            label={label || t("sd.generalInfo.studyObjective")}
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
  );
}

export function StatusBlock({ label, help, locale }: BlockProps) {
  const { info, update, readOnly, t } = useGeneralInfo();
  const { statuses } = useProtocolStatuses();
  const mayRestricted = useCan()("status:restricted");
  if (!info) return null;
  const { choices, locked } = statusChoices(statuses, info.status, mayRestricted);
  return (
    <FactTile icon={CircleDot} hue="rose" label={label || t("sd.generalInfo.status")} info={help || t("sd.generalInfo.statusInfo")}>
      {readOnly ? (
        info.status ? <StatusPill status={info.status} /> : <EmptyValue />
      ) : (
        <div className="space-y-1">
          <ChipChoice
            label={label || t("sd.generalInfo.status")}
            options={choices.map((c) => ({ value: c.id, label: statusName(c.id, locale, statuses), disabled: c.disabled }))}
            value={info.status}
            onChange={(v) => update({ status: v })}
            selectedClass={(v) => statusStyle(v, statuses).pill}
          />
          {(locked || choices.some((c) => c.disabled)) && <p className="text-[11px] text-muted-foreground">{t(locked ? "sd.status.lockedHint" : "sd.status.restrictedHint")}</p>}
        </div>
      )}
    </FactTile>
  );
}

export function VersionBlock({ label, help }: BlockProps) {
  const { info, update, readOnly, t } = useGeneralInfo();
  if (!info) return null;
  return (
    <FactTile icon={Tag} hue="slate" label={label || t("sd.generalInfo.version")} info={help || t("sd.generalInfo.versionInfo")} htmlFor={readOnly ? undefined : "sd-version"}>
      {readOnly ? (
        info.version ? <span className="font-mono">{info.version}</span> : <EmptyValue />
      ) : (
        <VersionField id="sd-version" value={info.version} onChange={(version) => update({ version })} labels={{ major: t("sd.version.major"), minor: t("sd.version.minor"), patch: t("sd.version.patch") }} />
      )}
    </FactTile>
  );
}

export function StudyPeriodBlock({ locale }: BlockProps) {
  const { info, update, readOnly, t } = useGeneralInfo();
  if (!info) return null;
  return <StudyPeriodCard startDate={info.startDate} endDate={info.endDate} onChange={update} readOnly={readOnly} locale={locale} t={t} />;
}

export function AuthorsBlock({ locale }: BlockProps) {
  const { info, update, readOnly, t } = useGeneralInfo();
  if (!info) return null;
  return <AuthorsPanel authors={info.authors} onChange={(authors) => update({ authors })} readOnly={readOnly} locale={locale} t={t} />;
}
