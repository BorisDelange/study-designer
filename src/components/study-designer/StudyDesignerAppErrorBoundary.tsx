import { isServerMode } from "@/lib/deployment";
import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, Download, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { downloadFile } from "@/lib/study-designer/persistence";
import { protocolStore } from "@/lib/study-designer/storage/protocol-store";

interface StudyDesignerAppErrorBoundaryProps {
  t: (key: string) => string;
  children: ReactNode;
}

interface State {
  failed: boolean;
  /** The stored data as it is, once read; null when there is none (or it cannot be read). */
  data: string | null;
}

/**
 * The protocol app's last resort: an error while rendering shows a message instead of an empty
 * page, with *Reload* and a copy of the stored data to download, so that a protocol the app
 * trips on can still be rescued. Nothing is written to storage from here.
 */
export default class StudyDesignerAppErrorBoundary extends Component<StudyDesignerAppErrorBoundaryProps, State> {
  state: State = { failed: false, data: null };

  static getDerivedStateFromError(): Partial<State> {
    return { failed: true };
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.error("Study Designer failed to render:", error, info.componentStack);
    void protocolStore.storedText().then((data) => this.setState({ data }), () => {});
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const { t } = this.props;
    const { data } = this.state;
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <div role="alert" className="flex max-w-lg items-start gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-4">
          <AlertTriangle size={16} className="mt-0.5 shrink-0 text-destructive" />
          <div className="min-w-0 space-y-3">
            <p className="text-sm font-semibold text-foreground">{t("sd.errorBoundary.title")}</p>
            <p className="text-xs leading-relaxed text-muted-foreground">{t(isServerMode() ? "sd.errorBoundary.serverMessage" : "sd.errorBoundary.message")}</p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" className="gap-1 text-xs" onClick={() => window.location.reload()}>
                <RotateCw size={14} />
                {t("sd.errorBoundary.reload")}
              </Button>
              {data !== null && (
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1 text-xs"
                  onClick={() => downloadFile(data, `study-designer-stored-data-${new Date().toISOString().slice(0, 10)}.json`, "application/json")}
                >
                  <Download size={14} />
                  {t("sd.errorBoundary.download")}
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }
}
