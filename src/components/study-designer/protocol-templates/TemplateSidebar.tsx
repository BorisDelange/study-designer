import { useState } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, FilePlus, FolderPlus, GripVertical, Lock, Pencil, Plus, Trash2 } from "lucide-react";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import { CSS } from "@dnd-kit/utilities";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { SidebarMenuList, sidebarItemClass } from "@/components/layout/sidebar-parts";
import { cn } from "@/lib/utils";
import { DEFAULT_TEMPLATE, localizedText, summaryNav, templateNav, templateSection, type NavSection } from "@/lib/study-designer/protocol-template";
import { LOCKED_PAGE, moveGroup, movePage, removeGroup, removePage, unusedBuiltinPages, type TemplateProblem } from "@/lib/study-designer/template-edit";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { problemText } from "./problem-text";
import { LUCIDE_ICONS } from "../icons";
import { goToTemplate } from "./template-url";
import { pageProblems, useWorkspace } from "./workspace-context";
import { useContextMenuAt } from "../ui/use-context-menu-at";

/**
 * An open template's sidebar: the one its protocols will have, edited in place in design mode
 * (docs/planning/protocol-templates-plan.md, *The template editor*). Back to the templates,
 * the Simple / Advanced switch when the template has it, its name, the Summary, then its groups
 * and pages. Designing, *+* beside the name adds a page or a group (in a dialog), a page is
 * dragged within its group, and a page's or a group's menu (its button, or a right click)
 * edits, moves or deletes it. *Backup & export* is locked. `collapsed`: the icon-only rail the
 * site's sidebar becomes when dragged narrow, as a protocol's: its pages' icons (named on hover),
 * its groups apart by a line, and *+* designing; the back link, the switch and the name are in the
 * header then.
 */
