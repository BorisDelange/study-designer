import { useEffect, useId, useState } from "react";
import { useStudyDesigner } from "./context/StudyDesignerContext";
import { DialogShell } from "@/components/ui/dialog-shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EntityDialogTabs } from "@/components/ui/entity-dialog-tabs";
import MembersPanel from "@/components/server/MembersPanel";
import { isServerMode } from "@/lib/deployment";
import { VersionField } from "@/components/ui/version-field";
import { RequiredMark } from "@/components/ui/required-mark";
import type { ProtocolBadge, StudyProtocol, StudyStatus } from "@/lib/study-designer/types";
import { InfoTip } from "./ui/InfoTip";
import { useProtocolStatuses } from "@/hooks/use-protocol-statuses";
import { useCan } from "@/hooks/use-session";
import { statusChoices, statusName, statusStyle } from "@/lib/study-designer/protocol-statuses";
import { cn } from "@/lib/utils";
import { badgeSuggestions } from "@/lib/study-designer/badges";
import { BadgeEditor } from "./ui/ProtocolBadges";
import { isAcronymTaken } from "@/lib/study-designer/project-names";
import { createDefaultProtocol } from "@/lib/study-designer/defaults";
import { stampAuthored } from "@/lib/user-profile";
import { useProtocolTemplates } from "@/hooks/use-protocol-templates";
import { DEFAULT_TEMPLATE_ID, localizedText, protocolTemplate, withFieldDefaults } from "@/lib/study-designer/protocol-template";
import { currentVersion, ownTemplates } from "@/lib/study-designer/protocol-template-library";


/**
 * Edit what a protocol is called and what it is about, as Linkr's project dialog: General
 * holds the acronym (its short name, on cards and in the header chip), the full title, a
 * one-line description and, on create, the template; Metadata holds the status, the badges
 * and the version. The same
 * fields are editable in General information; this dialog reaches them from the
 * dashboard card and the header chip's menu without switching to edit mode.
 *
 * With no `project`, it creates one: the acronym is asked first (required, unique), and
 * the new protocol opens once created.
 */
