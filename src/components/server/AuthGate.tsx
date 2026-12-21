import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Loader2, LogIn, Server, ServerCrash } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { LinkrLogo } from "@/components/ui/linkr-logo";
import { ApiError, apiJson, apiRoot, currentSession, SESSION_CHANGED_EVENT, storeSession, type Session } from "@/lib/api/client";
import { isServerMode } from "@/lib/deployment";
import { uiLabel } from "@/lib/ui-labels";
import { serverErrorMessage } from "@/lib/api/errors";

interface SetupStatus {
  initialized: boolean;
  setupTokenRequired: boolean;
  trustedHeader: boolean;
  passwordMinLength: number;
}

type Gate = { kind: "checking" } | { kind: "unreachable" } | { kind: "setup"; status: SetupStatus } | { kind: "login"; status: SetupStatus } | { kind: "open" };

/**
 * The server mode's gate, over every page (BaseLayout): until a session exists it covers the page
 * with the first-run wizard (no account yet), the sign-in, or *Server unreachable*. The page's
 * islands mount beneath it and their reads wait for the session (`apiFetch`). Client-only, nothing.
 * Linkr's AuthGate pattern, written anew.
 */
export default function AuthGate() {
  if (!isServerMode()) return null;
  return <ServerGate />;
}

function ServerGate() {
  const t = uiLabel;
  const [gate, setGate] = useState<Gate>({ kind: "checking" });

  const check = async () => {
    setGate({ kind: "checking" });
    let status: SetupStatus;
    try {
      status = await apiJson<SetupStatus>("/setup/status", { anonymous: true });
    } catch {
      setGate({ kind: "unreachable" });
      return;
    }
    if (!status.initialized) return setGate({ kind: "setup", status });
    if (currentSession()) {
      try {
        const user = await apiJson<Session["user"]>("/auth/me");
        const session = currentSession();
        if (session) storeSession({ ...session, user });
        return setGate({ kind: "open" });
      } catch (err) {
        if (err instanceof ApiError && err.status === 0) return setGate({ kind: "unreachable" });
      }
    }
    if (status.trustedHeader) {
      try {
        storeSession(await apiJson<Session>("/auth/trusted", { method: "POST", anonymous: true }));
        return setGate({ kind: "open" });
      } catch {
        // No trusted sign-in for this request: the form.
      }
    }
    setGate({ kind: "login", status });
  };

  useEffect(() => {
    void check();
    // Signed out, or the session ended: the sign-in again.
    const onChange = () => {
      if (!currentSession()) void check();
    };
    window.addEventListener(SESSION_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(SESSION_CHANGED_EVENT, onChange);
  }, []);

  if (gate.kind === "open") return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-background p-4">
      <div className="w-full max-w-sm space-y-5 rounded-xl border bg-card p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <LinkrLogo size={24} />
          <span className="text-sm font-semibold">Study Designer</span>
        </div>
        {gate.kind === "checking" && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 size={14} className="animate-spin" />
            {t("sd.server.connecting")}
          </p>
        )}
        {gate.kind === "unreachable" && (
          <Panel icon={<ServerCrash size={16} className="text-destructive" />} title={t("sd.server.unreachableTitle")}>
            <p className="text-xs text-muted-foreground">{t("sd.server.unreachableLine")}</p>
            <p className="font-mono text-[11px] text-muted-foreground">{apiRoot()}</p>
            <Button size="sm" onClick={() => void check()}>
              {t("sd.server.retry")}
            </Button>
          </Panel>
        )}
        {gate.kind === "login" && <LoginForm t={t} onDone={() => setGate({ kind: "open" })} />}
        {gate.kind === "setup" && <SetupForm t={t} status={gate.status} onDone={() => setGate({ kind: "open" })} />}
      </div>
    </div>
  );
}

function Panel({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="space-y-3">
      <h1 className="flex items-center gap-2 text-base font-semibold">
        {icon}
        {title}
      </h1>
      {children}
    </div>
  );
}

type T = (key: string) => string;

