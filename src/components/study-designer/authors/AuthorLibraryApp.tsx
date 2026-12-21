import { getStudyDesignerLabels } from "@/lib/i18n";
import { useCallback } from "react";
import AuthorLibraryPage from "./AuthorLibraryPage";

interface AuthorLibraryAppProps {
  locale: string;
}

/** Island of the authors page. It needs no protocol, so it stands outside the app's provider. */
export default function AuthorLibraryApp({ locale }: AuthorLibraryAppProps) {
  const labels = getStudyDesignerLabels(locale);
  const t = useCallback((key: string) => labels[key] || key, [labels]);
  return <AuthorLibraryPage t={t} locale={locale} />;
}
