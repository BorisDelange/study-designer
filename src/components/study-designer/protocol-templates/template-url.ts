import { navigate } from "@/hooks/use-location";

/**
 * The Templates page's addresses (a static page: the open template and page are in the query).
 *
 *   /templates                       the list
 *   /templates?t=<id>                a template, on its Summary
 *   /templates?t=<id>&p=<page>       one of its pages
 */
export interface TemplateRoute {
  templateId: string | null;
  pageId: string;
}

export function readTemplateRoute(location: string): TemplateRoute {
  const query = location.includes("?") ? location.slice(location.indexOf("?")) : "";
  const params = new URLSearchParams(query);
  return { templateId: params.get("t"), pageId: params.get("p") || "summary" };
}

/** Goes to a template's page (`templateId` null: the list), keeping the page's path. */
export function goToTemplate(templateId: string | null, pageId = "summary", options: { replace?: boolean } = {}): void {
  const path = window.location.pathname;
  if (!templateId) return navigate(path, options);
  const params = new URLSearchParams({ t: templateId });
  if (pageId !== "summary") params.set("p", pageId);
  navigate(`${path}?${params.toString()}`, options);
}
