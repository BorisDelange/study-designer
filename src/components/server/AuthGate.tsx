import { useEffect, useState, type FormEvent } from "react";
import { Loader2, ServerCrash } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RequiredMark } from "@/components/ui/required-mark";
import { PasswordInput } from "@/components/ui/password-input";
import { LinkrLogo } from "@/components/ui/linkr-logo";
import { ApiError, apiJson, apiRoot, currentSession, SESSION_CHANGED_EVENT, storeSession, type Session } from "@/lib/api/client";
import { isServerMode } from "@/lib/deployment";
import { uiLabel } from "@/lib/ui-labels";
import { serverErrorMessage } from "@/lib/api/errors";
import { SetupWizard, type SetupStatus } from "./SetupWizard";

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
  // A session kept from an earlier page opens this one at once: the account is checked behind it,
  // and only a refusal brings the gate back. Covering each page until the server answers made every
  // change of page blink (the site is one page per address, each loaded anew).
  const [gate, setGate] = useState<Gate>(() => (currentSession() ? { kind: "open" } : { kind: "checking" }));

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

  /** The kept session's account, read again: its role may have changed since. */
  const verify = async () => {
    try {
      const user = await apiJson<Session["user"]>("/auth/me");
      const session = currentSession();
      if (session) storeSession({ ...session, user });
    } catch (err) {
      if (err instanceof ApiError && err.status === 0) setGate({ kind: "unreachable" });
      // A session that has ended is dropped by the client, which brings the gate back (below).
      else if (currentSession()) void check();
    }
  };

  useEffect(() => {
    if (currentSession()) void verify();
    else void check();
    // Signed out, or the session ended: the sign-in again.
    const onChange = () => {
      if (!currentSession()) void check();
    };
    window.addEventListener(SESSION_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(SESSION_CHANGED_EVENT, onChange);
  }, []);

  if (gate.kind === "open") return null;
  return (
    <div className="fixed inset-0 z-[60] flex justify-center overflow-y-auto bg-background p-4">
      <div className="my-auto flex w-full justify-center py-8">
        {gate.kind === "checking" && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 size={14} className="animate-spin" />
            {t("sd.server.connecting")}
          </p>
        )}
        {gate.kind === "unreachable" && (
          <Card className="w-full max-w-sm gap-4 p-6 text-center">
            <ServerCrash size={32} className="mx-auto text-destructive" />
            <h1 className="text-lg font-semibold">{t("sd.server.unreachableTitle")}</h1>
            <p className="text-sm text-muted-foreground">{t("sd.server.unreachableLine")}</p>
            <p className="font-mono text-[11px] break-all text-muted-foreground">{apiRoot()}</p>
            <Button onClick={() => void check()}>{t("sd.server.retry")}</Button>
          </Card>
        )}
        {gate.kind === "login" && <LoginForm t={t} onDone={() => setGate({ kind: "open" })} />}
        {gate.kind === "setup" && <SetupWizard status={gate.status} onDone={() => setGate({ kind: "open" })} />}
      </div>
    </div>
  );
}

type T = (key: string) => string;

/** The sign-in, Linkr's `LoginPage` card. */
function LoginForm({ t, onDone }: { t: T; onDone: () => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!username || !password) return;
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
    <Card className="w-full max-w-sm gap-0 p-6">
      <div className="mb-6 flex flex-col items-center gap-2 text-center">
        <LinkrLogo size={48} />
        <h1 className="text-2xl font-semibold">Study Designer</h1>
        <p className="text-sm text-muted-foreground">{t("sd.login.subtitle")}</p>
      </div>
      <form className="space-y-4" onSubmit={submit}>
        <div className="space-y-1.5">
          <Label htmlFor="sd-login-user">
            {t("sd.server.username")}
            <RequiredMark />
          </Label>
          <Input id="sd-login-user" autoComplete="username" autoFocus value={username} onChange={(e) => setUsername(e.target.value)} aria-required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="sd-login-password">
            {t("sd.server.password")}
            <RequiredMark />
          </Label>
          <PasswordInput id="sd-login-password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} aria-required />
        </div>
        {error && (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={busy || !username || !password}>
          {busy && <Loader2 size={16} className="animate-spin" />}
          {busy ? t("sd.login.signingIn") : t("sd.server.signIn")}
        </Button>
      </form>
    </Card>
  );
}
