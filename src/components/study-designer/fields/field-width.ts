import type { TemplateField } from "@/lib/study-designer/template-fields";

/**
 * The columns a field or block spans on a 12-column line (`sm:grid-cols-12`), from its width:
 * a quarter, a third, a half, the whole line (the default). Full width on a narrow screen.
 */
const SPANS = { quarter: "sm:col-span-3", third: "sm:col-span-4", half: "sm:col-span-6", full: "sm:col-span-12" } as const;

export function fieldSpan(field: Pick<TemplateField, "width">): string {
  return SPANS[field.width ?? "full"];
}

/** The line fields share: one column on a narrow screen, twelve from `sm`. */
export const FIELD_GRID = "grid grid-cols-1 sm:grid-cols-12";
