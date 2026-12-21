import { useEffect, useState } from "react";
import { DialogShell } from "@/components/ui/dialog-shell";
import { Checkbox } from "@/components/ui/checkbox";
import { ColorButton } from "@/components/ui/color-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TEXTAREA_CLASS } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { DEFAULT_TEMPLATE, fieldsPage, localizedText, type LocalizedText } from "@/lib/study-designer/protocol-template";
import { GROUP_HUES, type GroupHue } from "@/lib/study-designer/sections-config";
import { addGroup, addPage, LOCKED_PAGE, updateGroup, updatePage, withText } from "@/lib/study-designer/template-edit";
import { FieldLabel, FormSelect } from "../ui/FormField";
import { InfoTip } from "../ui/InfoTip";
import { IconPicker } from "./TemplateSettingsPanel";
import { useWorkspace, type StructureDialog } from "./workspace-context";

const HUE_BY_HEX = Object.fromEntries(Object.entries(GROUP_HUES).map(([k, v]) => [v.hex, k])) as Record<string, GroupHue>;

/** The dialog the sidebar opens: a page or a group, new or edited. */
export default function StructureDialogs({ dialog, onClose }: { dialog: StructureDialog | null; onClose: () => void }) {
  const page = dialog?.kind === "new-page" || dialog?.kind === "edit-page" ? dialog : null;
  const group = dialog?.kind === "new-group" || dialog?.kind === "edit-group" ? dialog : null;
  return (
    <>
      <PageDialog dialog={page} onClose={onClose} />
      <GroupDialog dialog={group} onClose={onClose} />
    </>
  );
}

/** A text of the template in the page's language, the other language's as its placeholder. */
function TextInput({ id, label, text, onChange, info, multiline, required }: { id: string; label: string; text: LocalizedText; onChange: (v: LocalizedText) => void; info: string; multiline?: boolean; required?: boolean }) {
  const ws = useWorkspace();
  const value = text[ws.lang] ?? "";
  const placeholder = localizedText(text, ws.lang === "fr" ? "en" : "fr");
  return (
    <div className="space-y-1.5">
      <FieldLabel label={label} htmlFor={id} info={info} required={required} />
      {multiline ? (
        <textarea id={id} value={value} placeholder={placeholder} rows={3} onChange={(e) => onChange(withText(text, ws.lang, e.target.value))} className={cn(TEXTAREA_CLASS, "resize-y")} />
      ) : (
        <Input id={id} value={value} placeholder={placeholder} onChange={(e) => onChange(withText(text, ws.lang, e.target.value))} />
      )}
    </div>
  );
}

/**
 * A page's name, help, icon, group and mode. New, it is an empty page, or one of the app's
 * not yet in the template (as the default template has it); its colour is its group's.
 */
