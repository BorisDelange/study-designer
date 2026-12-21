import { getStudyDesignerLabels } from "@/lib/i18n";
import { useCallback } from "react";
import DataModelsPage from "./DataModelsPage";

interface DataModelsAppProps {
  locale: string;
}

/** Island of the data models page. It needs no protocol, so it stands outside the app's provider. */
export default function DataModelsApp({ locale }: DataModelsAppProps) {
  const labels = getStudyDesignerLabels(locale);
  const t = useCallback((key: string) => labels[key] || key, [labels]);
  return <DataModelsPage t={t} locale={locale} />;
}
