/**
 * The app sidebar's state, shared by the islands of a page (Astro bundles a module
 * once per page, so `AppSidebar` and the protocol app read the same store).
 *
 * - `width`: the sidebar's width in px, remembered across pages and sessions.
 *   Narrower than `SIDEBAR_COLLAPSE_BELOW`, the sidebar is the icon rail.
 * - `mode`: `app` lists the site's pages; `project` gives the sidebar to the open
 *   protocol, whose app renders its sections into the sidebar's slot.
 * - `ready`: the sidebar island has hydrated, so its slot can take a portal without
 *   upsetting hydration.
 */
export const SIDEBAR_WIDTH_KEY = "linkr-sd-sidebar-width";
export const SIDEBAR_ICON_WIDTH = 52;
export const SIDEBAR_DEFAULT_WIDTH = 272;
export const SIDEBAR_MAX_WIDTH = 440;
export const SIDEBAR_COLLAPSE_BELOW = 180;
/** The element of the sidebar the protocol app renders its navigation into. */
export const SIDEBAR_SLOT_ID = "sd-sidebar-slot";
/** The element of the header the protocol app renders its breadcrumb and actions into. */
export const HEADER_SLOT_ID = "sd-header-slot";

export interface AppSidebarState {
  width: number;
  mode: "app" | "project";
  ready: boolean;
}

const SERVER_STATE: AppSidebarState = { width: SIDEBAR_DEFAULT_WIDTH, mode: "app", ready: false };
let state: AppSidebarState = SERVER_STATE;
const listeners = new Set<() => void>();

export function clampSidebarWidth(width: number): number {
  return Math.max(SIDEBAR_ICON_WIDTH, Math.min(SIDEBAR_MAX_WIDTH, Math.round(width)));
}

/** The stored width, or null when there is none (or it cannot be read). */
export function parseStoredWidth(raw: string | null): number | null {
  if (raw === null || raw.trim() === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? clampSidebarWidth(n) : null;
}

export function isRail(width: number): boolean {
  return width < SIDEBAR_COLLAPSE_BELOW;
}

export function getSidebarState(): AppSidebarState {
  return state;
}

export function getServerSidebarState(): AppSidebarState {
  return SERVER_STATE;
}

export function subscribeSidebar(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setSidebarState(patch: Partial<AppSidebarState>): void {
  const next = { ...state, ...patch };
  if (next.width === state.width && next.mode === state.mode && next.ready === state.ready) return;
  state = next;
  if (typeof document !== "undefined") {
    // The width lives in a CSS variable too, set before paint by BaseLayout's script,
    // so a page opens at the remembered width without a jump.
    document.documentElement.style.setProperty("--sd-sidebar-w", `${state.width}px`);
  }
  listeners.forEach((l) => l());
}

export function persistSidebarWidth(width: number): void {
  try {
    localStorage.setItem(SIDEBAR_WIDTH_KEY, String(width));
  } catch {
    /* private window: not remembered */
  }
}

export function loadSidebarWidth(): number {
  try {
    return parseStoredWidth(localStorage.getItem(SIDEBAR_WIDTH_KEY)) ?? SIDEBAR_DEFAULT_WIDTH;
  } catch {
    return SIDEBAR_DEFAULT_WIDTH;
  }
}
