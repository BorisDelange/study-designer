import { getStudyDesignerLabels } from "@/lib/i18n";
import { useCallback } from "react";
import { PageContainer, PageHeader } from "@/components/ui/page-header";
import { ServerModeNotice } from "@/components/ui/server-mode-notice";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUrlTab } from "@/hooks/use-url-tab";
import BadgeCategoriesPanel from "./BadgeCategoriesPanel";
import ProtocolStatusesPanel from "./ProtocolStatusesPanel";
import MemberFunctionsPanel from "./MemberFunctionsPanel";
import OrganizationPanel from "./OrganizationPanel";
import ResetPanel from "./ResetPanel";
import UsersPanel from "./UsersPanel";
import RolesPanel from "./RolesPanel";
import ActivityPanel from "./ActivityPanel";
import { isServerMode } from "@/lib/deployment";
import { useSession } from "@/hooks/use-session";
import { localeBase } from "@/lib/study-designer/routes";

const TABS = ["badges", "statuses", "functions", "reset", "organization", "users", "roles", "activity"] as const;
type SettingsTab = (typeof TABS)[number];

interface SettingsAppProps {
  locale: string;
}

/**
 * Island of the Settings page, in the sidebar's bottom entry. It needs no protocol, so it
 * stands outside the app's provider. Two groups of tabs, as Linkr's: Study Designer's own
 * settings, then its accounts (its organisation; users, roles and, for the admin, the activity
 * log in server mode, said not to be here in the client mode).
 */
export default function SettingsApp({ locale }: SettingsAppProps) {
  const labels = getStudyDesignerLabels(locale);
  const t = useCallback((key: string) => labels[key] || key, [labels]);
  const [tab, setTab] = useUrlTab<SettingsTab>({ key: "settings", tabs: TABS, defaultTab: "badges" });
  const prefix = localeBase(locale);
  const server = isServerMode();
  const admin = useSession()?.user.role === "admin";
  const serverOnly = <ServerModeNotice title={t("sd.server.requiresTitle")} lines={[t("sd.server.requiresLine1"), t("sd.server.requiresLine2")]} />;

  return (
    <PageContainer width="4xl">
      <PageHeader title={t("sd.settings.title")} description={t("sd.settings.description")} />
      <Tabs value={tab} onValueChange={(v) => setTab(v as SettingsTab)} className="mt-6">
        <div className="flex flex-wrap items-end justify-center gap-x-6 gap-y-3">
          <div className="flex flex-col items-center gap-1">
            <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{t("sd.settings.groupApp")}</span>
            <TabsList>
              <TabsTrigger value="badges" className="px-3">
                {t("sd.settings.tab.badges")}
              </TabsTrigger>
              <TabsTrigger value="statuses" className="px-3">
                {t("sd.settings.tab.statuses")}
              </TabsTrigger>
              <TabsTrigger value="functions" className="px-3">
                {t("sd.settings.tab.functions")}
              </TabsTrigger>
              <TabsTrigger value="reset" className="px-3">
                {t("sd.settings.tab.reset")}
              </TabsTrigger>
            </TabsList>
          </div>
          <div className="flex flex-col items-center gap-1">
            <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{t("sd.settings.groupAccounts")}</span>
            <TabsList>
              <TabsTrigger value="organization" className="px-3">
                {t("sd.settings.tab.organization")}
              </TabsTrigger>
              <TabsTrigger value="users" className="px-3">
                {t("sd.settings.tab.users")}
              </TabsTrigger>
              <TabsTrigger value="roles" className="px-3">
                {t("sd.settings.tab.roles")}
              </TabsTrigger>
              {server && admin && (
                <TabsTrigger value="activity" className="px-3">
                  {t("sd.settings.tab.activity")}
                </TabsTrigger>
              )}
            </TabsList>
          </div>
        </div>
        <TabsContent value="badges">
          <BadgeCategoriesPanel t={t} locale={locale} />
        </TabsContent>
        <TabsContent value="statuses">
          <ProtocolStatusesPanel t={t} locale={locale} />
        </TabsContent>
        <TabsContent value="functions">{server ? <MemberFunctionsPanel t={t} locale={locale} /> : serverOnly}</TabsContent>
        <TabsContent value="reset">
          <ResetPanel t={t} locale={locale} versioningHref={`${prefix}/versioning`} />
        </TabsContent>
        <TabsContent value="organization">
          <OrganizationPanel t={t} locale={locale} />
        </TabsContent>
        <TabsContent value="users">{server ? <UsersPanel t={t} locale={locale} /> : serverOnly}</TabsContent>
        <TabsContent value="roles">{server ? <RolesPanel t={t} locale={locale} /> : serverOnly}</TabsContent>
        <TabsContent value="activity">{server && admin ? <ActivityPanel t={t} locale={locale} /> : serverOnly}</TabsContent>
      </Tabs>
    </PageContainer>
  );
}
