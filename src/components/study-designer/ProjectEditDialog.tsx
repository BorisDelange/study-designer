import { useEffect, useId, useState } from "react";
import { useStudyDesigner } from "./context/StudyDesignerContext";
import { DialogShell } from "@/components/ui/dialog-shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { ProtocolBadge, StudyProtocol } from "@/lib/study-designer/types";
import { badgeSuggestions } from "@/lib/study-designer/badges";
import { BadgeEditor } from "./ui/ProtocolBadges";
import { isAcronymTaken } from "@/lib/study-designer/project-names";
import { createDefaultProtocol } from "@/lib/study-designer/defaults";
import { stampAuthored } from "@/lib/user-profile";
import { useProtocolTemplates } from "@/hooks/use-protocol-templates";
import { DEFAULT_TEMPLATE_ID, localizedText } from "@/lib/study-designer/protocol-template";
import { currentVersion, ownTemplates } from "@/lib/study-designer/protocol-template-library";

/**
 * Edit what a protocol is called and what it is about: the acronym (its short name,
 * on cards and in the header chip), the full title, a short description and its badges. The same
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
  const ids = useId();

  // Load the current values each time the dialog opens, so a cancelled edit leaves nothing behind.
  useEffect(() => {
    if (!open) return;
    setAcronym(project?.generalInfo?.acronym ?? "");
    setTitle(project?.generalInfo?.title ?? "");
    setDescription(project?.generalInfo?.description ?? "");
    setBadges(project?.badges ?? []);
    setTemplateId(DEFAULT_TEMPLATE_ID);
  }, [open, project]);

  const creating = project === null;
  const taken = isAcronymTaken(state.projects, project?.id ?? "", acronym);
  const unchanged =
    !creating &&
    acronym === (project.generalInfo?.acronym ?? "") &&
    title === (project.generalInfo?.title ?? "") &&
    description === (project.generalInfo?.description ?? "") &&
    JSON.stringify(badges) === JSON.stringify(project.badges ?? []);

  function create() {
    const created = { ...createDefaultProtocol(), ...stampAuthored() };
    created.generalInfo = { ...created.generalInfo, acronym: acronym.trim(), title: title.trim(), description: description.trim() };
    if (badges.length) created.badges = badges;
    // The template's current version, copied: a later change to the template never moves it.
    const entry = templates.find((e) => e.template.id === templateId);
    if (entry) created.template = structuredClone(currentVersion(entry));
    dispatch({ type: "CREATE_PROJECT", project: created });
    onOpenChange(false);
  }

  function save() {
    if (!project) return create();
    dispatch({
      type: "UPDATE_SECTION",
      projectId: project.id,
      section: "generalInfo",
      data: { ...project.generalInfo, acronym: acronym.trim(), title: title.trim(), description: description.trim() },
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
      className="sm:max-w-2xl"
      title={t(creating ? "sd.dashboard.newProject" : "sd.project.editTitle")}
      description={t("sd.project.editDesc")}
      onConfirm={save}
      confirmLabel={creating ? t("sd.project.create") : undefined}
      confirmDisabled={taken || unchanged || (creating && !acronym.trim())}
      dirtyTracked={!creating}
    >
      <div className="space-y-1.5">
        <Label htmlFor={`${ids}-acronym`}>{t("sd.generalInfo.acronym")}</Label>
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
        <Textarea
          id={`${ids}-description`}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={t("sd.generalInfo.descriptionPlaceholder")}
          rows={4}
        />
      </div>
      {creating && templates.length > 0 && (
        <div className="space-y-1.5">
          <Label htmlFor={`${ids}-template`}>{t("sd.project.template")}</Label>
          <select id={`${ids}-template`} value={templateId} onChange={(e) => setTemplateId(e.target.value)} className="h-8 w-full rounded-md border border-input bg-transparent px-3 text-[13px]">
            <option value={DEFAULT_TEMPLATE_ID}>{t("sd.templates.defaultName")}</option>
            {ownTemplates(templates).map((e) => (
              <option key={e.template.id} value={e.template.id}>
                {localizedText(e.template.name, locale)} · v{currentVersion(e).version}
              </option>
            ))}
          </select>
          <p className="text-xs text-muted-foreground">{t("sd.project.templateHint")}</p>
        </div>
      )}
      <BadgeEditor value={badges} onChange={setBadges} suggestions={badgeSuggestions(state.projects, badges, project?.id ?? "")} t={t} />
    </DialogShell>
  );
}
