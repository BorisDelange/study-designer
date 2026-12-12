import { useState } from "react";
import { ArrowLeft, GripVertical, Lock, Plus } from "lucide-react";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import { CSS } from "@dnd-kit/utilities";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { SidebarMenuList, sidebarItemClass } from "@/components/layout/sidebar-parts";
import { cn } from "@/lib/utils";
import { localizedText, summaryNav, templateNav, type NavSection } from "@/lib/study-designer/protocol-template";
import { BUILTIN_SECTIONS } from "@/lib/study-designer/sections-config";
import { addGroup, addPage, LOCKED_PAGE, movePage, unusedBuiltinPages } from "@/lib/study-designer/template-edit";
import { LUCIDE_ICONS } from "../icons";
import { goToTemplate } from "./template-url";
import { pageProblems, useWorkspace } from "./workspace-context";

/**
 * An open template's sidebar: the one its protocols will have, edited in place in design mode
 * (docs/planning/protocol-templates-plan.md, *The template editor*). Back to the templates,
 * the Simple / Advanced switch when the template has it, its name, the Summary, then its groups
 * and pages. Designing, a page is dragged within its group, a group's label selects it, and
 * each group ends with *+ Page*; *+ Group* closes the list. *Backup & export* is locked.
 */
export default function TemplateSidebar() {
  const ws = useWorkspace();
  const { template, design, t, locale, lang } = ws;
  const [advanced, setAdvanced] = useState(true);
  const modes = template.options?.modes ?? false;
  const groups = templateNav(template, t, locale, !modes || advanced);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  const onDragEnd = (group: string) => (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const ids = groups.find((g) => g.id === group)?.sections.map((s) => s.id) ?? [];
    const from = ids.indexOf(String(e.active.id));
    const to = ids.indexOf(String(e.over.id));
    // Dropped below its place: before the page after the one it lands on.
    const before = from < to ? ids[to + 1] : ids[to];
    ws.change(movePage(template, String(e.active.id), group, before));
  };

  const summary = summaryNav(t);
  const SummaryIcon = LUCIDE_ICONS[summary.icon];

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col">
      <div className="mx-2 mb-1">
        <button
          type="button"
          onClick={() => goToTemplate(null)}
          className="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-xs text-sidebar-foreground/60 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
        >
          <ArrowLeft size={12} />
          {t("sd.ptpl.backToList")}
        </button>
      </div>
      {modes && (
        <div className="mt-1 flex justify-center px-2">
          <div className="inline-flex rounded-md bg-muted/60 p-0.5">
            {[false, true].map((a) => (
              <button
                key={String(a)}
                type="button"
                aria-pressed={advanced === a}
                onClick={() => setAdvanced(a)}
                className={cn("rounded px-3 py-1 text-xs font-medium transition-colors", advanced === a ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}
              >
                {t(a ? "sd.sidebar.advancedMode" : "sd.sidebar.simpleMode")}
              </button>
            ))}
          </div>
        </div>
      )}

      <nav aria-label={t("sd.ptpl.outline")} className="flex min-h-0 flex-1 flex-col overflow-y-auto p-2 scrollbar-none">
        <div title={localizedText(template.name, locale)} className="flex h-8 shrink-0 items-center px-2 text-sm font-semibold text-sidebar-foreground">
          <span className="truncate">{localizedText(template.name, locale)}</span>
        </div>
        <div className="mb-2">
          <SidebarMenuList>
            <li>
              <button type="button" aria-current={ws.pageId === "summary" ? "page" : undefined} onClick={() => ws.goToPage("summary")} className={sidebarItemClass(ws.pageId === "summary")}>
                {SummaryIcon && <SummaryIcon className={summary.hue.text} />}
                <span>{summary.label}</span>
              </button>
            </li>
          </SidebarMenuList>
        </div>

        {groups.map((group, gi) => {
          const selected = ws.selection?.kind === "group" && ws.selection.id === group.id;
          return (
            <div key={group.id} role="group" aria-label={group.label} className={cn(gi > 0 && "mt-2")}>
              <button
                type="button"
                disabled={!design}
                onClick={() => ws.select({ kind: "group", id: group.id })}
                aria-label={design ? t("sd.ptpl.selectGroup").replace("{name}", group.label || group.id) : undefined}
                className={cn(
                  "flex h-8 w-full shrink-0 items-center gap-2 rounded-md px-2 text-left text-xs font-medium text-sidebar-foreground/70 transition-colors",
                  design && "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                  selected && "bg-sidebar-accent text-sidebar-accent-foreground ring-1 ring-primary/40",
                )}
              >
                <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", group.hue.dot)} />
                <span className="truncate">{group.label || <em className="text-muted-foreground">{t("sd.ptpl.unnamed")}</em>}</span>
              </button>
              <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[restrictToVerticalAxis]} onDragEnd={onDragEnd(group.id)}>
                <SortableContext items={group.sections.map((s) => s.id)} strategy={verticalListSortingStrategy}>
                  <SidebarMenuList>
                    {group.sections.map((section) => (
                      <PageItem key={section.id} section={section} color={group.hue.text} />
                    ))}
                  </SidebarMenuList>
                </SortableContext>
              </DndContext>
              {design && <AddPageMenu group={group.id} />}
            </div>
          );
        })}
        {/* A group with no page is not in the nav: it is listed here, to select or fill. */}
        {design &&
          template.groups
            .filter((g) => !groups.some((x) => x.id === g.id))
            .map((g) => (
              <div key={g.id} className="mt-2">
                <button
                  type="button"
                  onClick={() => ws.select({ kind: "group", id: g.id })}
                  className={cn(
                    "flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-xs font-medium text-sidebar-foreground/50 hover:bg-sidebar-accent",
                    ws.selection?.kind === "group" && ws.selection.id === g.id && "bg-sidebar-accent ring-1 ring-primary/40",
                  )}
                >
                  <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-muted-foreground/40" />
                  <span className="truncate">{localizedText(g.label, locale) || g.id}</span>
                  <span className="ml-auto text-[10px]">{t("sd.ptpl.emptyGroup")}</span>
                </button>
                <AddPageMenu group={g.id} />
              </div>
            ))}
        {design && (
          <button
            type="button"
            onClick={() => {
              const { template: next, id } = addGroup(template, { [lang]: t("sd.ptpl.newGroup") }, "slate");
              ws.change(next);
              ws.select({ kind: "group", id });
            }}
            className="mt-3 flex h-8 w-full items-center gap-2 rounded-md border border-dashed border-sidebar-border px-2 text-xs text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-sidebar-foreground"
          >
            <Plus size={12} />
            {t("sd.ptpl.addGroup")}
          </button>
        )}
      </nav>
    </div>
  );
}

