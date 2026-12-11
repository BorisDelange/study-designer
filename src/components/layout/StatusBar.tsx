import { Monitor, Server } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { APP_COMMIT, APP_VERSION, commitUrl } from "@/lib/version";
import { isServerMode } from "@/lib/deployment";
import { SourceCodeDialog } from "./SourceCodeDialog";

export interface StatusBarLabels {
  localMode: string;
  localModeHint: string;
  serverMode: string;
  serverModeHint: string;
  sourceCode: string;
  sourceCodeHint: string;
  /** Tooltip of the version link; `{commit}` is replaced by the short commit hash. */
  commitHint: string;
}

const linkClass = "rounded px-1 py-0.5 transition-colors hover:bg-accent/50 hover:text-foreground";

/**
 * The app's footer, modelled on Linkr's `StatusBar` (apps/web/src/components/layout/StatusBar.tsx):
 * same height, type size and layout. Product and version (a link to the commit the
 * build came from), the deployment mode, the source code links. App-wide actions
 * live in the header's settings menu.
 */
export default function StatusBar({ labels }: { labels: StatusBarLabels }) {
  const server = isServerMode();
  const product = (
    <>
      Study Designer <span data-testid="app-version">v{APP_VERSION}</span>
    </>
  );

  return (
    <footer className="flex h-6 shrink-0 items-center border-t bg-background px-3 text-[11px] text-muted-foreground">
      <TooltipProvider delayDuration={300}>
        <div className="flex min-w-0 items-center gap-2">
          {APP_COMMIT ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <a
                  href={commitUrl(APP_COMMIT)}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="app-version-link"
                  className={`-mx-1 font-medium ${linkClass}`}
                >
                  {product}
                </a>
              </TooltipTrigger>
              <TooltipContent side="top" align="start">
                {labels.commitHint.replace("{commit}", APP_COMMIT)}
              </TooltipContent>
            </Tooltip>
          ) : (
            <span className="font-medium">{product}</span>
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
      </TooltipProvider>
    </footer>
  );
}
