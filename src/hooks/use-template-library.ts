import { useCallback, useEffect, useState } from "react";
import { sortTemplates, type DocxTemplate } from "@/lib/study-designer/template-library";
import { deleteTemplate, listTemplates, saveTemplates } from "@/lib/study-designer/template-store";

/**
 * The user's Word templates, read from this browser's storage. `templates` is null
 * until the first read ends. Writes reload the list, so every screen shows what is stored.
 * A storage failure is kept in `failed` (and rethrown by writes) for the screen to report.
 * With `enabled` false nothing is read; each time it turns true the list is read again
 * (a dialog sees templates added in another tab since it last opened).
 */
export function useTemplateLibrary(enabled = true) {
  const [templates, setTemplates] = useState<DocxTemplate[] | null>(null);
  const [failed, setFailed] = useState(false);

  const reload = useCallback(async () => {
    try {
      setTemplates(sortTemplates(await listTemplates()));
    } catch (err) {
      console.error("Reading templates failed:", err);
      setFailed(true);
      setTemplates([]);
    }
  }, []);

  useEffect(() => {
    if (enabled) void reload();
  }, [enabled, reload]);

  const save = useCallback(
    async (list: DocxTemplate[]) => {
      await saveTemplates(list);
      await reload();
    },
    [reload],
  );

  const remove = useCallback(
    async (id: string) => {
      await deleteTemplate(id);
      await reload();
    },
    [reload],
  );

  return { templates, failed, save, remove };
}
