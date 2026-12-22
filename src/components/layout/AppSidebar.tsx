import { useEffect, useRef, useState, type ComponentType } from "react";
import { BarChart3, ClipboardList, Coins, LayoutDashboard, Database, FileText, GitBranch, Info, Library, Settings, Store, UsersRound } from "lucide-react";
import { LinkrLogo } from "@/components/ui/linkr-logo";
import { SidebarGroupLabel, SidebarMenuList, SidebarToggleButton, sidebarItemClass } from "./sidebar-parts";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useAppSidebar } from "@/hooks/use-app-sidebar";
import type { Permission } from "@/hooks/use-session";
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

export type AppNavKey = "summary" | "protocols" | "statistics" | "catalog" | "cost-references" | "vocabularies" | "templates" | "data-models" | "people" | "versioning" | "about" | "settings";

export interface AppNavItem {
  key: AppNavKey;
  label: string;
  href: string;
  /** Shown only to an account that has it (server mode; always client-only). */
  permission?: Permission;
}

const NAV_ICONS: Record<AppNavKey, { icon: ComponentType<{ className?: string }>; color: string }> = {
  summary: { icon: LayoutDashboard, color: "text-indigo-500" },
  protocols: { icon: ClipboardList, color: "text-violet-500" },
  statistics: { icon: BarChart3, color: "text-rose-500" },
  // Linkr's catalog icon.
  catalog: { icon: Store, color: "text-fuchsia-500" },
  vocabularies: { icon: Library, color: "text-teal-500" },
  templates: { icon: FileText, color: "text-blue-500" },
  // Sky, as Linkr colours its schema presets.
  "data-models": { icon: Database, color: "text-sky-500" },
  "cost-references": { icon: Coins, color: "text-emerald-500" },
  people: { icon: UsersRound, color: "text-amber-500" },
  versioning: { icon: GitBranch, color: "text-orange-400" },
  about: { icon: Info, color: "text-slate-400" },
  settings: { icon: Settings, color: "text-slate-400" },
};

interface AppSidebarProps {
  homeHref: string;
  items: AppNavItem[];
  /** The entries pinned at the bottom (Settings). */
  bottomItems: AppNavItem[];
  active: AppNavKey | null;
  labels: { menu: string; collapse: string; expand: string };
}

/**
 * The app's sidebar, Linkr's layout: the full height of the window on the left,
 * the logo and the collapse button at the top, the site's pages below, Settings at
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
    onPointerUp: (e: React.PointerEvent) => endDrag(e),
    // A drag the browser takes over (a touch scroll, a system gesture) or whose capture is
    // lost ends as a release does, rather than leaving the handle stuck in its drag state.
    onPointerCancel: (e: React.PointerEvent) => endDrag(e),
    onLostPointerCapture: (e: React.PointerEvent) => endDrag(e),
  };

  function endDrag(e: React.PointerEvent) {
    if (!drag.current) return;
    drag.current = null;
    const target = e.target as HTMLElement;
    if (target.hasPointerCapture(e.pointerId)) target.releasePointerCapture(e.pointerId);
    setResizing(false);
    commit(width);
  }

  const renderItem = (item: AppNavItem) => {
    const { icon: Icon, color } = NAV_ICONS[item.key];
    const isActive = item.key === active;
    const link = (
      <a
        href={item.href}
        aria-current={isActive ? "page" : undefined}
        aria-label={rail ? item.label : undefined}
        className={sidebarItemClass(isActive, rail)}
      >
        <Icon className={cn(!isActive && color)} />
        {!rail && <span>{item.label}</span>}
      </a>
    );
    return (
      // A page some roles may not open stays in the HTML: the permissions style hides it (client.ts).
      <li key={item.key} data-sd-needs={item.permission}>
        {rail ? (
          <Tooltip>
            <TooltipTrigger asChild>{link}</TooltipTrigger>
            <TooltipContent side="right">{item.label}</TooltipContent>
          </Tooltip>
        ) : (
          link
        )}
      </li>
    );
  };

  const toggleLabel = rail ? labels.expand : labels.collapse;

  return (
    <TooltipProvider delayDuration={300}>
      <aside
        data-testid="app-sidebar"
        data-collapsed={rail || undefined}
        className="relative hidden h-full shrink-0 flex-col border-r border-border bg-sidebar text-sidebar-foreground lg:flex"
        // The width is a CSS variable: BaseLayout sets it before paint from the
        // remembered width, the store keeps it current (no jump on page load).
        style={{ width: "var(--sd-sidebar-w, 272px)" }}
      >
        <div className={cn("flex h-12 shrink-0 items-center", rail ? "justify-center" : "justify-between px-3")}>
          {!rail && (
            <a href={homeHref} className="group/logo flex min-w-0 items-center gap-2.5 no-underline transition-opacity hover:opacity-80">
              <LinkrLogo size={28} animated />
              <span className="truncate text-[15px] font-semibold text-sidebar-foreground">Study Designer</span>
            </a>
          )}
          <Tooltip>
            <TooltipTrigger asChild>
              <SidebarToggleButton collapsed={rail} onClick={toggle} aria-label={toggleLabel} />
            </TooltipTrigger>
            <TooltipContent side="right">{toggleLabel}</TooltipContent>
          </Tooltip>
        </div>

        {mode === "app" && (
          <nav data-sd-site-nav aria-label={labels.menu} className="flex min-h-0 flex-1 flex-col overflow-y-auto p-2">
            {!rail && <SidebarGroupLabel>{labels.menu}</SidebarGroupLabel>}
            <SidebarMenuList rail={rail}>{items.map(renderItem)}</SidebarMenuList>
          </nav>
        )}
        {/* The open protocol's navigation, rendered here by the protocol app. */}
        <div id={SIDEBAR_SLOT_ID} className={cn("min-h-0 flex-1 flex-col overflow-hidden", mode === "project" ? "flex" : "hidden")} />

        {mode === "app" && bottomItems.length > 0 && (
          <div data-sd-site-nav className="shrink-0 border-t border-sidebar-border p-2">
            <SidebarMenuList rail={rail}>{bottomItems.map(renderItem)}</SidebarMenuList>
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
