import { useEffect, useRef, useState, type ComponentType } from "react";
import { ClipboardList, FileText, Info, Library, PanelLeftClose, PanelLeftOpen, UsersRound } from "lucide-react";
import { LinkrLogo } from "@/components/ui/linkr-logo";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useAppSidebar } from "@/hooks/use-app-sidebar";
import { RESIZE_HANDLE_ACTIVE, RESIZE_HANDLE_CLASS } from "@/hooks/use-resizable-sidebar";
import {
  SIDEBAR_COLLAPSE_BELOW,
  SIDEBAR_DEFAULT_WIDTH,
  SIDEBAR_ICON_WIDTH,
  SIDEBAR_SLOT_ID,
  clampSidebarWidth,
  isRail,
  loadSidebarWidth,
  persistSidebarWidth,
  setSidebarState,
} from "@/lib/app-sidebar-store";
import { cn } from "@/lib/utils";

export type AppNavKey = "protocols" | "vocabularies" | "templates" | "authors" | "about";

export interface AppNavItem {
  key: AppNavKey;
  label: string;
  href: string;
}

const NAV_ICONS: Record<AppNavKey, { icon: ComponentType<{ className?: string }>; color: string }> = {
  protocols: { icon: ClipboardList, color: "text-violet-500" },
  vocabularies: { icon: Library, color: "text-teal-500" },
  templates: { icon: FileText, color: "text-blue-500" },
  authors: { icon: UsersRound, color: "text-amber-500" },
  about: { icon: Info, color: "text-slate-400" },
};

/** One entry of the sidebar: the same look for the site's pages and a protocol's sections. */
export function sidebarItemClass(active: boolean, rail: boolean): string {
  return cn(
    "flex items-center rounded-md transition-colors no-underline",
    rail ? "size-9 justify-center" : "w-full gap-2.5 px-2.5 py-2 text-left text-[15px] leading-snug",
    active
      ? "bg-violet-50 font-medium text-violet-700 dark:bg-violet-950/30 dark:text-violet-300"
      : "text-muted-foreground hover:bg-accent hover:text-foreground",
  );
}

interface AppSidebarProps {
  homeHref: string;
  items: AppNavItem[];
  /** The entries pinned at the bottom (About). */
  bottomItems: AppNavItem[];
  active: AppNavKey | null;
  labels: { menu: string; collapse: string; expand: string };
}

/**
 * The app's sidebar, Linkr's layout: the full height of the window on the left,
 * the logo and the collapse button at the top, the site's pages below, About at
 * the bottom. Drag its edge to resize it; narrow enough, it is an icon rail.
 *
 * Inside a protocol (`mode: "project"`, set by the protocol app), the page list
 * gives way to the slot the app renders the protocol's sections into.
 */
export default function AppSidebar({ homeHref, items, bottomItems, active, labels }: AppSidebarProps) {
  const { width, mode } = useAppSidebar();
  const rail = isRail(width);
  const [resizing, setResizing] = useState(false);
  const drag = useRef<{ startX: number; startW: number } | null>(null);
  // Width to come back to when the rail is expanded again.
  const expandedWidth = useRef(SIDEBAR_DEFAULT_WIDTH);

  useEffect(() => {
    const stored = loadSidebarWidth();
    if (!isRail(stored)) expandedWidth.current = stored;
    setSidebarState({ width: stored, ready: true });
  }, []);

  function commit(next: number) {
    const w = next < SIDEBAR_COLLAPSE_BELOW ? SIDEBAR_ICON_WIDTH : clampSidebarWidth(next);
    if (!isRail(w)) expandedWidth.current = w;
    setSidebarState({ width: w });
    persistSidebarWidth(w);
  }

  function toggle() {
    commit(rail ? Math.max(expandedWidth.current, SIDEBAR_COLLAPSE_BELOW) : SIDEBAR_ICON_WIDTH);
  }

  const handleProps = {
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
      drag.current = { startX: e.clientX, startW: width };
      setResizing(true);
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (!drag.current) return;
      // While dragging the panel follows the pointer; it snaps to the rail on release.
      setSidebarState({ width: clampSidebarWidth(drag.current.startW + e.clientX - drag.current.startX) });
    },
    onPointerUp: (e: React.PointerEvent) => {
      if (!drag.current) return;
      drag.current = null;
      (e.target as HTMLElement).releasePointerCapture(e.pointerId);
      setResizing(false);
      commit(width);
    },
  };

  const renderItem = (item: AppNavItem) => {
    const { icon: Icon, color } = NAV_ICONS[item.key];
    const isActive = item.key === active;
    const link = (
      <a
        key={item.key}
        href={item.href}
        aria-current={isActive ? "page" : undefined}
        aria-label={rail ? item.label : undefined}
        className={sidebarItemClass(isActive, rail)}
      >
        <Icon className={cn("size-[18px] shrink-0", !isActive && color)} />
        {!rail && <span className="min-w-0 truncate">{item.label}</span>}
      </a>
    );
    return rail ? (
      <Tooltip key={item.key}>
        <TooltipTrigger asChild>{link}</TooltipTrigger>
        <TooltipContent side="right">{item.label}</TooltipContent>
      </Tooltip>
    ) : (
      link
    );
  };

  const toggleLabel = rail ? labels.expand : labels.collapse;

  return (
    <TooltipProvider delayDuration={300}>
      <aside
        data-testid="app-sidebar"
        data-collapsed={rail || undefined}
        className="relative hidden h-full shrink-0 flex-col border-r border-border bg-card lg:flex"
        // The width is a CSS variable: BaseLayout sets it before paint from the
        // remembered width, the store keeps it current (no jump on page load).
        style={{ width: "var(--sd-sidebar-w, 272px)" }}
      >
        <div className={cn("flex h-12 shrink-0 items-center", rail ? "justify-center" : "justify-between px-3")}>
          {!rail && (
            <a href={homeHref} className="group/logo flex min-w-0 items-center gap-2.5 no-underline transition-opacity hover:opacity-80">
              <LinkrLogo size={26} animated />
              <span className="truncate text-[15px] font-semibold text-foreground">Study Designer</span>
            </a>
          )}
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={toggle}
                aria-label={toggleLabel}
                className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                {rail ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">{toggleLabel}</TooltipContent>
          </Tooltip>
        </div>

        {mode === "app" && (
          <nav aria-label={labels.menu} className={cn("flex min-h-0 flex-1 flex-col overflow-y-auto pb-3 pt-1", rail ? "items-center px-2" : "px-3")}>
            <div className={cn("space-y-0.5", rail && "flex flex-col items-center")}>{items.map(renderItem)}</div>
          </nav>
        )}
        {/* The open protocol's navigation, rendered here by the protocol app. */}
        <div id={SIDEBAR_SLOT_ID} className={cn("min-h-0 flex-1 flex-col overflow-hidden", mode === "project" ? "flex" : "hidden")} />

        {mode === "app" && bottomItems.length > 0 && (
          <div className={cn("shrink-0 border-t border-border py-2", rail ? "flex flex-col items-center px-2" : "px-3")}>
            {bottomItems.map(renderItem)}
          </div>
        )}

        {/* Drag to resize; narrow enough, it becomes the rail. A double click returns to the default width. */}
        <div
          aria-hidden
          data-testid="sidebar-resize-handle"
          className={cn(RESIZE_HANDLE_CLASS, "left-full", resizing && RESIZE_HANDLE_ACTIVE)}
          {...handleProps}
          onDoubleClick={() => commit(SIDEBAR_DEFAULT_WIDTH)}
        />
      </aside>
    </TooltipProvider>
  );
}

export { NAV_ICONS };
