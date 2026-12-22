import NavbarMobile from "@/components/layout/NavbarMobile";
import HeaderActions from "@/components/layout/HeaderActions";
import type { AppNavItem, AppNavKey } from "@/components/layout/AppSidebar";
import { HEADER_SLOT_ID } from "@/lib/app-sidebar-store";
import { getStudyDesignerLabels } from "@/lib/i18n";
import { localeBase } from "@/lib/study-designer/routes";

const DOCS_HREF = "https://linkr.interhop.org/resources/#theme/sdTutorials";

interface Props {
  locale: string;
  /** The page's name, at the left as in Linkr's header. */
  title: string;
  /** The site's pages, for the menu that stands in for the sidebar on small screens. */
  mobileItems: AppNavItem[];
  active: AppNavKey | null;
}

/**
 * Linkr's header (Header.tsx): 48px, the page's name at the left, Docs, About, language,
 * theme and the user menu at the right. Inside a protocol or a template, the page renders its
 * breadcrumb and actions into the slot, which hides the page name (global.css).
 */
export default function AppHeader({ locale, title, mobileItems, active }: Props) {
  const l = getStudyDesignerLabels(locale);
  const prefix = localeBase(locale);
  const labels = {
    docs: l["sd.header.docs"],
    docsShort: l["sd.header.docsShort"],
    about: l["sd.nav.about"],
    switchLanguage: l["sd.header.switchLanguage"],
    toggleTheme: l["sd.header.toggleTheme"],
    userMenu: l["sd.header.userMenu"],
    noProfile: l["sd.header.noProfile"],
    profile: l["sd.profile.title"],
  };
  return (
    <header className="relative flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border bg-background px-4">
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <NavbarMobile items={mobileItems} active={active} label={l["sd.nav.menu"]} />
        <span data-header-title className="truncate text-[13px] font-medium text-foreground">
          {title}
        </span>
        <div id={HEADER_SLOT_ID} className="flex min-w-0 flex-1 items-center gap-2.5" />
      </div>
      <div className="flex shrink-0 items-center">
        <HeaderActions
          locale={locale}
          docsHref={DOCS_HREF}
          aboutHref={`${prefix}/about`}
          aboutActive={active === "about"}
          profileHref={`${prefix}/profile`}
          labels={labels}
        />
      </div>
    </header>
  );
}