function PageDialog({ dialog, onClose }: { dialog: Extract<StructureDialog, { kind: "new-page" | "edit-page" }> | null; onClose: () => void }) {
  const ws = useWorkspace();
  const { template, t, locale } = ws;
  const editing = dialog?.kind === "edit-page" ? template.sections.find((s) => s.id === dialog.id) : undefined;
  const builtinId = dialog?.kind === "new-page" ? dialog.builtin : undefined;
  const builtin = builtinId ? fieldsPage(DEFAULT_TEMPLATE, builtinId) : undefined;
  const [label, setLabel] = useState<LocalizedText>({});
  const [help, setHelp] = useState<LocalizedText>({});
  const [icon, setIcon] = useState<string | undefined>("FileText");
  const [group, setGroup] = useState("");
  const [advanced, setAdvanced] = useState(false);

  useEffect(() => {
    if (!dialog) return;
    const source = editing ?? builtin;
    setLabel(source?.label ?? {});
    setHelp(source?.help ?? {});
    setIcon(source?.icon ?? "FileText");
    const asked = dialog?.kind === "new-page" && dialog.group && template.groups.some((g) => g.id === dialog.group) ? dialog.group : undefined;
    setGroup(editing?.group ?? asked ?? (builtin && template.groups.some((g) => g.id === builtin.group) ? builtin.group : undefined) ?? template.sections.find((s) => s.id === ws.pageId)?.group ?? template.groups[0]?.id ?? "");
    setAdvanced(source?.advanced ?? false);
    // Opened once per dialog: the draft is not reset while it is typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dialog]);

  if (!dialog) return null;
  const locked = editing?.id === LOCKED_PAGE;
  const builtinName = builtin ? localizedText(builtin.label, locale) : undefined;
  const named = Boolean(label.fr?.trim() || label.en?.trim());
  const cleanText = (v: LocalizedText): LocalizedText => Object.fromEntries(Object.entries(v).filter(([, x]) => x?.trim())) as LocalizedText;

  function save() {
    const changes = { label: cleanText(label), help: cleanText(help), advanced: template.options?.modes ? advanced : undefined };
    if (dialog!.kind === "edit-page" && editing) {
      ws.change(updatePage(template, editing.id, { ...changes, icon, ...(locked ? {} : { group }) }));
    } else {
      const created = builtinId ? addPage(template, group, { kind: "builtin", id: builtinId }) : addPage(template, group, { kind: "fields", label: cleanText(label) });
      ws.change(updatePage(created.template, created.id, { ...changes, icon }));
      ws.goToPage(created.id);
    }
    onClose();
  }

  const title = dialog.kind === "edit-page" ? t("sd.ptpl.editPageTitle") : builtinName ? t("sd.ptpl.addBuiltinTitle").replace("{name}", builtinName) : t("sd.ptpl.newPageTitle");
  return (
    <DialogShell
      open
      onOpenChange={(open) => !open && onClose()}
      kind="form"
      title={title}
      confirmLabel={dialog.kind === "edit-page" ? t("sd.dialog.save") : t("sd.ptpl.create")}
      confirmDisabled={!named || (!locked && !group)}
      onConfirm={save}
    >
      <TextInput id="page-dialog-name" label={t("sd.ptpl.pageName")} text={label} onChange={setLabel} info={t("sd.labels.inPageLanguage")} required />
      <TextInput id="page-dialog-help" label={t("sd.ptpl.pageHelp")} text={help} onChange={setHelp} info={`${t("sd.ptpl.pageHelpInfo")} ${t("sd.labels.inPageLanguage")}`} multiline />
      <IconPicker value={icon} onChange={setIcon} />
      {!locked && (
        <FormSelect
          label={t("sd.ptpl.pageGroup")}
          value={group}
          onChange={setGroup}
          options={template.groups.map((g) => ({ value: g.id, label: localizedText(g.label, locale) || g.id }))}
          info={t("sd.ptpl.pageColourInfo")}
        />
      )}
      {(template.options?.modes ?? false) && (
        <div className="flex items-center gap-2">
          <Checkbox id="page-dialog-advanced" checked={advanced} onCheckedChange={(v) => setAdvanced(v === true)} />
          <Label htmlFor="page-dialog-advanced" className="font-normal text-foreground">
            {t("sd.ptpl.pageAdvanced")}
          </Label>
          <InfoTip label={t("sd.ptpl.optionInfo")}>{t("sd.ptpl.pageAdvancedHint")}</InfoTip>
        </div>
      )}
      {locked && <p className="text-xs text-muted-foreground">{t("sd.ptpl.lockedHint")}</p>}
      {editing && <p className="text-xs text-muted-foreground">{t("sd.ptpl.pageId").replace("{id}", editing.id)}</p>}
    </DialogShell>
  );
}

/** A group's name and colour, the colour of its pages' icons. */
function GroupDialog({ dialog, onClose }: { dialog: Extract<StructureDialog, { kind: "new-group" | "edit-group" }> | null; onClose: () => void }) {
  const ws = useWorkspace();
  const { template, t } = ws;
  const editing = dialog?.kind === "edit-group" ? template.groups.find((g) => g.id === dialog.id) : undefined;
  const [label, setLabel] = useState<LocalizedText>({});
  const [hue, setHue] = useState<GroupHue>("slate");

  useEffect(() => {
    if (!dialog) return;
    setLabel(editing?.label ?? {});
    setHue(editing?.hue ?? "slate");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dialog]);

  if (!dialog) return null;
  const named = Boolean(label.fr?.trim() || label.en?.trim());

  function save() {
    const clean = Object.fromEntries(Object.entries(label).filter(([, x]) => x?.trim())) as LocalizedText;
    if (editing) ws.change(updateGroup(template, editing.id, { label: clean, hue }));
    else ws.change(addGroup(template, clean, hue).template);
    onClose();
  }

  return (
    <DialogShell
      open
      onOpenChange={(open) => !open && onClose()}
      kind="form"
      title={editing ? t("sd.ptpl.editGroupTitle") : t("sd.ptpl.newGroupTitle")}
      confirmLabel={editing ? t("sd.dialog.save") : t("sd.ptpl.create")}
      confirmDisabled={!named}
      onConfirm={save}
    >
      <TextInput id="group-dialog-name" label={t("sd.ptpl.groupName")} text={label} onChange={setLabel} info={t("sd.labels.inPageLanguage")} required />
      <div className="flex items-center gap-2">
        <ColorButton
          value={GROUP_HUES[hue].hex}
          palette={Object.values(GROUP_HUES).map((h) => h.hex)}
          onChange={(hex) => HUE_BY_HEX[hex] && setHue(HUE_BY_HEX[hex])}
          label={t("sd.ptpl.groupColour")}
          customLabel={t("sd.ptpl.groupColour")}
        />
        <span className="text-sm text-foreground/80">{t("sd.ptpl.groupColour")}</span>
        <InfoTip label={t("sd.ptpl.optionInfo")}>{t("sd.ptpl.groupColourInfo")}</InfoTip>
      </div>
    </DialogShell>
  );
}
