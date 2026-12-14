import { Fragment, useEffect, useState, type ComponentType } from "react";
import { createPortal } from "react-dom";
import { MoreHorizontal } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { HEADER_SLOT_ID } from "@/lib/app-sidebar-store";
import { cn } from "@/lib/utils";

export interface ChipAction {
  label: string;
  icon: ComponentType<{ size?: number; className?: string }>;
  onClick: () => void;
  /** Delete and the like: apart at the end, in red. */
  destructive?: boolean;
}

/**
 * The open entity's chip in the site's header (in the page name's place), as an open protocol or
 * template has one: its icon and name, and its menu (Edit, Export, Delete…), opened by a click
 * or a right click.
 */
export function HeaderEntityChip({ icon: Icon, name, menuLabel, actions }: { icon: ComponentType<{ size?: number; className?: string }>; name: string; menuLabel: string; actions: ChipAction[] }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => setSlot(document.getElementById(HEADER_SLOT_ID)), []);
  if (!slot) return null;
  const plain = actions.filter((a) => !a.destructive);
  const destructive = actions.filter((a) => a.destructive);
  const item = (a: ChipAction) => (
    <DropdownMenuItem key={a.label} onClick={a.onClick} className={cn(a.destructive && "text-destructive focus:text-destructive")}>
      <a.icon size={14} className={cn(a.destructive && "text-destructive")} />
      {a.label}
    </DropdownMenuItem>
  );
  return createPortal(
    <>
      <DropdownMenu open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger asChild>
          <Badge variant="outline" asChild className="min-w-0 max-w-64 shrink translate-y-px cursor-pointer justify-start gap-1 border-border bg-muted py-0 text-xs text-foreground/80 transition-colors hover:bg-foreground/10 data-[state=open]:bg-foreground/10">
            <button
              type="button"
              aria-label={menuLabel}
              onContextMenu={(e) => {
                e.preventDefault();
                setOpen(true);
              }}
            >
              <Icon size={10} className="shrink-0 text-muted-foreground" />
              <span className="min-w-0 truncate">{name}</span>
              <MoreHorizontal size={12} className="shrink-0 text-muted-foreground" />
            </button>
          </Badge>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="min-w-52" onCloseAutoFocus={(e) => e.preventDefault()}>
          {plain.map(item)}
          {destructive.length > 0 && (
            <Fragment>
              <DropdownMenuSeparator />
              {destructive.map(item)}
            </Fragment>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </>,
    slot,
  );
}
