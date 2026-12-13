import type { ComponentType } from "react";
import monacoCssUrl from "monaco-editor/min/vs/editor/editor.main.css?url";

/**
 * The Monaco editor of the SQL viewers (Scripts page, SQL previews), the editor Linkr
 * uses, with Linkr's themes (`monaco-themes.ts`).
 *
 * `@monaco-editor/react` fetches Monaco from a CDN unless it is handed a copy: that
 * was a network call the user did not ask for, and where the CDN is blocked (an
 * extension, a hospital proxy, offline) the SQL showed without highlighting. Monaco
 * is taken from the site's own bundle instead: the editor core with its contributions
 * (find, folding, bracket matching…), SQL, and HTML, CSS and Markdown for the templates'
 * exports (their highlighting only: no language worker), and the editor worker.
 * It is fetched on first use only, once for every viewer.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type MonacoEditorComponent = ComponentType<any>;

let editorPromise: Promise<MonacoEditorComponent> | null = null;

export function loadMonacoEditor(): Promise<MonacoEditorComponent> {
  editorPromise ??= (async () => {
    const [react, monaco, worker] = await Promise.all([
      import("@monaco-editor/react"),
      import("monaco-editor/esm/vs/editor/edcore.main.js"),
      import("monaco-editor/esm/vs/editor/editor.worker.js?worker"),
      import("monaco-editor/esm/vs/basic-languages/sql/sql.contribution.js"),
      import("monaco-editor/esm/vs/basic-languages/html/html.contribution.js"),
      import("monaco-editor/esm/vs/basic-languages/css/css.contribution.js"),
      import("monaco-editor/esm/vs/basic-languages/markdown/markdown.contribution.js"),
      // The ESM modules' own CSS imports do not reach the built site: the prebuilt
      // stylesheet (codicon font inlined) instead, linked here so that only the pages
      // that open an editor load it.
      linkStylesheet(monacoCssUrl),
    ]);
    const EditorWorker = worker.default;
    (self as unknown as { MonacoEnvironment: unknown }).MonacoEnvironment = {
      getWorker: () => new EditorWorker(),
    };
    react.loader.config({ monaco });
    // Monaco rejects its pending work (word highlights, hovers) with a "Canceled" error when
    // the file it was for is closed or deleted: expected, and not worth an uncaught error.
    window.addEventListener("unhandledrejection", (event) => {
      const reason = event.reason as { name?: string; message?: string } | undefined;
      if (reason?.name === "Canceled" && reason.message === "Canceled") event.preventDefault();
    });
    return react.default as MonacoEditorComponent;
  })();
  editorPromise.catch(() => {
    editorPromise = null;
  });
  return editorPromise;
}

function linkStylesheet(href: string): Promise<void> {
  if (document.querySelector(`link[data-monaco-css]`)) return Promise.resolve();
  return new Promise((resolve) => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.dataset.monacoCss = "";
    // Resolve on error too: an editor without its stylesheet still shows the SQL.
    link.onload = link.onerror = () => resolve();
    document.head.appendChild(link);
  });
}
