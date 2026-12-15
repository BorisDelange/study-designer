import { useCallback, useEffect, useState, type ComponentType } from "react";
import { loadMonacoEditor } from "../sql/load-monaco";
import { linkrDark, linkrLight } from "../sql/monaco-themes";
import { useIsDark } from "@/hooks/use-is-dark";
import { TEXTAREA_CLASS } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

interface CodeEditorProps {
  value: string;
  onChange: (value: string) => void;
  /** Its accessible name. */
  label: string;
  readOnly?: boolean;
  className?: string;
  /** Monaco's language, for its highlighting (`html`, `css`, `markdown`…); plain text when unset. */
  language?: string;
  /** The Monaco editor once mounted: to insert at the cursor. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onMount?: (editor: any) => void;
  /** No border nor rounding: the editor fills a pane of its own. */
  bare?: boolean;
}

/**
 * A text to edit as code (a template as JSON, an export's HTML or Markdown): the Scripts
 * page's Monaco editor, fetched from the site's own bundle on first use. Until it is there,
 * a plain text area holds the text.
 */
export function CodeEditor({ value, onChange, label, readOnly, className, language = "plaintext", onMount, bare }: CodeEditorProps) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [Editor, setEditor] = useState<ComponentType<any> | null>(null);
  const isDark = useIsDark();
  useEffect(() => {
    let alive = true;
    loadMonacoEditor()
      .then((E) => alive && setEditor(() => E))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const beforeMount = useCallback((monaco: any) => {
    monaco.editor.defineTheme("linkr-dark", linkrDark);
    monaco.editor.defineTheme("linkr-light", linkrLight);
  }, []);

  if (!Editor) {
    return <textarea aria-label={label} value={value} readOnly={readOnly} onChange={(e) => onChange(e.target.value)} className={cn(TEXTAREA_CLASS, "font-mono text-xs", className)} />;
  }
  return (
    <div className={cn("overflow-hidden", !bare && "rounded-md border border-input", className)} aria-label={label} role="group">
      <Editor
        height="100%"
        language={language}
        onMount={onMount}
        value={value}
        onChange={(v: string | undefined) => v !== undefined && onChange(v)}
        theme={isDark ? "linkr-dark" : "linkr-light"}
        beforeMount={beforeMount}
        // As the Scripts page's editor: line numbers, the current line marked, no overview ruler.
        options={{
          readOnly,
          minimap: { enabled: false },
          scrollBeyondLastLine: false,
          fontSize: 12,
          wordWrap: "on",
          tabSize: 2,
          lineNumbers: "on",
          renderLineHighlight: readOnly ? "none" : "line",
          overviewRulerLanes: 0,
          hideCursorInOverviewRuler: true,
          scrollbar: { vertical: "visible", horizontal: "auto", verticalScrollbarSize: 10 },
          padding: { top: 8, bottom: 8 },
        }}
      />
    </div>
  );
}
