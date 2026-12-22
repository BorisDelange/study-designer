import { Component, useEffect, useMemo, useReducer, useState, useSyncExternalStore, type ReactNode } from "react";
import AppSidebar, { type AppNavItem, type AppNavKey } from "@/components/layout/AppSidebar";
import StatusBar from "@/components/layout/StatusBar";
import AuthGate from "@/components/server/AuthGate";
import { Button } from "@/components/ui/button";
import { useLocation } from "@/hooks/use-location";
import { goTo, linkOfClick, navigationKind } from "@/lib/app-navigation";
import { isFullHeightPage, pageLabelKey, pageOfPath, pageTitle, type AppLocale, type AppPage } from "@/lib/app-pages";
import { getStudyDesignerLabels } from "@/lib/i18n";
import { localeBase } from "@/lib/study-designer/routes";
import { cn } from "@/lib/utils";
import AppHeader from "./AppHeader";
import { PAGE_COMPONENT_NAMES, loadPage, loadedPage, preloadPage } from "./page-registry";

interface Props {
  locale: AppLocale;
  /** The address the HTML file was built for: the page shown until the browser reads its own. */
  path: string;
}

const noSubscribe = () => () => {};

/**
 * The whole site as one application, as Linkr (docs/planning/single-page-app-plan.md): the sidebar,
 * the header and the footer stay; the page the address names changes in their middle. A link of
 * the site to a page of the same language opens it in place (`goTo`); the language switch, another
 * site, a new tab are the browser's.
 */
export default function AppShell({ locale, path }: Props) {
  const location = useLocation();
  // The page's part is the browser's: what it shows is read there (the protocols, the templates…).
  const mounted = useSyncExternalStore(noSubscribe, () => true, () => false);
  const pathname = location ? location.split("?")[0] : path;
  const { page } = pageOfPath(pathname);
  const l = getStudyDesignerLabels(locale);

  const { navItems, bottomItems } = useMemo(() => {
    const prefix = localeBase(locale);
    const items: AppNavItem[] = [
      { key: "summary", label: l["sd.nav.summary"], href: `${prefix}/summary` },
      { key: "protocols", label: l["sd.nav.protocols"], href: `${prefix}/` },
      { key: "statistics", label: l["sd.nav.statistics"], href: `${prefix}/statistics`, permission: "stats:read" },
      { key: "templates", label: l["sd.nav.templates"], href: `${prefix}/templates` },
      { key: "people", label: l["sd.nav.authors"], href: `${prefix}/people` },
      { key: "cost-references", label: l["sd.nav.costReferences"], href: `${prefix}/cost-references` },
      { key: "vocabularies", label: l["sd.nav.vocabularies"], href: `${prefix}/vocabularies` },
      { key: "data-models", label: l["sd.nav.dataModels"], href: `${prefix}/data-models` },
      { key: "catalog", label: l["sd.nav.catalog"], href: `${prefix}/catalog` },
      { key: "versioning", label: l["sd.nav.versioning"], href: `${prefix}/versioning` },
    ];
    return { navItems: items, bottomItems: [{ key: "settings", label: l["sd.nav.settings"], href: `${prefix}/settings` }] as AppNavItem[] };
  }, [locale, l]);

  // The sidebar entry the page belongs to (none for the profile and an unknown address).
  const active: AppNavKey | null = page === null || page === "profile" ? null : page;
  const title = active ? l[pageLabelKey(active)] : "";

  // A click on a link of the site opens its page in place; the pointer resting on one fetches its code.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const anchor = linkOfClick(event);
      if (!anchor) return;
      if (navigationKind(new URL(anchor.href), new URL(window.location.href)) === "load") return;
      event.preventDefault();
      goTo(anchor.href);
    };
    const onPointerOver = (event: PointerEvent) => {
      const anchor = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      const kind = navigationKind(new URL(anchor.href, window.location.href), new URL(window.location.href));
      const target = kind === "page" ? pageOfPath(new URL(anchor.href, window.location.href).pathname).page : null;
      if (target) preloadPage(target);
    };
    document.addEventListener("click", onClick);
    document.addEventListener("pointerover", onPointerOver);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("pointerover", onPointerOver);
    };
  }, []);

  useEffect(() => {
    if (mounted) document.title = pageTitle(page, l);
  }, [mounted, page, l]);

  return (
    <>
      {/* Server mode: the first run, the sign-in or "server unreachable", over the page until a session exists. */}
      {mounted && <AuthGate />}
      <AppSidebar
        homeHref={`${localeBase(locale)}/`}
        items={navItems}
        bottomItems={bottomItems}
        active={active}
        labels={{ menu: l["sd.nav.menu"], collapse: l["sd.sidebar.collapse"], expand: l["sd.sidebar.expand"] }}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <AppHeader locale={locale} title={title} mobileItems={[...navItems, ...bottomItems]} active={active} />
        {/* A new page starts at its top: its own scroll, not the last one's. */}
        <main
          key={page ?? "not-found"}
          data-sd-page={page ?? "not-found"}
          className={cn("flex min-h-0 flex-1 flex-col", isFullHeightPage(page) ? "overflow-hidden" : "overflow-y-auto")}
        >
          {mounted && (
            <PageBoundary locale={locale}>
              <PageView page={page} locale={locale} />
            </PageBoundary>
          )}
        </main>
        <StatusBar
          labels={{
            localMode: l["sd.footer.localMode"],
            localModeHint: l["sd.footer.localModeHint"],
            serverMode: l["sd.footer.serverMode"],
            serverModeHint: l["sd.footer.serverModeHint"],
            sourceCode: l["sd.footer.sourceCode"],
            sourceCodeHint: l["sd.footer.sourceCodeHint"],
            commitHint: l["sd.footer.commitHint"],
          }}
        />
      </div>
      {mounted && <span hidden data-sd-ready="AppShell" />}
    </>
  );
}

