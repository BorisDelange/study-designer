/**
 * The Study Designer server's REST API, as one user: every call carries that user's credentials,
 * so the server re-checks each permission and an agent never does more than its user may.
 *
 * Credentials: a personal API key (`sdk_…`, Profile → API keys), sent as a bearer token; or a
 * username and password, signed in once and refreshed when the session ends. Never logged, never
 * put in a URL.
 */

export interface Credentials {
  token?: string;
  username?: string;
  password?: string;
}

/** A refusal of the server, with its `code` (`revision_conflict`, `forbidden`…) and details. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly detail: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

/** The API root of an instance's address: its origin (and base), with or without `/api/v1`. */
export function apiRootOf(url: string): string {
  const trimmed = url.trim().replace(/\/+$/, "");
  if (!/^https?:\/\//i.test(trimmed)) throw new Error(`SD_API_URL must be an http(s) address, not "${url}".`);
  return trimmed.endsWith("/api/v1") ? trimmed : `${trimmed}/api/v1`;
}

type Query = Record<string, string | number | boolean | readonly string[] | undefined>;

export class SdApi {
  private access: string | null = null;
  private refreshToken: string | null = null;

  constructor(
    readonly root: string,
    private readonly credentials: Credentials,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {
    if (!credentials.token && !(credentials.username && credentials.password)) {
      throw new Error("Study Designer credentials are missing: set SD_TOKEN (an sdk_… API key), or SD_USERNAME and SD_PASSWORD.");
    }
  }

  get<T>(path: string, query?: Query): Promise<T> {
    return this.request<T>("GET", path, undefined, query);
  }

  put<T>(path: string, body: unknown): Promise<T> {
    return this.request<T>("PUT", path, body);
  }

  async request<T>(method: string, path: string, body?: unknown, query?: Query): Promise<T> {
    let res = await this.send(method, path, body, query);
    if (res.status === 401 && !this.credentials.token) {
      // A session that ended: refresh it, else sign in again, once.
      this.access = null;
      res = await this.send(method, path, body, query);
    }
    return this.read<T>(res);
  }

  private url(path: string, query?: Query): string {
    const url = new URL(`${this.root}${path}`);
    for (const [key, value] of Object.entries(query ?? {})) {
      if (value === undefined || value === "") continue;
      if (Array.isArray(value)) for (const v of value) url.searchParams.append(key, v);
      else url.searchParams.set(key, String(value));
    }
    return url.toString();
  }

  private async send(method: string, path: string, body: unknown, query?: Query): Promise<Response> {
    const headers: Record<string, string> = { Authorization: `Bearer ${await this.bearer()}`, "X-SD-Client": "mcp", Accept: "application/json" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    return this.fetchImpl(this.url(path, query), { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  }

  private async bearer(): Promise<string> {
    if (this.credentials.token) return this.credentials.token;
    if (this.access) return this.access;
    if (this.refreshToken) {
      const res = await this.fetchImpl(this.url("/auth/refresh"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: this.refreshToken }) });
      if (res.ok) return this.keep(await res.json());
      this.refreshToken = null;
    }
    const res = await this.fetchImpl(this.url("/auth/login"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: this.credentials.username, password: this.credentials.password }),
    });
    if (!res.ok) await this.read(res);
    return this.keep(await res.json());
  }

  private keep(session: { access_token: string; refresh_token: string }): string {
    this.access = session.access_token;
    this.refreshToken = session.refresh_token;
    return session.access_token;
  }

  private async read<T>(res: Response): Promise<T> {
    if (res.status === 204) return undefined as T;
    const text = await res.text();
    let parsed: unknown = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      // Not JSON: a proxy's page.
    }
    if (res.ok) return parsed as T;
    const detail = (parsed as { detail?: unknown } | null)?.detail;
    if (detail && typeof detail === "object" && !Array.isArray(detail)) {
      const d = detail as Record<string, unknown>;
      throw new ApiError(res.status, String(d.code ?? "error"), String(d.message ?? `HTTP ${res.status}`), d);
    }
    const message = typeof detail === "string" ? detail : Array.isArray(detail) ? JSON.stringify(detail) : `HTTP ${res.status} ${res.statusText}`.trim();
    throw new ApiError(res.status, res.status === 401 ? "not_authenticated" : "error", message);
  }
}
