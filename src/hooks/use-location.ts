import { useSyncExternalStore } from "react";

/**
 * The address bar as React state, without a router. The app's state lives in its
 * reducer; the URL follows it (`StudyDesignerContext`'s route effects), and tabs read `?tab=` from here.
 * `navigate` is the only way the app changes the address, so every change notifies.
 */
const CHANGE = "study-designer:location";

function subscribe(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  window.addEventListener(CHANGE, onChange);
  return () => {
    window.removeEventListener("popstate", onChange);
    window.removeEventListener(CHANGE, onChange);
  };
}

const snapshot = () => window.location.pathname + window.location.search;

/** The current path and query, e.g. "/protocols/1a2b3c4d/general-info?tab=authors" ("" when rendered on the server). */
export function useLocation(): string {
  return useSyncExternalStore(subscribe, snapshot, () => "");
}

/** Change the address: `push` adds a Back step (a page change), `replace` does not (a tab). */
export function navigate(url: string, { replace = false }: { replace?: boolean } = {}) {
  if (url === snapshot()) return;
  if (replace) window.history.replaceState(window.history.state, "", url);
  else window.history.pushState(null, "", url);
  window.dispatchEvent(new Event(CHANGE));
}
