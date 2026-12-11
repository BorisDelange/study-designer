import { useCallback } from "react";
import TemplateLibraryPage from "./TemplateLibraryPage";

interface TemplateLibraryAppProps {
  labels: Record<string, string>;
  locale: string;
}

/** Island of the templates page. It needs no protocol, so it stands outside the app's provider. */
export default function TemplateLibraryApp({ labels, locale }: TemplateLibraryAppProps) {
  const t = useCallback((key: string) => labels[key] || key, [labels]);
  return <TemplateLibraryPage t={t} locale={locale} />;
}
