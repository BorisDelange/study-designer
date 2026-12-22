import type { ComponentProps, ReactNode } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/*
 * The pieces every sidebar of the app shares (the app sidebar, a protocol's
 * sections, the mobile menus), styled as Linkr's `components/ui/sidebar.tsx`.
 * Written after Linkr's classes, not copied (Linkr's app is AGPL).
 */

/**
 * One entry, Linkr's `SidebarMenuButton`: 32 px rows, `text-sm`, a 16 px icon 8 px
 * from the label, the sidebar accent on hover and when active (active also in
 * `font-medium`). In the rail, a 32 px square. Rows sit in a `SidebarMenuList`.
 */
export function sidebarItemClass(active: boolean, rail = false): string {
  return cn(
    "flex shrink-0 items-center overflow-hidden rounded-md text-sm no-underline outline-hidden ring-sidebar-ring transition-[width,height,padding] focus-visible:ring-2",
    "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground [&>svg]:size-4 [&>svg]:shrink-0",
    rail ? "size-8 justify-center p-2" : "h-8 w-full gap-2 p-2 text-left [&>span:last-child]:truncate",
    active && "bg-sidebar-accent font-medium text-sidebar-accent-foreground",
  );
}

/** The list of entries, Linkr's `SidebarMenu`: 4 px between rows. */
export function SidebarMenuList({ rail = false, children }: { rail?: boolean; children: ReactNode }) {
  return <ul className={cn("flex w-full min-w-0 flex-col gap-1", rail && "items-center")}>{children}</ul>;
}

/** The label over a group of entries, Linkr's `SidebarGroupLabel` ("Menu"). */
export function SidebarGroupLabel({ children, title }: { children: ReactNode; title?: string }) {
  return (
    <div title={title} className="flex h-8 shrink-0 items-center rounded-md px-2 text-xs font-medium text-sidebar-foreground/70">
      <span className="truncate">{children}</span>
    </div>
  );
}

/**
 * The sidebar's toggle, after Linkr's `SidebarTrigger`: a ghost 28 px button, its 16 px icon's arrow
 * pointing where the sidebar goes: `PanelLeftClose` while it is open, `PanelLeftOpen` once it is
 * folded to its rail (`collapsed`). Give it an `aria-label`.
 */
export function SidebarToggleButton({ collapsed = false, className, ...props }: ComponentProps<typeof Button> & { collapsed?: boolean }) {
  return (
    <Button type="button" variant="ghost" size="icon" className={cn("size-7 shrink-0", className)} {...props}>
      {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
    </Button>
  );
}