export default function TemplateSidebar({ collapsed = false }: { collapsed?: boolean }) {
  const ws = useWorkspace();
  const { template, design, t, locale } = ws;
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

  const summaryButton = (
    <button type="button" aria-current={ws.pageId === "summary" ? "page" : undefined} aria-label={collapsed ? summary.label : undefined} onClick={() => ws.goToPage("summary")} className={sidebarItemClass(ws.pageId === "summary", collapsed)}>
      {SummaryIcon && <SummaryIcon className={summary.hue.text} />}
      {!collapsed && <span>{summary.label}</span>}
    </button>
  );

  return (
    <TooltipProvider delayDuration={300}>
    <div className="flex min-h-0 w-full flex-1 flex-col">
      {!collapsed && (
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
      )}
      {modes && !collapsed && (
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

      <nav aria-label={t("sd.ptpl.outline")} className={cn("flex min-h-0 flex-1 flex-col", !collapsed && "pt-2")}>
        {/* The name and its + stay in sight: the pages scroll under them. On the rail, the + alone. */}
        {collapsed ? (
          design && (
            <div className="flex h-8 shrink-0 items-center justify-center">
              <AddMenu />
            </div>
          )
        ) : (
          <div className="mx-2 flex h-8 shrink-0 items-center gap-1 pl-2 text-sm font-semibold text-sidebar-foreground">
            <span title={localizedText(template.name, locale)} className="min-w-0 flex-1 truncate">{localizedText(template.name, locale)}</span>
            {design && <AddMenu />}
          </div>
        )}
        <div className={cn("min-h-0 flex-1 overflow-y-auto pb-2 scrollbar-none", collapsed ? "p-2" : "px-2")} data-testid="template-outline-scroll">
        <div className={cn(collapsed ? "mb-2 border-b border-sidebar-border pb-2" : "mb-2")}>
          <SidebarMenuList rail={collapsed}>
            <li>
              {collapsed ? (
                <Tooltip>
                  <TooltipTrigger asChild>{summaryButton}</TooltipTrigger>
                  <TooltipContent side="right">{summary.label}</TooltipContent>
                </Tooltip>
              ) : (
                summaryButton
              )}
            </li>
          </SidebarMenuList>
        </div>

        {groups.map((group, gi) => (
          <div key={group.id} role="group" aria-label={group.label} className={cn(gi > 0 && (collapsed ? "mt-2 border-t border-sidebar-border pt-2" : "mt-2"))}>
            {!collapsed && <GroupLabel id={group.id} label={group.label} dot={group.hue.dot} />}
            <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[restrictToVerticalAxis]} onDragEnd={onDragEnd(group.id)}>
              <SortableContext items={group.sections.map((s) => s.id)} strategy={verticalListSortingStrategy}>
                <SidebarMenuList rail={collapsed}>
                  {group.sections.map((section) => (
                    <PageItem key={section.id} section={section} color={group.hue.text} rail={collapsed} />
                  ))}
                </SidebarMenuList>
              </SortableContext>
            </DndContext>
          </div>
        ))}
        {/* A group with no page is not in the nav: it is listed here, to edit, fill or delete. */}
        {design &&
          !collapsed &&
          template.groups
            .filter((g) => !groups.some((x) => x.id === g.id))
            .map((g) => (
              <div key={g.id} className="mt-2">
                <GroupLabel id={g.id} label={localizedText(g.label, locale) || g.id} dot="bg-muted-foreground/40" empty />
              </div>
            ))}
        </div>
      </nav>
    </div>
    </TooltipProvider>
  );
}

function PageItem({ section, color, rail = false }: { section: NavSection; color: string; rail?: boolean }) {
  const ws = useWorkspace();
  const menu = useContextMenuAt();
  const locked = section.id === LOCKED_PAGE;
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: section.id, disabled: !ws.design || locked || rail });
  const Icon = LUCIDE_ICONS[section.icon];
  const active = ws.pageId === section.id;
  const problems = ws.design ? pageProblems(ws.problems, section.id) : [];
  const button = (
    <button
      type="button"
      aria-current={active ? "page" : undefined}
      aria-label={rail ? section.label : undefined}
      onClick={() => {
        ws.goToPage(section.id);
        ws.select(null);
      }}
      className={cn(sidebarItemClass(active, rail), ws.design && !rail && "pr-7", rail && "relative")}
    >
      {Icon && <Icon className={color} />}
      {!rail && <span className="truncate">{section.label}</span>}
      {/* On the rail, the dot on the icon's corner. */}
      {problems.length > 0 && (rail ? <span aria-hidden data-testid="page-problems" className="absolute top-1 right-1 size-1.5 rounded-full bg-amber-500" /> : <ProblemDot problems={problems} />)}
    </button>
  );
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn("group/page relative", isDragging && "z-10 opacity-80")}
      onContextMenu={ws.design ? menu.openAt : undefined}
    >
      {rail ? (
        <Tooltip>
          <TooltipTrigger asChild>{button}</TooltipTrigger>
          <TooltipContent side="right">{section.label}</TooltipContent>
        </Tooltip>
      ) : (
        button
      )}
      {ws.design && !rail && (
        <span className="absolute top-1/2 right-1 flex -translate-y-1/2 items-center">
          {locked ? (
            <Lock aria-label={ws.t("sd.ptpl.locked")} size={12} className="mx-1 shrink-0 text-muted-foreground" />
          ) : (
            <span
              {...attributes}
              {...listeners}
              aria-label={ws.t("sd.ptpl.dragPage").replace("{name}", section.label)}
              className="flex size-5 cursor-grab items-center justify-center rounded text-muted-foreground opacity-0 group-hover/page:opacity-100 focus-visible:opacity-100"
            >
              <GripVertical size={12} />
            </span>
          )}
        </span>
      )}
      {ws.design && (
        <ItemMenu
          menu={menu}
          onEdit={() => ws.openDialog({ kind: "edit-page", id: section.id })}
          onDelete={
            locked
              ? undefined
              : () =>
                  ws.confirmDelete(section.label, () => {
                    ws.change(removePage(ws.template, section.id));
                    ws.select(null);
                    if (ws.pageId === section.id) ws.goToPage("summary");
                  })
          }
        />
      )}
    </li>
  );
}

/** A group's label; designing, its menu (edit, move, delete) opens on its button or a right click. */
function GroupLabel({ id, label, dot, empty }: { id: string; label: string; dot: string; empty?: boolean }) {
  const ws = useWorkspace();
  const menu = useContextMenuAt();
  const { template, t } = ws;
  const index = template.groups.findIndex((g) => g.id === id);
  const hasPages = template.sections.some((s) => s.group === id);
  const name = label || t("sd.ptpl.unnamed");
  return (
    <div
      className="group/label relative flex h-8 items-center gap-2 rounded-md px-2 text-xs font-medium text-sidebar-foreground/70"
      tabIndex={ws.design ? 0 : undefined}
      onContextMenu={ws.design ? menu.openAt : undefined}
    >
      <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", dot)} />
      <span className={cn("truncate", empty && "text-sidebar-foreground/50")}>{label || <em className="text-muted-foreground">{t("sd.ptpl.unnamed")}</em>}</span>
      {empty && <span className="text-[10px] text-sidebar-foreground/50">{t("sd.ptpl.emptyGroup")}</span>}
      {ws.design && (
        <ItemMenu
          menu={menu}
          onEdit={() => ws.openDialog({ kind: "edit-group", id })}
          onMoveUp={index > 0 ? () => ws.change(moveGroup(template, id, index - 1)) : undefined}
          onMoveDown={index < template.groups.length - 1 ? () => ws.change(moveGroup(template, id, index + 1)) : undefined}
          onDelete={hasPages || template.groups.length <= 1 ? undefined : () => ws.confirmDelete(name, () => ws.change(removeGroup(template, id)))}
          deleteHint={hasPages ? t("sd.ptpl.deleteGroupHint") : undefined}
        />
      )}
    </div>
  );
}

