import { ListPageToolbar } from "@/components/ui/list-page-toolbar";
import { DOCUMENT_KINDS, documentKinds, templateAuthors, type DocumentKind, type TemplateItem, type TemplateQuery } from "@/lib/study-designer/template-picking";

type T = (key: string) => string;

/**
 * The search, filters and sort above a list of templates (the Templates page, the new
 * protocol's picker), as the protocols' dashboard has them: the documents a template gives
 * and who made it, each offered when the templates differ on it.
 */
export function TemplateListToolbar({ items, query, onChange, t, locale, className }: { items: readonly TemplateItem[]; query: TemplateQuery; onChange: (next: TemplateQuery) => void; t: T; locale: string; className?: string }) {
  const held = new Set(items.flatMap(({ template }) => documentKinds(template)));
  const authors = templateAuthors(items, locale);
  return (
    <ListPageToolbar
      className={className}
      searchQuery={query.search}
      onSearchChange={(search) => onChange({ ...query, search })}
      searchPlaceholder={t("sd.ptpl.search")}
      labels={{ filters: t("sd.common.filters"), sortBy: t("sd.common.sortBy"), clear: t("sd.common.clear") }}
      filterGroups={[
        {
          key: "documents",
          label: t("sd.ptpl.filterDocuments"),
          options: DOCUMENT_KINDS.filter((k) => held.has(k)).map((k) => ({ value: k, label: t(`sd.ptpl.document.${k}`) })),
          selected: query.documents,
          onChange: (documents) => onChange({ ...query, documents: documents as DocumentKind[] }),
        },
        {
          key: "authors",
          label: t("sd.ptpl.filterAuthor"),
          options: authors.length > 1 ? authors.map((a) => ({ value: a, label: a })) : [],
          selected: query.authors,
          onChange: (authors) => onChange({ ...query, authors }),
        },
      ]}
      sort={{
        options: [
          { key: "name", label: t("sd.dashboard.sortName") },
          { key: "updated", label: t("sd.dashboard.sortUpdated") },
          { key: "created", label: t("sd.dashboard.sortCreated") },
        ],
        value: query.sort,
        onChange: (sort) => onChange({ ...query, sort: sort as TemplateQuery["sort"] }),
      }}
    />
  );
}
