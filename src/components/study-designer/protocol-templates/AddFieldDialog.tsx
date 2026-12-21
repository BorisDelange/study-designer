import { useEffect, useId, useState } from "react";
import { AlignLeft, Calendar, CalendarRange, CircleDot, Hash, Link2, List, ListChecks, Paperclip, Table, ToggleLeft, Type, Users, type LucideIcon } from "lucide-react";
import { DialogShell } from "@/components/ui/dialog-shell";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { localizedText } from "@/lib/study-designer/protocol-template";
import { blockSpec } from "@/lib/study-designer/template-builtins";
import { addAppItem, addField, newField, unusedAppItems, updateField } from "@/lib/study-designer/template-edit";
import { FIELD_TYPES, itemKey, type FieldType, type FieldValue, type TemplateField } from "@/lib/study-designer/template-fields";
import { TemplateFieldInput } from "../fields/TemplateFieldInput";
import { FIELD_GRID, fieldSpan } from "../fields/field-width";
import { LUCIDE_ICONS } from "../icons";
import { FieldForm } from "./FieldForm";
import { suggestTag } from "@/lib/study-designer/export-tags";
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
 * *Add a field*: every kind of field in a list at the left, one line each (the types, then the
 * app's fields tied to the protocol's data and its blocks the template does not hold yet); at the
 * right, the settings of the one picked, set before it is added, and below them, past a rule, its
 * preview, as the protocol will show it at its width (it can be tried: nothing is kept). Added at
 * the end of the page's list.
 */
export default function AddFieldDialog({ open, onOpenChange, tabId }: { open: boolean; onOpenChange: (open: boolean) => void; tabId: string | null }) {
  const ws = useWorkspace();
  const { t, locale, lang } = ws;
  const [choice, setChoice] = useState<Choice>({ kind: "type", type: "text" });
  const [draft, setDraft] = useState<TemplateField | null>(null);
  const [value, setValue] = useState<FieldValue | undefined>(undefined);
  const listId = useId();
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
    // A field of its own gets a tag from its label, unless one was chosen: it is in the exports at once.
    if (choice.kind === "type" && !changes.tag) changes.tag = suggestTag(added.template, localizedText(draft.label, locale), added.id);
    ws.change(updateField(added.template, added.id, changes));
    ws.select({ kind: "field", id: added.id });
    onOpenChange(false);
  }

  // One line each: its icon and name; what it is for, on hover.
  const option = (c: Choice, icon: LucideIcon | undefined, label: string, description?: string) => {
    const Icon = icon;
    const selected = choiceKey(c) === choiceKey(choice);
    const button = (
      <button
        key={choiceKey(c)}
        type="button"
        aria-pressed={selected}
        onClick={() => pick(c)}
        className={cn("flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-[13px] transition-colors", selected ? "bg-accent font-medium text-accent-foreground" : "text-foreground/90 hover:bg-accent/50")}
      >
        {Icon && <Icon size={14} className="shrink-0 text-muted-foreground" />}
        <span className="truncate">{label}</span>
      </button>
    );
    if (!description) return button;
    return (
      <Tooltip key={choiceKey(c)}>
        <TooltipTrigger asChild>{button}</TooltipTrigger>
        <TooltipContent side="right" className="max-w-64 text-pretty">
          {description}
        </TooltipContent>
      </Tooltip>
    );
  };
  // A list of kinds under its heading.
  const kinds = (id: string, title: string, children: React.ReactNode) => (
    <div role="group" aria-labelledby={id} className="space-y-0.5">
      <h3 id={id} className="px-2.5 pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
        {title}
      </h3>
      {children}
    </div>
  );

  const description = choice.kind === "type" ? t(`sd.ptpl.fieldTypeDesc.${choice.type}`) : choice.item.block ? t(`sd.block.${choice.item.block}.desc`) : t("sd.ptpl.tiedFieldShort");
  const tied = app.filter((f) => f.target);
  const blocks = app.filter((f) => f.block);

  return (
    <DialogShell open={open} onOpenChange={onOpenChange} kind="workbench" className="sm:max-w-6xl" title={t("sd.ptpl.addFieldTitle")} confirmLabel={t("sd.ptpl.add")} confirmDisabled={!draft} onConfirm={add}>
      <div className="flex h-full min-h-0 gap-4">
        <div role="group" aria-label={t("sd.ptpl.fieldKinds")} className="w-52 shrink-0 space-y-3 overflow-y-auto border-r border-border pr-3">
          {kinds(`${listId}-types`, t("sd.ptpl.fieldTypes"), FIELD_TYPES.map((type) => option({ kind: "type", type }, TYPE_ICONS[type], t(`sd.ptpl.fieldType.${type}`), t(`sd.ptpl.fieldTypeDesc.${type}`))))}
          {tied.length > 0 && kinds(`${listId}-tied`, t("sd.ptpl.appFields"), tied.map((item) => option({ kind: "app", item }, Link2, localizedText(item.label, locale))))}
          {blocks.length > 0 && kinds(`${listId}-blocks`, t("sd.ptpl.appBlocks"), blocks.map((item) => option({ kind: "app", item }, LUCIDE_ICONS[blockSpec(item.block!).icon], t(`sd.block.${item.block}`))))}
        </div>

        {/* Padded so that a focused or selected control's ring is not cut by the scrolling edge. */}
        <div className="flex min-w-0 flex-1 flex-col gap-5 overflow-y-auto px-2 pb-2">
          <section aria-label={t("sd.ptpl.settings")} className="space-y-3">
            <div className="flex items-baseline gap-2">
              <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{t("sd.ptpl.settings")}</p>
              <p className="truncate text-xs text-muted-foreground">{description}</p>
            </div>
            {draft &&
              (draft.block ? (
                <p className="text-sm text-muted-foreground">{t("sd.ptpl.blockNoSettings")}</p>
              ) : (
                <FieldForm wide field={draft} set={(changes) => setDraft((d) => (d ? ({ ...d, ...changes } as TemplateField) : d))} />
              ))}
          </section>

          <hr className="border-border" />

          <section aria-label={t("sd.ptpl.previewTitle")} className="space-y-3">
            <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{t("sd.ptpl.previewTitle")}</p>
            {draft && (
              <div className={FIELD_GRID}>
                <div className={fieldSpan(draft)} data-testid="field-preview">
                  {draft.block ? <BlockPreview field={draft} /> : <TemplateFieldInput field={{ ...draft, id: "preview" }} raw={value} onChange={setValue} readOnly={false} t={t} locale={locale} />}
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </DialogShell>
  );
}
