import { getStudyDesignerLabels } from "@/lib/i18n";
import { useCallback } from "react";
import CatalogPage from "./CatalogPage";

/** Island of the Catalog page. It needs no protocol, so it stands outside the app's provider. */
export default function CatalogApp({ locale }: { locale: string }) {
  const labels = getStudyDesignerLabels(locale);
  const t = useCallback((key: string) => labels[key] || key, [labels]);
  return <CatalogPage t={t} locale={locale} />;
}
