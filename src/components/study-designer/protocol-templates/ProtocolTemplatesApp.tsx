import { getStudyDesignerLabels } from "@/lib/i18n";
import { useCallback } from "react";
import { useLocation } from "@/hooks/use-location";
import { TooltipProvider } from "@/components/ui/tooltip";
import TemplateList from "./TemplateList";
import TemplateWorkspace from "./TemplateWorkspace";
import { readTemplateRoute } from "./template-url";

interface ProtocolTemplatesAppProps {
  locale: string;
}

/**
 * Island of the Templates page: the protocol templates as cards, or one of them open, laid out
 * as an open protocol (its sidebar is the template's own, edited in place).
 */
export default function ProtocolTemplatesApp({ locale }: ProtocolTemplatesAppProps) {
  const labels = getStudyDesignerLabels(locale);
  const t = useCallback((key: string) => labels[key] || key, [labels]);
  const route = readTemplateRoute(useLocation());
  return (
    <TooltipProvider delayDuration={300}>
      {route.templateId ? <TemplateWorkspace key={route.templateId} templateId={route.templateId} pageId={route.pageId} t={t} locale={locale} /> : <TemplateList t={t} locale={locale} />}
    </TooltipProvider>
  );
}
