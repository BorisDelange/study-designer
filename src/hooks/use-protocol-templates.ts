import { useEffect } from "react";
import { getStudyDesignerLabels } from "@/lib/i18n";
import { templateLibraryStore, WORD_MIGRATION_KEY, wordTemplatesAsTemplate, type LibraryTemplate } from "@/lib/study-designer/protocol-template-library";
import { wordFileStore } from "@/lib/study-designer/template-store";
import { DEFAULT_TEMPLATE } from "@/lib/study-designer/protocol-template";
import { defaultLibraryTemplates } from "@/lib/study-designer/default-content";
import { useStoredValue } from "./use-stored-value";

const NONE: LibraryTemplate[] = [];

let migration: Promise<void> | null = null;

/**
 * Once per browser: the Word templates of the library of before go into a template of their
 * own, *Default template (my exports)* (decided 2026-12-12). Their files stay where they are.
 * Data this browser kept before: the mark is in `localStorage`, nothing to move in server mode.
 */
export function moveWordTemplates(): Promise<void> {
  migration ??= (async () => {
    try {
      if (localStorage.getItem(WORD_MIGRATION_KEY)) return;
      // The files of the templates installed by default are no Word templates of before.
      const own = new Set([DEFAULT_TEMPLATE, ...defaultLibraryTemplates().map((e) => e.template)].flatMap((t) => (t.exports ?? []).map((e) => e.id)));
      const docx = (await wordFileStore.list()).filter((d) => !own.has(d.id));
      const name = { fr: getStudyDesignerLabels("fr")["sd.ptpl.myExports"], en: getStudyDesignerLabels("en")["sd.ptpl.myExports"] };
      const entry = wordTemplatesAsTemplate(docx, name);
      if (entry) await templateLibraryStore.write([...(await templateLibraryStore.read()), entry]);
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
 * in this tab and the others; never stored, the templates installed by default. `loaded` is false
 * until they are read. `save` replaces the whole library and rejects when the storage refuses.
 */
export function useProtocolTemplates(): { templates: LibraryTemplate[]; loaded: boolean; save: (list: LibraryTemplate[]) => Promise<void> } {
  const { value, save } = useStoredValue(templateLibraryStore);
  useEffect(() => {
    void moveWordTemplates();
  }, []);
  return { templates: value ?? NONE, loaded: value !== undefined, save };
}
