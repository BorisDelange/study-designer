import { useState } from "react";
import { Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { NAV_ICONS, type AppNavItem, type AppNavKey } from "./AppSidebar";
import { SidebarGroupLabel, SidebarMenuList, sidebarItemClass } from "./sidebar-parts";

interface Props {
  items: AppNavItem[];
  active: AppNavKey | null;
  label: string;
}

/** The site's pages on small screens, where the sidebar is hidden: the sidebar's "Menu" and rows. */
export default function NavbarMobile({ items, active, label }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <div data-site-menu className="lg:hidden">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        aria-label={label}
        aria-expanded={open}
      >
        {open ? <X size={16} /> : <Menu size={16} />}
      </button>

      {open && (
        <div className="absolute left-0 right-0 top-12 z-50 border-b border-border bg-sidebar p-2 text-sidebar-foreground shadow-lg">
          <nav aria-label={label}>
            <SidebarGroupLabel>{label}</SidebarGroupLabel>
            <SidebarMenuList>
              {items.map((item) => {
                const { icon: Icon, color } = NAV_ICONS[item.key];
                const isActive = item.key === active;
                return (
                  <li key={item.href} data-sd-needs={item.permission}>
                    <a
                      href={item.href}
                      aria-current={isActive ? "page" : undefined}
                      className={sidebarItemClass(isActive)}
                      onClick={() => setOpen(false)}
                    >
                      <Icon className={cn(!isActive && color)} />
                      <span>{item.label}</span>
                    </a>
                  </li>
                );
              })}
            </SidebarMenuList>
          </nav>
        </div>
      )}
    </div>
  );
}
