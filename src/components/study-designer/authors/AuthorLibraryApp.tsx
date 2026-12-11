import { useCallback } from "react";
import AuthorLibraryPage from "./AuthorLibraryPage";

interface AuthorLibraryAppProps {
  labels: Record<string, string>;
  locale: string;
}

/** Island of the authors page. It needs no protocol, so it stands outside the app's provider. */
export default function AuthorLibraryApp({ labels, locale }: AuthorLibraryAppProps) {
  const t = useCallback((key: string) => labels[key] || key, [labels]);
  return <AuthorLibraryPage t={t} locale={locale} />;
}
