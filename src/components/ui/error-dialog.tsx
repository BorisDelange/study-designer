import type { ReactNode } from "react";
import { AlertCircle } from "lucide-react";
import { DialogShell } from "@/components/ui/dialog-shell";

interface ErrorDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** What went wrong, in the user's words: shown in red. */
  message?: ReactNode;
  /** The technical detail (an exception's message), for a bug report. */
  detail?: string;
  /** More to show under the message (a list of files that failed, for instance). */
  children?: ReactNode;
}

/**
 * Every error the app reports in a dialog: the title in red with an alert icon,
 * the message in a red box, the technical detail under it. The footer is a single
 * Close button.
 */
export function ErrorDialog({ open, onClose, title, message, detail, children }: ErrorDialogProps) {
  return (
    <DialogShell
      open={open}
      onOpenChange={(next) => { if (!next) onClose(); }}
      title={
        <span className="flex items-center gap-2 text-destructive">
          <AlertCircle size={18} className="shrink-0" />
          {title}
        </span>
      }
    >
      <div className="space-y-3" data-testid="error-dialog">
        {message && (
          <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            {message}
          </div>
        )}
        {children}
        {detail && (
          <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded-md border border-destructive/20 bg-muted px-3 py-2 font-mono text-xs text-destructive/80">
            {detail}
          </pre>
        )}
      </div>
    </DialogShell>
  );
}