function PageItem({ section, color }: { section: NavSection; color: string }) {
  const ws = useWorkspace();
  const locked = section.id === LOCKED_PAGE;
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: section.id, disabled: !ws.design || locked });
  const Icon = LUCIDE_ICONS[section.icon];
  const active = ws.pageId === section.id;
  const flagged = ws.design && pageProblems(ws.problems, section.id).length > 0;
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={cn("group/page relative", isDragging && "z-10 opacity-80")}>
      <button
        type="button"
        aria-current={active ? "page" : undefined}
        onClick={() => {
          ws.goToPage(section.id);
          if (ws.design) ws.select({ kind: "page", id: section.id });
        }}
        className={cn(sidebarItemClass(active), ws.design && !locked && "pr-7")}
      >
        {Icon && <Icon className={color} />}
        <span className="truncate">{section.label}</span>
        {flagged && <span aria-hidden title={ws.t("sd.ptpl.pageHasProblems")} className="ml-auto size-1.5 shrink-0 rounded-full bg-amber-500" />}
        {ws.design && locked && <Lock aria-label={ws.t("sd.ptpl.locked")} size={12} className="ml-auto shrink-0 text-muted-foreground" />}
      </button>
      {ws.design && !locked && (
        <span
          {...attributes}
          {...listeners}
          aria-label={ws.t("sd.ptpl.dragPage").replace("{name}", section.label)}
          className="absolute top-1/2 right-1 flex size-5 -translate-y-1/2 cursor-grab items-center justify-center rounded text-muted-foreground opacity-0 group-hover/page:opacity-100 focus-visible:opacity-100"
        >
          <GripVertical size={12} />
        </span>
      )}
    </li>
  );
}


/** *+ Page* under a group: a page of the template's own, or a built-in page it does not have yet. */
function AddPageMenu({ group }: { group: string }) {
  const ws = useWorkspace();
  const unused = unusedBuiltinPages(ws.template);
  const add = (page: Parameters<typeof addPage>[2]) => {
    const { template: next, id } = addPage(ws.template, group, page);
    ws.change(next);
    ws.goToPage(id);
    ws.select({ kind: "page", id });
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className="mt-0.5 flex h-7 w-full items-center gap-2 rounded-md px-2 text-xs text-sidebar-foreground/50 hover:bg-sidebar-accent hover:text-sidebar-foreground">
          <Plus size={12} />
          {ws.t("sd.ptpl.addPage")}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-80 min-w-56 overflow-y-auto">
        <DropdownMenuItem onClick={() => add({ kind: "fields", label: { [ws.lang]: ws.t("sd.ptpl.newPage") } })}>
          <Plus size={14} />
          {ws.t("sd.ptpl.newFieldsPage")}
        </DropdownMenuItem>
        {unused.length > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-xs text-muted-foreground">{ws.t("sd.ptpl.builtinPages")}</DropdownMenuLabel>
            {unused.map((id) => {
              const Icon = LUCIDE_ICONS[BUILTIN_SECTIONS[id].icon];
              return (
                <DropdownMenuItem key={id} onClick={() => add({ kind: "builtin", id })}>
                  {Icon && <Icon size={14} />}
                  {ws.t(BUILTIN_SECTIONS[id].labelKey)}
                </DropdownMenuItem>
              );
            })}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
