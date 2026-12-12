import { useCallback } from "react";
import CostReferencesPage from "./CostReferencesPage";

/** Island of the Cost references page. It needs no protocol, so it stands outside the app's provider. */
export default function CostReferencesApp({ labels, locale }: { labels: Record<string, string>; locale: string }) {
  const t = useCallback((key: string) => labels[key] || key, [labels]);
  return <CostReferencesPage t={t} locale={locale} />;
}
