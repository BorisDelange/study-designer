import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { CardGrid } from "@/components/ui/card-grid";
import { DialogShell } from "@/components/ui/dialog-shell";
import { EmptyState } from "@/components/ui/empty-state";
import { currentVersion, type LibraryTemplate } from "@/lib/study-designer/protocol-template-library";
import { EMPTY_TEMPLATE_QUERY, filterTemplates, preferredTemplateId, templateItems, type TemplateQuery } from "@/lib/study-designer/template-picking";
import { TemplateCard } from "./TemplateCard";
import { TemplateListToolbar } from "./TemplateListToolbar";

type T = (key: string) => string;

/**
 * The new protocol's choice of template: every template as a card, as the Templates page
 * shows them, with the same search, filters and sort. A click on a card picks it and closes.
 */
export function TemplatePickerDialog({
  open,
  onOpenChange,
  templates,
  value,
  onPick,
  t,
  locale,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  templates: readonly LibraryTemplate[];
  value: string;
  onPick: (id: string) => void;
  t: T;
  locale: string;
}) {
  const [query, setQuery] = useState<TemplateQuery>(EMPTY_TEMPLATE_QUERY);
  useEffect(() => {
    if (open) setQuery(EMPTY_TEMPLATE_QUERY);
  }, [open]);
  const items = templateItems(templates);
  const shown = filterTemplates(items, query, locale);
  const preferred = preferredTemplateId(templates);

  return (
    <DialogShell open={open} onOpenChange={onOpenChange} kind="workbench" title={t("sd.project.pickTemplate")} description={t("sd.project.pickTemplateDesc")} hideCancel>
      <TemplateListToolbar items={items} query={query} onChange={setQuery} t={t} locale={locale} />
      {shown.length === 0 ? (
        <EmptyState icon={Search} title={t("sd.ptpl.noMatch")} variant="filtered" />
      ) : (
        <CardGrid className="mt-4 pb-1">
          {shown.map(({ entry, template }) => (
            <TemplateCard
              key={template.id}
              template={entry ? currentVersion(entry) : template}
              locale={locale}
              t={t}
              preferred={template.id === preferred}
              selected={template.id === value}
              onOpen={() => {
                onPick(template.id);
                onOpenChange(false);
              }}
            />
          ))}
        </CardGrid>
      )}
    </DialogShell>
  );
}
