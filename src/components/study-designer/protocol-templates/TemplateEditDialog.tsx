import { useEffect, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogShell } from "@/components/ui/dialog-shell";
import { EntityDialogTabs } from "@/components/ui/entity-dialog-tabs";
import { Label } from "@/components/ui/label";
import { VersionField } from "@/components/ui/version-field";
import { useProtocolTemplates } from "@/hooks/use-protocol-templates";
import { badgeSuggestions } from "@/lib/study-designer/badges";
import { localizedText, type ProtocolTemplate } from "@/lib/study-designer/protocol-template";
import type { LabelLanguage } from "@/lib/study-designer/localized-labels";
import type { ProtocolBadge } from "@/lib/study-designer/types";
import { BadgeEditor } from "../ui/ProtocolBadges";
import { FieldLabel, FormField } from "../ui/FormField";
import { useWorkspace } from "./workspace-context";

/**
 * A template's name, description and version, edited as Linkr edits an entity: from the
 * header's chip or a card's menu on the Templates page, *Edit*, in a dialog with General (name and description, in the page's
 * language, and whether protocols offer simple and advanced modes) and Metadata (the version,
 * set by hand, and the badges its card shows). Saved on *Save*; a cancelled edit leaves nothing behind.
 */
export default function TemplateEditDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const ws = useWorkspace();
  const { templates } = useProtocolTemplates();
  return (
    <TemplateMetaDialog
      open={open}
      onOpenChange={onOpenChange}
      template={ws.template}
      others={templates.map((e) => e.template)}
      onChange={ws.change}
      t={ws.t}
      locale={ws.locale}
      lang={ws.lang}
    />
  );
}

/** The same dialog on any template (a card's on the Templates page), `onChange` keeping it. */
export function TemplateMetaDialog({
  open,
  onOpenChange,
  template,
  others = [],
  onChange,
  t,
  locale,
  lang,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  template: ProtocolTemplate;
  /** The library's templates, whose badges are offered as suggestions. */
  others?: readonly ProtocolTemplate[];
  onChange: (next: ProtocolTemplate) => void;
  t: (key: string) => string;
  locale: string;
  lang: LabelLanguage;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [modes, setModes] = useState(false);
  const [version, setVersion] = useState("");
  const [badges, setBadges] = useState<ProtocolBadge[]>([]);

  useEffect(() => {
    if (!open) return;
    setName(template.name[lang] ?? "");
    setDescription(template.description[lang] ?? "");
    setModes(template.options?.modes ?? false);
    setVersion(template.version);
    setBadges(template.badges ?? []);
    // Only when it opens: the template changing under an open dialog must not reset what is typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const unchanged =
    name === (template.name[lang] ?? "") &&
    description === (template.description[lang] ?? "") &&
    modes === (template.options?.modes ?? false) &&
    version === template.version &&
    JSON.stringify(badges) === JSON.stringify(template.badges ?? []);
  // A name left empty in this language falls back to another one: only an empty name everywhere is refused.
  const named = !!name.trim() || Object.entries(template.name).some(([l, v]) => l !== lang && v?.trim());

  function save() {
    const { badges: _, ...rest } = template;
    onChange({
      ...rest,
      ...(badges.length ? { badges } : {}),
      name: { ...template.name, [lang]: name.trim() },
      description: { ...template.description, [lang]: description.trim() },
      options: { ...template.options, modes },
      version: version.trim() || template.version,
    });
    onOpenChange(false);
  }

  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      kind="form"
      title={t("sd.ptpl.editTitle")}
      onConfirm={save}
      confirmDisabled={unchanged || !named}
      dirtyTracked
    >
      <EntityDialogTabs
        generalIncomplete={!named}
        general={
          <>
            <FormField label={t("sd.ptpl.name")} value={name} onChange={setName} placeholder={localizedText(template.name, locale)} required info={t("sd.labels.inPageLanguage")} />
            <FormField label={t("sd.ptpl.descriptionLabel")} value={description} onChange={setDescription} placeholder={localizedText(template.description, locale)} />
            <div className="flex items-start gap-2">
              <Checkbox id="sd-template-modes" className="mt-0.5" checked={modes} onCheckedChange={(v) => setModes(v === true)} aria-describedby="sd-template-modes-desc" />
              <div className="space-y-1">
                <Label htmlFor="sd-template-modes" className="text-foreground">
                  {t("sd.ptpl.modes")}
                </Label>
                <p id="sd-template-modes-desc" className="text-xs text-muted-foreground">
                  {t("sd.ptpl.modesDesc")}
                </p>
              </div>
            </div>
          </>
        }
        metadata={
          <div className="space-y-4">
            <div className="space-y-1.5">
              <FieldLabel label={t("sd.ptpl.version")} htmlFor="sd-template-version" info={t("sd.ptpl.versionInfo")} />
              <VersionField id="sd-template-version" value={version} onChange={setVersion} labels={{ major: t("sd.version.major"), minor: t("sd.version.minor"), patch: t("sd.version.patch") }} />
            </div>
            <BadgeEditor value={badges} onChange={setBadges} suggestions={badgeSuggestions(others, badges, template.id)} t={t} locale={locale} />
          </div>
        }
      />
    </DialogShell>
  );
}
