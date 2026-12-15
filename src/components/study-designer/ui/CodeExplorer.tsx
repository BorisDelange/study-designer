import type { ReactNode } from "react";
import { PanelLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useResizableSidebar, RESIZE_HANDLE_ACTIVE, RESIZE_HANDLE_CLASS } from "@/hooks/use-resizable-sidebar";
import { cn } from "@/lib/utils";

/** An icon button with its name in a tooltip, as the code pages' toolbars have them. */
export function ToolbarIcon({ label, icon, onClick, disabled }: { label: string; icon: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon-xs" aria-label={label} onClick={onClick} disabled={disabled}>
          {icon}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

/** An open file's tab, as Linkr's code editors draw them: the active one on the editor's background. */
export function editorTabClass(active: boolean): string {
  return cn(
    "group flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap border-r border-border px-3 py-1.5 text-xs transition-colors",
    active ? "bg-background text-foreground" : "text-muted-foreground hover:bg-accent/50",
  );
}

/** A file of the explorer's list, the open one marked. */
export function explorerItemClass(active: boolean): string {
  return cn(
    "flex w-full min-w-0 items-center gap-2 px-3 py-1.5 text-left text-xs transition-colors",
    active ? "bg-accent font-medium text-foreground" : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
  );
}

interface CodeExplorerProps {
  /** Whether it shows; hidden, the editor's toolbar shows it again (`ExplorerToggle`). */
  visible: boolean;
  onHide: () => void;
  hideLabel: string;
  resizeLabel: string;
  /** Where its width is kept in this browser. */
  storageKey: string;
  /** At the left of its header (new file, regenerate) and before the hide button (download all). */
  actions?: ReactNode;
  trailingActions?: ReactNode;
  children: ReactNode;
}

/**
 * The files of a code page (the Scripts page, an export's editor), as Linkr's code pages have
 * them: a pane at the left, resized from its right edge and hidden from its header.
 */
export function CodeExplorer({ visible, onHide, hideLabel, resizeLabel, storageKey, actions, trailingActions, children }: CodeExplorerProps) {
  const { width, handleProps, resizing } = useResizableSidebar({ defaultWidth: 224, minWidth: 140, maxWidth: 420, storageKey, anchor: "left" });
  if (!visible) return null;
  return (
    <div style={{ width }} className="relative flex shrink-0 flex-col border-r border-border bg-card" data-testid="code-explorer">
      <div className="flex items-center justify-between border-b border-border px-2 py-1.5">
        <div className="flex items-center gap-0.5">{actions}</div>
        <div className="flex items-center gap-0.5">
          {trailingActions}
          <ToolbarIcon label={hideLabel} icon={<PanelLeft size={14} />} onClick={onHide} />
        </div>
      </div>
      <div className={cn("min-h-0 flex-1 overflow-y-auto", resizing && "pointer-events-none")}>{children}</div>
      <div {...handleProps} role="separator" aria-orientation="vertical" aria-label={resizeLabel} className={cn(RESIZE_HANDLE_CLASS, "left-full", resizing && RESIZE_HANDLE_ACTIVE)} />
    </div>
  );
}