function LoginForm({ t, onDone }: { t: T; onDone: () => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      storeSession(await apiJson<Session>("/auth/login", { method: "POST", anonymous: true, json: { username, password } }));
      onDone();
    } catch (err) {
      setError(serverErrorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Panel icon={<LogIn size={16} className="text-primary" />} title={t("sd.server.signIn")}>
      <form className="space-y-4" onSubmit={submit}>
        <div className="space-y-1.5">
          <Label htmlFor="sd-login-user">{t("sd.server.username")}</Label>
          <Input id="sd-login-user" autoComplete="username" autoFocus value={username} onChange={(e) => setUsername(e.target.value)} required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="sd-login-password">{t("sd.server.password")}</Label>
          <Input id="sd-login-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </div>
        {error && <p className="text-xs text-destructive" role="alert">{error}</p>}
        <Button type="submit" size="sm" className="w-full" disabled={busy || !username || !password}>
          {t("sd.server.signIn")}
        </Button>
      </form>
    </Panel>
  );
}

function SetupForm({ t, status, onDone }: { t: T; status: SetupStatus; onDone: () => void }) {
  const [form, setForm] = useState({ username: "admin", password: "", confirm: "", firstName: "", lastName: "", email: "", token: "" });
  const [examples, setExamples] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (form.password !== form.confirm) return setError(t("sd.server.passwordsDiffer"));
    setBusy(true);
    setError("");
    try {
      const session = await apiJson<Session>("/setup/initialize", {
        method: "POST",
        anonymous: true,
        json: { username: form.username, password: form.password, setup_token: form.token, profile: { firstName: form.firstName, lastName: form.lastName, email: form.email } },
      });
      // The example protocols, before the session opens the pages: they read them once there.
      if (examples) await installExamples(session);
      storeSession(session);
      onDone();
    } catch (err) {
      setError(serverErrorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };
  const field = (key: keyof typeof form, label: string, props: Record<string, unknown> = {}) => (
    <div className="space-y-1.5">
      <Label htmlFor={`sd-setup-${key}`}>{label}</Label>
      <Input id={`sd-setup-${key}`} value={form[key]} onChange={set(key)} {...props} />
    </div>
  );
  return (
    <Panel icon={<Server size={16} className="text-primary" />} title={t("sd.server.setupTitle")}>
      <p className="text-xs text-muted-foreground">{t("sd.server.setupLine")}</p>
      <form className="space-y-4" onSubmit={submit}>
        {status.setupTokenRequired && field("token", t("sd.server.setupToken"), { required: true, autoComplete: "off" })}
        {field("username", t("sd.server.username"), { required: true, autoComplete: "username" })}
        <div className="grid grid-cols-2 gap-3">
          {field("firstName", t("sd.profile.firstName"))}
          {field("lastName", t("sd.profile.lastName"))}
        </div>
        {field("email", t("sd.profile.email"), { type: "email" })}
        {field("password", t("sd.server.password"), { type: "password", required: true, autoComplete: "new-password", minLength: status.passwordMinLength })}
        {field("confirm", t("sd.server.passwordConfirm"), { type: "password", required: true, autoComplete: "new-password" })}
        <p className="text-[11px] text-muted-foreground">{t("sd.server.passwordRule").replace("{n}", String(status.passwordMinLength))}</p>
        <div className="flex items-center gap-2">
          <Checkbox id="sd-setup-examples" checked={examples} onCheckedChange={(v) => setExamples(v === true)} />
          <Label htmlFor="sd-setup-examples" className="text-xs font-normal">
            {t("sd.server.setupExamples")}
          </Label>
        </div>
        {error && <p className="text-xs text-destructive" role="alert">{error}</p>}
        <Button type="submit" size="sm" className="w-full" disabled={busy}>
          {t("sd.server.setupCreate")}
        </Button>
      </form>
    </Panel>
  );
}

/** The protocols a first visit of the client-only site installs, written to the new instance. */
async function installExamples(session: Session): Promise<void> {
  const [{ defaultProtocols, CURRENT_VERSION }] = await Promise.all([import("@/lib/study-designer/persistence")]);
  for (const p of defaultProtocols()) {
    await fetch(`${apiRoot()}/protocols/${encodeURIComponent(p.id)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ body: p, revision: null, format_version: CURRENT_VERSION }),
    }).catch(() => undefined);
  }
}
