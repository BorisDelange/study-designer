import { navigate } from "@/hooks/use-location";
import { pageOfPath } from "@/lib/app-pages";
import { mayLeavePage } from "@/lib/leave-guard";

/**
 * How an address of the site opens (docs/planning/single-page-app-plan.md): the browser loads it
 * (`"load"`), or the application shows it in place, as another page (`"page"`) or on the page
 * already shown (`"same"`, a protocol from the protocols' page).
 */
export function navigationKind(target: URL, current: URL): "load" | "page" | "same" {
  if (target.origin !== current.origin) return "load";
  const to = pageOfPath(target.pathname);
  const from = pageOfPath(current.pathname);
  // Each language is its own document (its labels, `<html lang>`), and an address that names no
  // page is the host's (a file, an old address that redirects).
  if (to.page === null || from.page === null || to.locale !== from.locale) return "load";
  return to.page === from.page ? "same" : "page";
}

/**
 * Opens an address of the site: in place when the application shows it, else as the browser
 * would. Another page asks first what the page holds unsaved (`leave-guard.ts`).
 */
export function goTo(href: string): void {
  const current = new URL(window.location.href);
  const target = new URL(href, current);
  const kind = navigationKind(target, current);
  if (kind === "load") {
    window.location.assign(target.href);
    return;
  }
  const url = target.pathname + target.search + target.hash;
  if (kind === "page") {
    if (!mayLeavePage()) return;
    navigate(url);
    return;
  }
  // The same page: it follows the address as on Back and Forward (the protocols' page listens
  // to `popstate` only).
  if (url === current.pathname + current.search + current.hash) return;
  window.history.pushState(null, "", url);
  window.dispatchEvent(new PopStateEvent("popstate", { state: null }));
}

/**
 * Whether a click on a link is the application's to handle: the main button, no modifier key
 * (a new tab or window), no other target, no download, nothing that handled it already.
 */
export function linkOfClick(event: MouseEvent): HTMLAnchorElement | null {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
  const anchor = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
  if (!anchor) return null;
  if ((anchor.target && anchor.target !== "_self") || anchor.hasAttribute("download") || anchor.hasAttribute("data-sd-reload")) return null;
  return anchor;
}