export default function ProjectEditDialog({
  project,
  open,
  onOpenChange,
}: {
  project: StudyProtocol | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { state, dispatch, t, locale } = useStudyDesigner();
  const { templates } = useProtocolTemplates();
  const [templateId, setTemplateId] = useState(DEFAULT_TEMPLATE_ID);
  const [acronym, setAcronym] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [badges, setBadges] = useState<ProtocolBadge[]>([]);
  const [status, setStatus] = useState<StudyStatus | "">("draft");
  const { statuses } = useProtocolStatuses();
  const mayRestricted = useCan()("status:restricted");
  // Against the status the protocol has, not the one being picked: leaving a restricted status is restricted too.
  const statusChoice = statusChoices(statuses, project?.generalInfo?.status ?? "", mayRestricted);
  const [version, setVersion] = useState("1.0.0");
  const ids = useId();

  // Load the current values each time the dialog opens, so a cancelled edit leaves nothing behind.
  useEffect(() => {
    if (!open) return;
    setAcronym(project?.generalInfo?.acronym ?? "");
    setTitle(project?.generalInfo?.title ?? "");
    setDescription(project?.generalInfo?.description ?? "");
    setBadges(project?.badges ?? []);
    setStatus(project ? (project.generalInfo?.status ?? "") : "draft");
    setVersion(project ? (project.generalInfo?.version ?? "") : "1.0.0");
    setTemplateId(DEFAULT_TEMPLATE_ID);
  }, [open, project]);

  const creating = project === null;
  const taken = isAcronymTaken(state.projects, project?.id ?? "", acronym);
  const unchanged =
    !creating &&
    acronym === (project.generalInfo?.acronym ?? "") &&
    title === (project.generalInfo?.title ?? "") &&
    description === (project.generalInfo?.description ?? "") &&
    status === (project.generalInfo?.status ?? "") &&
    version === (project.generalInfo?.version ?? "") &&
    JSON.stringify(badges) === JSON.stringify(project.badges ?? []);

  function create() {
    const created = { ...createDefaultProtocol(), ...stampAuthored() };
    created.generalInfo = { ...created.generalInfo, acronym: acronym.trim(), title: title.trim(), description: description.trim(), status, version: version.trim() };
    if (badges.length) created.badges = badges;
    // The template's current version, copied: a later change to the template never moves it.
    const entry = templates.find((e) => e.template.id === templateId);
    if (entry) created.template = structuredClone(currentVersion(entry));
    // The template's default values (a regulation's usual wording…), in the page's language.
    dispatch({ type: "CREATE_PROJECT", project: withFieldDefaults(created, protocolTemplate(created), locale) });
    onOpenChange(false);
  }

  function save() {
    if (!project) return create();
    dispatch({
      type: "UPDATE_SECTION",
      projectId: project.id,
      section: "generalInfo",
      data: { ...project.generalInfo, acronym: acronym.trim(), title: title.trim(), description: description.trim(), status, version: version.trim() },
    });
    if (JSON.stringify(badges) !== JSON.stringify(project.badges ?? [])) {
      dispatch({ type: "UPDATE_SECTION", projectId: project.id, section: "badges", data: badges });
    }
    onOpenChange(false);
  }

  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      kind="form"
      title={t(creating ? "sd.dashboard.newProject" : "sd.project.editTitle")}
      description={t("sd.project.editDesc")}
      onConfirm={save}
      confirmLabel={creating ? t("sd.project.create") : undefined}
      confirmDisabled={taken || unchanged || (creating && !acronym.trim())}
      dirtyTracked={!creating}
    >
      <EntityDialogTabs
        generalIncomplete={creating && !acronym.trim()}
        extraTabs={isServerMode() && project && !creating ? [{ value: "members", label: t("sd.members.tab"), content: <MembersPanel protocolId={project.id} t={t} /> }] : []}
        general={
          <>
            <div className="space-y-1.5">
              <Label htmlFor={`${ids}-acronym`}>
                {t("sd.generalInfo.acronym")}
                {creating && <RequiredMark />}
              </Label>
              <Input
                id={`${ids}-acronym`}
                value={acronym}
                onChange={(e) => setAcronym(e.target.value)}
                aria-invalid={taken || undefined}
                aria-required={creating || undefined}
                autoFocus
              />
              {taken && <p className="text-xs text-destructive">{t("sd.project.duplicateAcronym")}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${ids}-title`}>{t("sd.generalInfo.studyTitle")}</Label>
              <Input id={`${ids}-title`} value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${ids}-description`}>{t("sd.generalInfo.description")}</Label>
              <Input
                id={`${ids}-description`}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t("sd.project.descriptionPlaceholder")}
              />
            </div>
            {creating && templates.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1">
                  <Label htmlFor={`${ids}-template`}>{t("sd.project.template")}</Label>
                  <InfoTip label={t("sd.info.field")}>{t("sd.project.templateHint")}</InfoTip>
                </div>
                <Select value={templateId} onValueChange={setTemplateId}>
                  <SelectTrigger id={`${ids}-template`} className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={DEFAULT_TEMPLATE_ID}>{t("sd.templates.defaultName")}</SelectItem>
                    {ownTemplates(templates).map((e) => (
                      <SelectItem key={e.template.id} value={e.template.id}>
                        {localizedText(e.template.name, locale)} · v{currentVersion(e).version}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </>
        }
        metadata={
          <>
            <div className="space-y-1.5">
              <Label htmlFor={`${ids}-status`}>{t("sd.generalInfo.status")}</Label>
              <Select value={status || undefined} onValueChange={(v) => setStatus(v as StudyStatus)} disabled={statusChoice.locked}>
                <SelectTrigger id={`${ids}-status`} className="w-48">
                  <SelectValue placeholder={t("sd.generalInfo.noStatus")} />
                </SelectTrigger>
                <SelectContent>
                  {statusChoice.choices.map((c) => (
                    <SelectItem key={c.id} value={c.id} disabled={c.disabled}>
                      <span className="flex items-center gap-2">
                        <span aria-hidden className={cn("size-2 rounded-full", statusStyle(c.id, statuses).dot)} />
                        {statusName(c.id, locale, statuses)}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {(statusChoice.locked || statusChoice.choices.some((c) => c.disabled)) && (
                <p className="text-[11px] text-muted-foreground">{t(statusChoice.locked ? "sd.status.lockedHint" : "sd.status.restrictedHint")}</p>
              )}
            </div>
            <BadgeEditor value={badges} onChange={setBadges} suggestions={badgeSuggestions(state.projects, badges, project?.id ?? "")} t={t} />
            <div className="space-y-1.5">
              <Label htmlFor={`${ids}-version`}>{t("sd.generalInfo.version")}</Label>
              <VersionField
                id={`${ids}-version`}
                value={version}
                onChange={setVersion}
                labels={{ major: t("sd.version.major"), minor: t("sd.version.minor"), patch: t("sd.version.patch") }}
              />
            </div>
          </>
        }
      />
    </DialogShell>
  );
}
