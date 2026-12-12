import { useEffect, useState } from "react";
import { AlignLeft, Calendar, CalendarRange, CircleDot, Hash, Link2, List, ListChecks, Paperclip, Table, ToggleLeft, Type, Users, type LucideIcon } from "lucide-react";
import { DialogShell } from "@/components/ui/dialog-shell";
import { cn } from "@/lib/utils";
import { localizedText } from "@/lib/study-designer/protocol-template";
import { blockSpec } from "@/lib/study-designer/template-builtins";
import { addAppItem, addField, newField, unusedAppItems, updateField } from "@/lib/study-designer/template-edit";
import { FIELD_TYPES, itemKey, type FieldType, type FieldValue, type TemplateField } from "@/lib/study-designer/template-fields";
import { TemplateFieldInput } from "../fields/TemplateFieldInput";
import { LUCIDE_ICONS } from "../icons";
import { FieldForm } from "./TemplateSettingsPanel";
import { BlockPreview } from "./TemplatePageView";
import { useWorkspace } from "./workspace-context";

const TYPE_ICONS: Record<FieldType, LucideIcon> = {
  text: Type,
  markdown: AlignLeft,
  number: Hash,
  date: Calendar,
  "date-range": CalendarRange,
  choice: CircleDot,
  "multi-choice": ListChecks,
  "yes-no": ToggleLeft,
  list: List,
  table: Table,
  file: Paperclip,
  people: Users,
};

/** What the dialog offers: a field of a type, or one of the app's tied fields or blocks not held yet. */
type Choice = { kind: "type"; type: FieldType } | { kind: "app"; item: TemplateField };

const choiceKey = (c: Choice) => (c.kind === "type" ? `type:${c.type}` : (itemKey(c.item) ?? c.item.id));

/**
 * *Add a field*: every kind of field on the left (the types, then the app's fields tied to the
 * protocol's data and its blocks the template does not hold yet), the one picked drawn as the
 * protocol will show it in the middle (try it: nothing is kept), and its settings at the right,
 * set before it is added. Added at the end of the page's list (its tab's).
 */
export default function AddFieldDialog({ open, onOpenChange, tabId }: { open: boolean; onOpenChange: (open: boolean) => void; tabId: string | null }) {
  const ws = useWorkspace();
  const { t, locale, lang } = ws;
  const [choice, setChoice] = useState<Choice>({ kind: "type", type: "text" });
  const [draft, setDraft] = useState<TemplateField | null>(null);
  const [value, setValue] = useState<FieldValue | undefined>(undefined);
  const app = open ? unusedAppItems(ws.template) : [];
  const defaults = { option: { [lang]: t("sd.ptpl.option") }, column: { [lang]: t("sd.ptpl.column") } };

  const pick = (c: Choice) => {
    setChoice(c);
    setValue(undefined);
    setDraft(c.kind === "type" ? newField(c.type, "draft", { [lang]: t(`sd.ptpl.fieldType.${c.type}`) }, defaults) : structuredClone(c.item));
  };

  // Opened on a short text, fresh each time.
  useEffect(() => {
    if (open) pick({ kind: "type", type: "text" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function add() {
    if (!draft) return;
    const { id: _draftId, ...changes } = draft;
    const added =
      choice.kind === "type"
        ? addField(ws.template, ws.pageId, tabId, choice.type, draft.label, defaults)
        : addAppItem(ws.template, ws.pageId, tabId, choice.item.block ? { block: choice.item.block } : { target: choice.item.target! });
    if (!added) return;
    ws.change(updateField(added.template, added.id, changes));
    ws.select({ kind: "field", id: added.id });
    onOpenChange(false);
  }

  const option = (c: Choice, icon: LucideIcon | undefined, label: string, description?: string) => {
    const Icon = icon;
    const selected = choiceKey(c) === choiceKey(choice);
    return (
      <button
        key={choiceKey(c)}
        type="button"
        role="option"
        aria-selected={selected}
        onClick={() => pick(c)}
        className={cn("flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors", selected ? "bg-accent text-accent-foreground" : "hover:bg-accent/50")}
      >
        {Icon && <Icon size={15} className="mt-0.5 shrink-0 text-muted-foreground" />}
        <span className="min-w-0">
          <span className="block text-[13px] font-medium text-foreground">{label}</span>
          {description && <span className="block text-[11px] leading-4 text-muted-foreground">{description}</span>}
        </span>
      </button>
    );
  };

  const tied = app.filter((f) => f.target);
  const blocks = app.filter((f) => f.block);

  return (
    <DialogShell open={open} onOpenChange={onOpenChange} kind="workbench" title={t("sd.ptpl.addFieldTitle")} confirmLabel={t("sd.ptpl.add")} confirmDisabled={!draft} onConfirm={add}>
      <div className="flex h-full min-h-0 gap-4">
        <div role="listbox" aria-label={t("sd.ptpl.fieldKinds")} className="w-64 shrink-0 space-y-3 overflow-y-auto pr-1">
          <div className="space-y-0.5">
            <p className="px-2.5 pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{t("sd.ptpl.fieldTypes")}</p>
            {FIELD_TYPES.map((type) => option({ kind: "type", type }, TYPE_ICONS[type], t(`sd.ptpl.fieldType.${type}`), t(`sd.ptpl.fieldTypeDesc.${type}`)))}
          </div>
          {tied.length > 0 && (
            <div className="space-y-0.5">
              <p className="px-2.5 pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{t("sd.ptpl.appFields")}</p>
              {tied.map((item) => option({ kind: "app", item }, Link2, localizedText(item.label, locale)))}
            </div>
          )}
          {blocks.length > 0 && (
            <div className="space-y-0.5">
              <p className="px-2.5 pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{t("sd.ptpl.appBlocks")}</p>
              {blocks.map((item) => option({ kind: "app", item }, LUCIDE_ICONS[blockSpec(item.block!).icon], t(`sd.block.${item.block}`)))}
            </div>
          )}
        </div>

        <section aria-label={t("sd.ptpl.previewTitle")} className="flex min-w-0 flex-1 flex-col overflow-y-auto rounded-lg border border-border bg-muted/20 p-5">
          <p className="mb-3 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{t("sd.ptpl.previewTitle")}</p>
          {draft && (
            <div className="rounded-lg border border-border bg-card p-5">
              {draft.block ? <BlockPreview field={draft} /> : <TemplateFieldInput field={{ ...draft, id: "preview" }} raw={value} onChange={setValue} readOnly={false} t={t} locale={locale} />}
            </div>
          )}
          <p className="mt-3 text-[11px] text-muted-foreground">{t("sd.ptpl.previewNote")}</p>
        </section>

        <section aria-label={t("sd.ptpl.settings")} className="w-80 shrink-0 space-y-4 overflow-y-auto pr-1">
          <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{t("sd.ptpl.settings")}</p>
          {draft &&
            (draft.block ? (
              <div className="space-y-1 rounded-md bg-muted/50 p-3">
                <p className="text-sm font-medium text-foreground">{t(`sd.block.${draft.block}`)}</p>
                <p className="text-xs text-muted-foreground">{t(`sd.block.${draft.block}.desc`)}</p>
              </div>
            ) : (
              <FieldForm field={draft} set={(changes) => setDraft((d) => (d ? ({ ...d, ...changes } as TemplateField) : d))} />
            ))}
        </section>
      </div>
    </DialogShell>
  );
}
