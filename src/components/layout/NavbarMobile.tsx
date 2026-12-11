import { useState } from "react";
import { Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { NAV_ICONS, type AppNavItem, type AppNavKey } from "./AppSidebar";

interface Props {
  items: AppNavItem[];
  active: AppNavKey | null;
  label: string;
}

/** The site's pages on small screens, where the sidebar is hidden. */
export default function NavbarMobile({ items, active, label }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <div className="lg:hidden">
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
        <div className="absolute left-0 right-0 top-12 z-50 border-b border-border bg-background p-3 shadow-lg">
          <nav aria-label={label} className="flex flex-col gap-0.5">
            {items.map((item) => {
              const { icon: Icon, color } = NAV_ICONS[item.key];
              const isActive = item.key === active;
              return (
                <a
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium no-underline transition-colors",
                    isActive ? "bg-violet-50 text-violet-700 dark:bg-violet-950/30 dark:text-violet-300" : "text-foreground hover:bg-accent",
                  )}
                  onClick={() => setOpen(false)}
                >
                  <Icon className={cn("size-4", !isActive && color)} />
                  {item.label}
                </a>
              );
            })}
          </nav>
        </div>
      )}
    </div>
  );
}
