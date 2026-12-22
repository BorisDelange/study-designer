import { ListPageToolbar } from "@/components/ui/list-page-toolbar";
import { useBadgeCategories } from "@/hooks/use-badge-categories";
import { badgeFilterOptions } from "@/lib/study-designer/badge-categories";
import { templateAuthors, type TemplateItem, type TemplateQuery } from "@/lib/study-designer/template-picking";

type T = (key: string) => string;

/**
 * The search, filters and sort above a list of templates (the Templates page, the new
 * protocol's picker), as the protocols' dashboard has them: the templates' badges, and who made
 * them (offered when the templates differ on it).
 */
export function TemplateListToolbar({ items, query, onChange, t, locale, className }: { items: readonly TemplateItem[]; query: TemplateQuery; onChange: (next: TemplateQuery) => void; t: T; locale: string; className?: string }) {
  const { categories } = useBadgeCategories();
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
          key: "badges",
          label: t("sd.badges.title"),
          options: badgeFilterOptions(
            items.map((i) => i.template),
            categories,
            locale,
            t("sd.badges.noCategory"),
          ),
          selected: query.badges,
          onChange: (badges) => onChange({ ...query, badges }),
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
