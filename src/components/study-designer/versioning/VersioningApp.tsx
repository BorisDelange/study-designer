import { getStudyDesignerLabels } from "@/lib/i18n";
import { useCallback } from "react";
import VersioningPage from "./VersioningPage";

interface VersioningAppProps {
  locale: string;
}

/** Island of the versioning page. It reads every kind from storage itself, so it stands outside the app's provider. */
export default function VersioningApp({ locale }: VersioningAppProps) {
  const labels = getStudyDesignerLabels(locale);
  const t = useCallback((key: string) => labels[key] || key, [labels]);
  return <VersioningPage t={t} locale={locale} />;
}
