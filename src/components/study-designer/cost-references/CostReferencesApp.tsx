import { getStudyDesignerLabels } from "@/lib/i18n";
import { useCallback } from "react";
import CostReferencesPage from "./CostReferencesPage";

/** Island of the Cost references page. It needs no protocol, so it stands outside the app's provider. */
export default function CostReferencesApp({ locale }: { locale: string }) {
  const labels = getStudyDesignerLabels(locale);
  const t = useCallback((key: string) => labels[key] || key, [labels]);
  return <CostReferencesPage t={t} locale={locale} />;
}
