/*
 * After Linkr's ServerModeNotice (apps/web/src/components/ui/server-mode-notice.tsx), written
 * anew (Linkr's app is AGPL): the amber block shown where a feature of the server mode would be.
 */
import { Server } from "lucide-react";
import { cn } from "@/lib/utils";

interface ServerModeNoticeProps {
  title: string;
  /** Each line on its own. */
  lines: string[];
  className?: string;
}

/** A feature that needs the server: what it is not, here, and where it will be. Informational only. */
export function ServerModeNotice({ title, lines, className }: ServerModeNoticeProps) {
  return (
    <div className={cn("flex justify-center py-10", className)}>
      <div role="note" className="flex max-w-md items-start gap-3 rounded-lg border border-warning/30 bg-warning/10 p-4">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-warning/15">
          <Server size={16} className="text-warning-foreground" />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-semibold text-warning-foreground">{title}</p>
          <p className="text-xs leading-relaxed text-warning-foreground">
            {lines.map((line, i) => (
              <span key={i} className="block">
                {line}
              </span>
            ))}
          </p>
        </div>
      </div>
    </div>
  );
}
