import { useState } from "react";
import { Download, RotateCcw, Settings } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import ConfirmDialog from "@/components/study-designer/ui/ConfirmDialog";
import { STUDY_DESIGNER_EVENTS } from "@/lib/study-designer/app-events";

export interface SettingsMenuLabels {
  settings: string;
  backupAll: string;
  reset: string;
  resetConfirm: string;
  resetAction: string;
  cancel: string;
}

/**
 * The header's settings menu: app-wide actions on every protocol (back them all up,
 * reset the app). It lives outside the React island that holds the protocols, so it
 * sends window events the app listens for (`app-events.ts`). Shown only on pages
 * that run the app.
 */
export default function SettingsMenu({ labels }: { labels: SettingsMenuLabels }) {
  const [resetOpen, setResetOpen] = useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={labels.settings}
            data-testid="settings-menu"
            className="inline-flex items-center justify-center rounded-md p-2 text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground data-[state=open]:bg-accent"
          >
            <Settings className="h-5 w-5" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-56">
          <DropdownMenuItem onClick={() => window.dispatchEvent(new Event(STUDY_DESIGNER_EVENTS.backupAll))}>
            <Download size={14} />
            {labels.backupAll}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={() => setResetOpen(true)}>
            <RotateCcw size={14} />
            {labels.reset}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ConfirmDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={() => window.dispatchEvent(new Event(STUDY_DESIGNER_EVENTS.resetAll))}
        title={labels.reset}
        message={labels.resetConfirm}
        confirmLabel={labels.resetAction}
        cancelLabel={labels.cancel}
        variant="destructive"
      />
    </>
  );
}
