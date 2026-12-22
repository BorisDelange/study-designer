# One application, as Linkr: the pages changed in the browser

*Decided 2026-12-22, built on `dev`.*

## Why

Each page of the site was a document of its own (an Astro page, its islands): a click on the
sidebar reloaded the window, drew the sidebar, the header and the footer again, read every stored
value again and lost the scroll and what was open. Measured in an empty browser, the next page
showed in 0.1 s (the build) to 0.25 s (`npm run dev`), but the window went white between the two,
and with real data each page read it all again. Linkr is one application: only the page's part
changes, and what is loaded stays.

## What

- **One island, `AppShell`** (`components/app/AppShell.tsx`): the sidebar, the header, the footer
  and, in server mode, the sign-in, around the page the address names. The pages are the same
  components as before (`StudyDesignerApp`, `ProtocolTemplatesApp`…), each loaded when first
  opened (`React.lazy`, `components/app/page-registry.ts`), its chunk fetched as the pointer rests
  on a link to it.
- **No router library**: the site already writes its addresses through `navigate` and reads them
  through `useLocation` (`hooks/use-location.ts`). The page is a function of the address
  (`lib/app-pages.ts`, unit tested: a path to its page and language, a page to its path).
- **Links**: a click on a link of the site to a page of the same language changes the address in
  the browser (`goTo`, `lib/app-navigation.ts`); any other (another language, another site, a new
  tab, a download, a modifier key) is left to the browser. The language switch reloads, as each
  language is its own document (its labels, `<html lang>`).
- **Astro still builds one HTML file per address** (`/templates/`, `/en/templates/`…), each the
  same shell with its page's title and description, so that a link, a reload and the host need
  nothing new. The page's part is rendered in the browser only: the protocols, templates and the
  rest are read there anyway.
- **What a page left in place**: the protocol and template editors give the sidebar back to the
  site's pages when they close; the protocol's last change is saved when its page closes, as on
  `pagehide`; the Scripts editor's unsaved files ask before another page opens, as they ask before
  the window closes (`lib/leave-guard.ts`).
- **Prefetch** of the HTML on hover is dropped: a link no longer loads a document.

## Not changed

The stores, the server mode, the URLs of the protocols (`/protocols/<id>/<section>`, the 404 page
sending them to the app), the labels per page language.

## Steps

1. `lib/app-pages.ts` and its test; `lib/app-navigation.ts`, `lib/leave-guard.ts`.
2. `AppShell`, its header (`AppHeader`, was `Navbar.astro`), the About page and the not-found page
   in React; `BaseLayout.astro` renders the shell; each page names its page.
3. The pages' clean-up on close (sidebar mode, protocol save, Scripts guard); `CatalogBrowser`'s
   open through `goTo`.
4. The end-to-end journeys: `waitForIsland` waits for the page's mark (`data-sd-ready`); a journey
   that moves through the sidebar checks that the page did not reload.
5. Docs: architecture.md (*Page shell*), testing.md.