/** The actions of a page or a group, opened where it was right-clicked. */
function ItemMenu({
  menu,
  onEdit,
  onMoveUp,
  onMoveDown,
  onDelete,
  deleteHint,
}: {
  menu: ReturnType<typeof useContextMenuAt>;
  onEdit: () => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onDelete?: () => void;
  deleteHint?: string;
}) {
  const { t } = useWorkspace();
  const moves = onMoveUp !== undefined || onMoveDown !== undefined;
  return (
    <DropdownMenu open={menu.at !== null} onOpenChange={(open) => !open && menu.close()}>
      <DropdownMenuTrigger asChild>
        <span aria-hidden className="pointer-events-none absolute size-0" style={{ left: menu.at?.x ?? 0, top: menu.at?.y ?? 0 }} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-44" onCloseAutoFocus={(e) => e.preventDefault()}>
        <DropdownMenuItem onClick={onEdit}>
          <Pencil size={14} />
          {t("sd.ptpl.edit")}
        </DropdownMenuItem>
        {moves && (
          <>
            <DropdownMenuItem disabled={!onMoveUp} onClick={onMoveUp}>
              <ArrowUp size={14} />
              {t("sd.ptpl.moveUp")}
            </DropdownMenuItem>
            <DropdownMenuItem disabled={!onMoveDown} onClick={onMoveDown}>
              <ArrowDown size={14} />
              {t("sd.ptpl.moveDown")}
            </DropdownMenuItem>
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={!onDelete} onClick={onDelete} className="text-destructive focus:text-destructive" title={deleteHint}>
          <Trash2 size={14} className="text-destructive" />
          {t("sd.ptpl.delete")}
        </DropdownMenuItem>
        {deleteHint && <p className="px-2 pb-1 text-[11px] text-muted-foreground">{deleteHint}</p>}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** *+* at the top of the outline: a new page (of fields, or one of the app's not yet in the template) or a new group, each in its dialog. */
function AddMenu() {
  const ws = useWorkspace();
  const unused = unusedBuiltinPages(ws.template);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={ws.t("sd.ptpl.addMenu")}
          title={ws.t("sd.ptpl.addMenu")}
          className="flex size-6 shrink-0 items-center justify-center rounded-md text-sidebar-foreground/60 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
        >
          <Plus size={14} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-96 min-w-56 overflow-y-auto" onCloseAutoFocus={(e) => e.preventDefault()}>
        <DropdownMenuItem onClick={() => ws.openDialog({ kind: "new-page" })}>
          <FilePlus size={14} />
          {ws.t("sd.ptpl.menuNewPage")}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => ws.openDialog({ kind: "new-group" })}>
          <FolderPlus size={14} />
          {ws.t("sd.ptpl.menuNewGroup")}
        </DropdownMenuItem>
        {unused.length > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-xs text-muted-foreground">{ws.t("sd.ptpl.builtinPages")}</DropdownMenuLabel>
            {unused.map((id) => {
              const nav = templateSection(DEFAULT_TEMPLATE, id, ws.t, ws.locale);
              const Icon = nav ? LUCIDE_ICONS[nav.icon] : undefined;
              return (
                <DropdownMenuItem key={id} onClick={() => ws.openDialog({ kind: "new-page", builtin: id })}>
                  {Icon && <Icon size={14} />}
                  {nav?.label ?? id}
                </DropdownMenuItem>
              );
            })}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The page's dot, as the header's check: on hover, what is left to complete on the page. */
function ProblemDot({ problems }: { problems: TemplateProblem[] }) {
  const ws = useWorkspace();
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          {/* Out of the page button's name: the header's check lists the same problems to a screen reader. */}
          <span aria-hidden data-testid="page-problems" className="ml-auto flex size-4 shrink-0 items-center justify-center">
            <span className="size-1.5 rounded-full bg-amber-500" />
          </span>
        </TooltipTrigger>
        <TooltipContent side="right" className="max-w-xs text-left">
          <p className="mb-1 font-medium">{ws.t("sd.ptpl.pageHasProblems")}</p>
          <ul className="space-y-0.5">
            {problems.map((p, i) => (
              <li key={i} className="flex gap-1.5">
                <span aria-hidden>·</span>
                <span>{problemText(p, ws.t, ws.locale, ws.template)}</span>
              </li>
            ))}
          </ul>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
