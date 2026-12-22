/**
 * The server's API, for a build in server mode (`isServerMode()`, `PUBLIC_API_URL`): its address,
 * the session, and `apiFetch`, which signs each request and renews the session once when it has
 * expired. Linkr's `api-client.ts` pattern, written anew (Linkr's app is AGPL).
 *
 * The session (its tokens and the account) is kept in `localStorage` (`linkr-sd-session`), sent as
 * `Authorization: Bearer`: no cookie, so no CSRF (dual-mode-plan.md, §5, question 8). A request
 * made before a session exists waits for one: the islands of a page start reading their data as
 * soon as they mount, while the auth gate (`AuthGate`) asks to sign in.
 */

export const SESSION_KEY = "linkr-sd-session";
/** Sent on `window` when the session starts, ends or its account changes. */
export const SESSION_CHANGED_EVENT = "study-designer:session-changed";

export interface SessionUser {
  id: number;
  username: string;
  /** The id of one of the instance's roles (`GET /roles`): `admin`, `editor`… or one the admin added. */
  role: string;
  /** What the role allows (`api/app/permissions.py`). */
  permissions?: string[];
  active: boolean;
  profile: Record<string, string>;
  displayName: string;
  hasPassword: boolean;
  createdAt: string | null;
}

export interface Session {
  access_token: string;
  refresh_token: string;
  user: SessionUser;
}

/** A refusal of the API: its status and the `code` the page translates (`sd.server.error.<code>`). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly detail: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** The API's root: `PUBLIC_API_URL` `/` is the site's own origin, under the site's base. */
export function apiRoot(url = import.meta.env?.PUBLIC_API_URL as string | undefined, base = import.meta.env?.BASE_URL as string | undefined): string {
  const raw = (url ?? "").trim();
  const root = raw === "/" || raw === "" ? (base ?? "/") : raw;
  return `${root.replace(/\/+$/, "")}/api/v1`;
}

export function readSession(): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === "object" && typeof (parsed as Session).access_token === "string" && typeof (parsed as Session).refresh_token === "string") return parsed as Session;
  } catch {
    // Unreadable: no session.
  }
  return null;
}

let waiting: (() => void)[] = [];

/** The id of the style that hides what the account may not open (`permissionsCss`). */
export const PERMISSIONS_STYLE_ID = "sd-permissions";

/**
 * The CSS that hides each element marked `data-sd-needs="<permission>"` the account lacks; every
 * one of them without an account. BaseLayout writes it before the first paint from the kept session
 * (the same rule, inline), so a link of the sidebar neither appears late nor shows a moment for a
 * role without it; each change of session writes it again.
 */
export function permissionsCss(permissions: readonly string[] | null | undefined): string {
  const kept = (permissions ?? []).filter((p) => /^[a-z:-]+$/.test(p));
  return `[data-sd-needs]${kept.map((p) => `:not([data-sd-needs="${p}"])`).join("")}{display:none!important}`;
}

function showPermissions(session: Session | null): void {
  if (typeof document === "undefined") return;
  let style = document.getElementById(PERMISSIONS_STYLE_ID);
  if (!style) {
    style = document.createElement("style");
    style.id = PERMISSIONS_STYLE_ID;
    document.head.appendChild(style);
  }
  style.textContent = permissionsCss(session?.user?.permissions);
}

export function storeSession(session: Session | null): void {
  try {
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    // Storage blocked: the session lasts as long as the page.
  }
  memory = session;
  showPermissions(session);
  if (session) {
    const ready = waiting;
    waiting = [];
    for (const go of ready) go();
  }
  if (typeof window !== "undefined") window.dispatchEvent(new Event(SESSION_CHANGED_EVENT));
}

let memory: Session | null | undefined;
export function currentSession(): Session | null {
  if (memory === undefined) memory = typeof window === "undefined" ? null : readSession();
  return memory;
}

/** Resolves once a session exists. */
export function sessionReady(): Promise<void> {
  if (currentSession()) return Promise.resolve();
  return new Promise((resolve) => waiting.push(resolve));
}

let renewing: Promise<boolean> | null = null;

/** Renews the session with its refresh token; false when it has ended (the gate asks to sign in again). */
function renew(): Promise<boolean> {
  renewing ??= (async () => {
    const session = currentSession();
    if (!session) return false;
    try {
      const res = await fetch(`${apiRoot()}/auth/refresh`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: session.refresh_token }) });
      if (!res.ok) {
        storeSession(null);
        return false;
      }
      storeSession((await res.json()) as Session);
      return true;
    } catch {
      return false;
    }
  })().finally(() => {
    renewing = null;
  });
  return renewing;
}

export interface ApiRequest extends Omit<RequestInit, "body"> {
  /** A value sent as JSON. */
  json?: unknown;
  body?: BodyInit;
  /** Sent without a session (the first run, signing in). */
  anonymous?: boolean;
}

async function refusalOf(res: Response): Promise<ApiError> {
  let detail: Record<string, unknown> = {};
  try {
    const body = (await res.json()) as { detail?: unknown };
    if (body.detail && typeof body.detail === "object" && !Array.isArray(body.detail)) detail = body.detail as Record<string, unknown>;
    else if (Array.isArray(body.detail)) detail = { code: "invalid_request", message: "The request is not valid.", errors: body.detail };
  } catch {
    // No JSON: the status says it.
  }
  return new ApiError(res.status, typeof detail.code === "string" ? detail.code : `http_${res.status}`, typeof detail.message === "string" ? detail.message : res.statusText, detail);
}

/** A request to the API; rejects with an `ApiError` (status 0, `unreachable`, when no answer came). */
export async function apiFetch(path: string, request: ApiRequest = {}): Promise<Response> {
  const { json, anonymous, headers, ...init } = request;
  if (!anonymous) await sessionReady();
  const send = () => {
    const h = new Headers(headers);
    const session = currentSession();
    if (!anonymous && session) h.set("Authorization", `Bearer ${session.access_token}`);
    if (json !== undefined) h.set("Content-Type", "application/json");
    return fetch(`${apiRoot()}${path}`, { ...init, headers: h, body: json !== undefined ? JSON.stringify(json) : init.body });
  };
  let res: Response;
  try {
    res = await send();
    if (res.status === 401 && !anonymous && (await renew())) res = await send();
  } catch {
    throw new ApiError(0, "unreachable", "The server could not be reached.");
  }
  if (!res.ok) throw await refusalOf(res);
  return res;
}

/** A request whose answer is JSON (nothing for a 204). */
export async function apiJson<T>(path: string, request: ApiRequest = {}): Promise<T> {
  const res = await apiFetch(path, request);
  return (res.status === 204 ? undefined : await res.json()) as T;
}

/** Ends the session here (its tokens forgotten). */
export function signOut(): void {
  storeSession(null);
}
