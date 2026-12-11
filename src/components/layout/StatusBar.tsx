import { useState } from "react";
import { Download, Monitor, RotateCcw, Server, Settings } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import ConfirmDialog from "@/components/study-designer/ui/ConfirmDialog";
import { APP_COMMIT, APP_VERSION, commitUrl } from "@/lib/version";
import { isServerMode } from "@/lib/deployment";
import { SourceCodeDialog } from "./SourceCodeDialog";
import { STUDY_DESIGNER_EVENTS } from "@/lib/study-designer/app-events";

export interface StatusBarLabels {
  localMode: string;
  localModeHint: string;
  serverMode: string;
  serverModeHint: string;
  sourceCode: string;
  sourceCodeHint: string;
  settings: string;
  backupAll: string;
  reset: string;
  resetConfirm: string;
  resetAction: string;
  cancel: string;
}

const linkClass = "rounded px-1 py-0.5 transition-colors hover:bg-accent/50";

/**
 * The app's footer, modelled on Linkr's `StatusBar` (apps/web/src/components/layout/StatusBar.tsx):
 * same height, type size and layout — product + version and the mode badge on the left,
 * app-level actions on the right.
 *
 * It lives outside the React island that holds the protocols, so its data actions
 * (back up all, reset) are sent as window events the app listens for
 * (`app-events.ts`). `appActions` is off on pages without the app (About), where
 * nothing would answer them.
 */
export default function StatusBar({
  labels,
  appActions = false,
}: {
  labels: StatusBarLabels;
  appActions?: boolean;
}) {
  const [resetOpen, setResetOpen] = useState(false);
  const server = isServerMode();

  return (
    <footer className="flex h-6 shrink-0 items-center justify-between border-t bg-background px-3 text-[11px] text-muted-foreground">
      <TooltipProvider delayDuration={300}>
        <div className="flex min-w-0 items-center gap-2">
          <span className="font-medium">
            Study Designer <span data-testid="app-version">v{APP_VERSION}</span>
          </span>
          {APP_COMMIT && (
            <a href={commitUrl(APP_COMMIT)} target="_blank" rel="noopener noreferrer" className={`hidden font-mono sm:inline ${linkClass}`}>
              {APP_COMMIT}
            </a>
          )}
          <Tooltip>
            <TooltipTrigger asChild>
              <Badge variant="secondary" className="gap-1 px-1.5 py-0 font-medium" tabIndex={0} data-testid="deployment-mode">
                {server ? <Server size={9} /> : <Monitor size={9} />}
                {server ? labels.serverMode : labels.localMode}
              </Badge>
            </TooltipTrigger>
            <TooltipContent side="top" align="start" className="max-w-xs">
              {server ? labels.serverModeHint : labels.localModeHint}
            </TooltipContent>
          </Tooltip>
          <span className="opacity-30">|</span>
          <SourceCodeDialog label={labels.sourceCode} hint={labels.sourceCodeHint} />
        </div>

        {appActions && (
          <div className="flex items-center">
            <DropdownMenu>
              <Tooltip>
                <TooltipTrigger asChild>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon-xs" className="size-5 text-muted-foreground" aria-label={labels.settings}>
                      <Settings size={12} />
                    </Button>
                  </DropdownMenuTrigger>
                </TooltipTrigger>
                <TooltipContent side="top" align="end">{labels.settings}</TooltipContent>
              </Tooltip>
              <DropdownMenuContent side="top" align="end" density="compact">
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
          </div>
        )}
      </TooltipProvider>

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
    </footer>
  );
}
