import { useCallback, type ReactNode } from "react";
import { Info, RotateCcw, Tags } from "lucide-react";
import { PageContainer, PageHeader } from "@/components/ui/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUrlTab } from "@/hooks/use-url-tab";
import BadgeCategoriesPanel from "./BadgeCategoriesPanel";
import ResetPanel from "./ResetPanel";

const TABS = ["badges", "reset", "about"] as const;
type SettingsTab = (typeof TABS)[number];

interface SettingsAppProps {
  labels: Record<string, string>;
  locale: string;
  /** The About text, written in Astro for each language. */
  children?: ReactNode;
}

/**
 * Island of the Settings page, in the sidebar's bottom entry. It needs no protocol, so it
 * stands outside the app's provider. One tab per subject; the About text is one of them.
 */
export default function SettingsApp({ labels, locale, children }: SettingsAppProps) {
  const t = useCallback((key: string) => labels[key] || key, [labels]);
  const [tab, setTab] = useUrlTab<SettingsTab>({ key: "settings", tabs: TABS, defaultTab: "badges" });
  const prefix = locale === "en" ? "/en" : "";

  return (
    <PageContainer width="4xl">
      <PageHeader title={t("sd.settings.title")} description={t("sd.settings.description")} />
      <Tabs value={tab} onValueChange={(v) => setTab(v as SettingsTab)} className="mt-6">
        <TabsList>
          <TabsTrigger value="badges" className="gap-1.5 px-3">
            <Tags size={14} />
            {t("sd.settings.tab.badges")}
          </TabsTrigger>
          <TabsTrigger value="reset" className="gap-1.5 px-3">
            <RotateCcw size={14} />
            {t("sd.settings.tab.reset")}
          </TabsTrigger>
          <TabsTrigger value="about" className="gap-1.5 px-3">
            <Info size={14} />
            {t("sd.settings.tab.about")}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="badges">
          <BadgeCategoriesPanel t={t} locale={locale} />
        </TabsContent>
        <TabsContent value="reset">
          <ResetPanel t={t} versioningHref={`${prefix}/versioning`} />
        </TabsContent>
        {/* Kept in the page while hidden: it comes from the server, and is not rendered again. */}
        <TabsContent value="about" forceMount className="data-[state=inactive]:hidden">
          {children}
        </TabsContent>
      </Tabs>
    </PageContainer>
  );
}
