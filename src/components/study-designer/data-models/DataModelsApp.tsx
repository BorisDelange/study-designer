import { useCallback } from "react";
import DataModelsPage from "./DataModelsPage";

interface DataModelsAppProps {
  labels: Record<string, string>;
  locale: string;
}

/** Island of the data models page. It needs no protocol, so it stands outside the app's provider. */
export default function DataModelsApp({ labels, locale }: DataModelsAppProps) {
  const t = useCallback((key: string) => labels[key] || key, [labels]);
  return <DataModelsPage t={t} locale={locale} />;
}
