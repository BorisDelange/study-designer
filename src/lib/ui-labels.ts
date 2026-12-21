import { defaultLocale, getStudyDesignerLabels } from "@/lib/i18n";

/**
 * Labels for shared primitives copied from Linkr, which read them with
 * react-i18next's `t()`. Study Designer's labels live in `i18n.ts` and the app
 * context, which a primitive rendered outside the app (the footer) cannot reach,
 * so primitives read the page language from `<html lang>` instead, and the
 * labels the page carries. Only call this while rendering in the browser (an
 * open dialog), never during SSR.
 */
export function uiLabel(key: string): string {
  const lang = typeof document !== "undefined" ? document.documentElement.lang : defaultLocale;
  return getStudyDesignerLabels(lang)[key] ?? key;
}
