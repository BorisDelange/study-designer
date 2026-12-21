import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { getStudyDesignerLabels } from "@/lib/i18n";
import {
  loadTemplateLibrary,
  templateLibraryOf,
  PROTOCOL_TEMPLATES_CHANGED_EVENT,
  PROTOCOL_TEMPLATES_KEY,
  saveTemplateLibrary,
  WORD_MIGRATION_KEY,
  wordTemplatesAsTemplate,
  type LibraryTemplate,
} from "@/lib/study-designer/protocol-template-library";
import { listTemplates } from "@/lib/study-designer/template-store";
import { DEFAULT_TEMPLATE } from "@/lib/study-designer/protocol-template";
import { defaultLibraryTemplates } from "@/lib/study-designer/default-content";

function subscribe(onChange: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === PROTOCOL_TEMPLATES_KEY) onChange();
  };
  window.addEventListener(PROTOCOL_TEMPLATES_CHANGED_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(PROTOCOL_TEMPLATES_CHANGED_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

/** The snapshot of a library never stored: the templates installed by default stand for it. */
const ABSENT = "\u0000absent";
const read = () => {
  try {
    return localStorage.getItem(PROTOCOL_TEMPLATES_KEY) ?? ABSENT;
  } catch {
    return "";
  }
};
const readOnServer = (): string | null => null;

let migration: Promise<void> | null = null;

/**
 * Once per browser: the Word templates of the library of before go into a template of their
 * own, *Default template (my exports)* (decided 2026-12-12). Their files stay where they are.
 */
export function moveWordTemplates(): Promise<void> {
  migration ??= (async () => {
    try {
      if (localStorage.getItem(WORD_MIGRATION_KEY)) return;
      // The files of the templates installed by default are no Word templates of before.
      const own = new Set([DEFAULT_TEMPLATE, ...defaultLibraryTemplates().map((e) => e.template)].flatMap((t) => (t.exports ?? []).map((e) => e.id)));
      const docx = (await listTemplates()).filter((d) => !own.has(d.id));
      const name = { fr: getStudyDesignerLabels("fr")["sd.ptpl.myExports"], en: getStudyDesignerLabels("en")["sd.ptpl.myExports"] };
      const entry = wordTemplatesAsTemplate(docx, name);
      if (entry) saveTemplateLibrary([...loadTemplateLibrary(), entry]);
      localStorage.setItem(WORD_MIGRATION_KEY, new Date().toISOString());
    } catch (err) {
      // Not stored (private browsing): tried again on the next page.
      console.error("Moving the Word templates failed:", err);
      migration = null;
    }
  })();
  return migration;
}

/**
 * The user's protocol templates (the default one is not among them), following their changes
 * in this tab and the others. `loaded` is false until the browser's storage is read. `save`
 * replaces the whole library and throws when the browser refuses to store.
 */
export function useProtocolTemplates(): { templates: LibraryTemplate[]; loaded: boolean; save: (list: LibraryTemplate[]) => void } {
  const raw = useSyncExternalStore<string | null>(subscribe, read, readOnServer);
  // Never stored: the templates installed by default.
  const templates = useMemo(() => templateLibraryOf(raw === null ? "" : raw === ABSENT ? null : raw), [raw]);
  const save = useCallback((list: LibraryTemplate[]) => saveTemplateLibrary(list), []);
  useEffect(() => {
    void moveWordTemplates();
  }, []);
  return { templates, loaded: raw !== null, save };
}
