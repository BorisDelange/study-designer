import { useState, useEffect, useCallback } from "react";
import { cn } from "@/lib/utils";
import { loadMonacoEditor } from "./load-monaco";
import { linkrDark, linkrLight } from "./monaco-themes";

export interface SqlTab {
  label: string;
  sql: string;
}

interface SqlPreviewProps {
  tabs: SqlTab[];
  fullHeight?: boolean;
}

function useIsDark() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const check = () => setDark(document.documentElement.classList.contains("dark"));
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);
  return dark;
}

export default function SqlPreview({ tabs, fullHeight }: SqlPreviewProps) {
  const [activeTab, setActiveTab] = useState(0);
  const [MonacoEditor, setMonacoEditor] = useState<any>(null);
  const isDark = useIsDark();

  useEffect(() => {
    loadMonacoEditor().then((Editor) => setMonacoEditor(() => Editor));
  }, []);

  const handleBeforeMount = useCallback((monaco: any) => {
    monaco.editor.defineTheme("linkr-dark", linkrDark);
    monaco.editor.defineTheme("linkr-light", linkrLight);
  }, []);

  const current = tabs[activeTab] ?? tabs[0];
  if (!current) return null;

  const lineCount = current.sql.split("\n").length;
  const editorHeight = Math.max(lineCount * 19 + 20, 200);

  return (
    <div className={cn("rounded-lg border border-border bg-card overflow-hidden", fullHeight && "h-full flex flex-col")}>
      {/* Tab bar (only if multiple tabs) */}
      {tabs.length > 1 && (
        <div className="flex bg-muted/30 border-b border-border">
          {tabs.map((tab, i) => (
            <button
              key={i}
              onClick={() => setActiveTab(i)}
              className={cn(
                "px-4 py-2 text-sm font-medium transition-colors border-b-2",
                i === activeTab
                  ? "border-violet-500 text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/30",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {/* Editor */}
      <div className={fullHeight ? "flex-1 min-h-0" : undefined}>
        {MonacoEditor ? (
          <MonacoEditor
            height={fullHeight ? "100%" : editorHeight}
            language="sql"
            value={current.sql}
            theme={isDark ? "linkr-dark" : "linkr-light"}
            beforeMount={handleBeforeMount}
            options={{
              readOnly: true,
              minimap: { enabled: false },
              scrollBeyondLastLine: false,
              fontSize: 12,
              lineNumbers: "on",
              renderLineHighlight: "none",
              overviewRulerLanes: 0,
              hideCursorInOverviewRuler: true,
              scrollbar: { vertical: "visible", horizontal: "auto", verticalScrollbarSize: 10 },
              padding: { top: 8, bottom: 8 },
              domReadOnly: true,
            }}
          />
        ) : (
          <pre className="p-4 overflow-x-auto text-xs leading-relaxed text-foreground/90 bg-muted/10">
            <code>{current.sql}</code>
          </pre>
        )}
      </div>
    </div>
  );
}