function PageView({ page, locale }: { page: AppPage | null; locale: AppLocale }) {
  const PageComponent = usePage(page);
  if (page === null) return <NotFound locale={locale} />;
  if (!PageComponent) return null;
  const content = (
    <>
      <PageComponent locale={locale} />
      {/* Shown with the page, once it is there: what the end-to-end journeys wait for. */}
      <span hidden data-sd-ready={PAGE_COMPONENT_NAMES[page]} />
    </>
  );
  // As each page was laid out in its own document: the two that fill the window in a column of
  // their height, the others straight in the page's scrolling part.
  return isFullHeightPage(page) ? <div className="flex h-full min-h-0 flex-col">{content}</div> : content;
}

/** The page's component: at once when its code is here, else once fetched; a failure goes to `PageBoundary`. */
function usePage(page: AppPage | null) {
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const [failure, setFailure] = useState<unknown>(null);
  const component = page ? loadedPage(page) : undefined;
  useEffect(() => {
    if (!page || component) return;
    let current = true;
    loadPage(page).then(
      () => current && rerender(),
      (error: unknown) => current && setFailure(error ?? new Error("The page's code did not load")),
    );
    return () => {
      current = false;
    };
  }, [page, component]);
  if (failure) throw failure;
  return component;
}

/** An address of the site that names no page (the host's 404 page). */
function NotFound({ locale }: { locale: AppLocale }) {
  const l = getStudyDesignerLabels(locale);
  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-4 py-24 text-center">
      <p className="text-sm font-medium text-muted-foreground">404</p>
      <h1 className="mt-2 text-2xl font-bold text-foreground">{l["sd.notFound.title"]}</h1>
      <a
        href={`${localeBase(locale)}/`}
        className="mt-8 rounded-md border px-4 py-2 text-sm font-medium text-foreground no-underline hover:bg-accent"
      >
        {l["sd.notFound.back"]}
      </a>
    </div>
  );
}

/**
 * A page that fails to load (its code gone after a new release, the network down) or to render
 * says so and offers to load the address again, rather than leaving the middle blank.
 */
class PageBoundary extends Component<{ locale: AppLocale; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error("The page failed:", error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const l = getStudyDesignerLabels(this.props.locale);
    return (
      <div role="alert" className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center gap-3 px-4 py-24 text-center">
        <p className="text-sm text-muted-foreground">{l["sd.app.pageFailed"]}</p>
        <Button variant="outline" size="sm" onClick={() => window.location.reload()}>
          {l["sd.app.reload"]}
        </Button>
      </div>
    );
  }
}
