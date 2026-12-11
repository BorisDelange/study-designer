import { resolveByIdPrefix, shortenIdAmong } from "@/lib/short-id";
import type { SchemaPresetSaved } from "./types";

/**
 * The Data models page's addresses. The site is static, so a model's page is the
 * list page with the model in `?model=`, named by a short id as protocols are
 * (`routes.ts`):
 *
 *   /data-models                  the list (its tab in `?tab=`)
 *   /data-models?model=1a2b3c4d   a model's page
 */

function queryOf(location: string): URLSearchParams {
  return new URLSearchParams(location.includes("?") ? location.slice(location.indexOf("?")) : "");
}

/** The model a location (`/data-models?model=1a2b3c4d`) names; null for the list. */
export function modelParamOf(location: string): string | null {
  return queryOf(location).get("model") || null;
}

/** The address of a model's page. */
export function dataModelHref(pathname: string, model: SchemaPresetSaved, models: SchemaPresetSaved[]): string {
  const short = shortenIdAmong(model.id, models.map((m) => m.id));
  return `${pathname}?${new URLSearchParams({ model: short })}`;
}

/** The model a `?model=` param names, by its full id or a prefix of it; undefined when none or several. */
export function resolveDataModel(models: SchemaPresetSaved[], param: string | null): SchemaPresetSaved | undefined {
  return resolveByIdPrefix(models, param ?? undefined, (m) => m.id);
}
