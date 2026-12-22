import { useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import { Check, ChevronLeft, ChevronRight, Database, Loader2, PackageOpen, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RequiredMark } from "@/components/ui/required-mark";
import { LinkrLogo } from "@/components/ui/linkr-logo";
import { ApiError, apiJson, apiRoot, storeSession, type Session } from "@/lib/api/client";
import { serverErrorMessage } from "@/lib/api/errors";
import { newPasswordReady, passwordRuleFromDetail, type PasswordRuleError } from "@/lib/password-policy";
import { uiLabel } from "@/lib/ui-labels";
import { cn } from "@/lib/utils";
import { NewPasswordFields } from "./NewPasswordFields";

export interface SetupStatus {
  initialized: boolean;
  setupTokenRequired: boolean;
  trustedHeader: boolean;
  passwordMinLength: number;
}

interface DbInfo {
  engine: string;
  location: string;
  dataDir: string;
}

/**
 * The first run, in Linkr's three steps (`SetupWizard` there, written anew): the database the
 * server runs on (read only), the administrator's account, then the default data (the example
 * protocols). The session the account opens is kept until the last step, so the pages beneath
 * read the instance once its protocols are in.
 */
export function SetupWizard({ status, onDone }: { status: SetupStatus; onDone: () => void }) {
  const t = uiLabel;
  const [step, setStep] = useState(1);
  const [session, setSession] = useState<Session | null>(null);

  return (
    <div className="w-full max-w-lg">
      <div className="mb-8 flex flex-col items-center gap-3 text-center">
        <LinkrLogo size={48} />
        <h1 className="text-2xl font-bold text-foreground">{t("sd.setup.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("sd.setup.subtitle")}</p>
      </div>
      <ol className="mb-6 flex items-center justify-center gap-2" aria-label={t("sd.setup.steps")}>
        {[1, 2, 3].map((n) => (
          <li key={n} className="flex items-center gap-2">
            {n > 1 && <span className="h-px w-8 bg-border" aria-hidden="true" />}
            <StepDot n={n} step={step} />
          </li>
        ))}
      </ol>
      {step === 1 && <DatabaseStep onNext={() => setStep(2)} />}
      {step === 2 && (
        <AdminStep
          status={status}
          onBack={() => setStep(1)}
          onCreated={(s) => {
            setSession(s);
            setStep(3);
          }}
        />
      )}
      {/* No way back: the account exists. */}
      {step === 3 && session && (
        <DefaultDataStep
          session={session}
          onDone={() => {
            storeSession(session);
            onDone();
          }}
        />
      )}
    </div>
  );
}

function StepDot({ n, step }: { n: number; step: number }) {
  const state = n === step ? "active" : n < step ? "done" : "todo";
  return (
    <span
      aria-current={state === "active" ? "step" : undefined}
      className={cn(
        "flex size-7 items-center justify-center rounded-full text-xs font-medium transition-colors",
        state === "active" && "bg-primary text-primary-foreground",
        state === "done" && "bg-green-600 text-white",
        state === "todo" && "bg-muted text-muted-foreground",
      )}
    >
      {n}
    </span>
  );
}

function StepCard({ icon, title, description, children }: { icon?: ReactNode; title: string; description: string; children: ReactNode }) {
  return (
    <Card className="gap-0 p-6">
      <h2 className="mb-1 flex items-center gap-2 text-sm font-medium text-foreground">
        {icon}
        {title}
      </h2>
      <p className="mb-4 text-justify text-xs text-muted-foreground">{description}</p>
      {children}
    </Card>
  );
}

const ENGINES: Record<string, string> = { sqlite: "SQLite", postgresql: "PostgreSQL" };

function DatabaseStep({ onNext }: { onNext: () => void }) {
  const t = uiLabel;
  const [info, setInfo] = useState<DbInfo | null>(null);
  useEffect(() => {
    apiJson<DbInfo>("/setup/db-info", { anonymous: true }).then(setInfo, () => setInfo(null));
  }, []);
  const rows: [string, string | undefined, boolean][] = [
    [t("sd.setup.dbEngine"), info ? (ENGINES[info.engine] ?? info.engine) : undefined, false],
    [t("sd.setup.dbLocation"), info?.location, true],
    [t("sd.setup.dataDir"), info?.dataDir, true],
  ];
  return (
    <StepCard icon={<Database size={16} className="text-primary" />} title={t("sd.setup.dbTitle")} description={t("sd.setup.dbDescription")}>
      <div className="space-y-4">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-md border bg-muted/40 p-4 text-sm">
          {rows.map(([label, value, mono]) => (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className={cn("break-all text-foreground", mono ? "font-mono text-xs" : "font-medium")}>{value ?? "…"}</dd>
            </div>
          ))}
        </dl>
        <p className="text-xs text-muted-foreground">{t("sd.setup.dbHint")}</p>
        <div className="flex items-center pt-2">
          <Button size="sm" className="ml-auto" onClick={onNext}>
            {t("sd.setup.next")}
            <ChevronRight size={14} />
          </Button>
        </div>
      </div>
    </StepCard>
  );
}

function AdminStep({ status, onBack, onCreated }: { status: SetupStatus; onBack: () => void; onCreated: (session: Session) => void }) {
  const t = uiLabel;
  const id = useId();
  // In development, the account is filled in so that a first run is one click; empty in a build.
  const dev = !!import.meta.env.DEV;
  const [tokenRequired, setTokenRequired] = useState(status.setupTokenRequired);
  const [token, setToken] = useState("");
  const [username, setUsername] = useState(dev ? "admin" : "");
  const [password, setPassword] = useState(dev ? "study-designer-dev-admin" : "");
  const [confirm, setConfirm] = useState(dev ? "study-designer-dev-admin" : "");
  const [policyError, setPolicyError] = useState<PasswordRuleError | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const ready = !!username.trim() && newPasswordReady(password, confirm, { minLength: status.passwordMinLength, username }) && !policyError && (!tokenRequired || !!token.trim());

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError("");
    try {
      onCreated(await apiJson<Session>("/setup/initialize", { method: "POST", anonymous: true, json: { username: username.trim(), password, setup_token: token.trim() } }));
    } catch (err) {
      const rule = err instanceof ApiError ? passwordRuleFromDetail({ ...err.detail, code: err.code }) : null;
      if (rule) setPolicyError(rule);
      else {
        if (err instanceof ApiError && err.code === "setup_token_invalid") setTokenRequired(true);
        setError(serverErrorMessage(err, t));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <StepCard title={t("sd.setup.adminTitle")} description={t("sd.setup.adminDescription")}>
      <form className="space-y-4" onSubmit={submit}>
        {tokenRequired && (
          <div className="space-y-1.5">
            <Label htmlFor={`${id}-token`}>
              {t("sd.setup.token")}
              <RequiredMark />
            </Label>
            <Input id={`${id}-token`} value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" spellCheck={false} className="font-mono" aria-required autoFocus />
            <p className="text-xs text-muted-foreground">{t("sd.setup.tokenHint")}</p>
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-username`}>
            {t("sd.server.username")}
            <RequiredMark />
          </Label>
          <Input id={`${id}-username`} value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" aria-required autoFocus={!tokenRequired} />
        </div>
        <NewPasswordFields
          password={password}
          confirm={confirm}
          onPasswordChange={(v) => {
            setPassword(v);
            setPolicyError(null);
          }}
          onConfirmChange={setConfirm}
          username={username}
          minLength={status.passwordMinLength}
          serverError={policyError}
          passwordLabel={t("sd.server.password")}
          confirmLabel={t("sd.server.passwordConfirm")}
          required
        />
        {error && (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
        <div className="flex items-center gap-3 pt-2">
          <Button type="button" variant="outline" size="sm" onClick={onBack}>
            <ChevronLeft size={14} />
            {t("sd.setup.back")}
          </Button>
          <Button type="submit" size="sm" className="ml-auto" disabled={busy || !ready}>
            {busy && <Loader2 size={14} className="animate-spin" />}
            {busy ? t("sd.setup.creating") : t("sd.setup.createAccount")}
          </Button>
        </div>
      </form>
    </StepCard>
  );
}

type Install = { kind: "idle" } | { kind: "busy"; done: number; total: number } | { kind: "done"; failed: number; total: number };

/** The example protocols a first visit of the client-only site installs, written to the new instance. */
function DefaultDataStep({ session, onDone }: { session: Session; onDone: () => void }) {
  const t = uiLabel;
  const [wanted, setWanted] = useState(true);
  const [install, setInstall] = useState<Install>({ kind: "idle" });

  const run = async () => {
    const { defaultProtocols, CURRENT_VERSION } = await import("@/lib/study-designer/persistence");
    const protocols = defaultProtocols();
    let failed = 0;
    setInstall({ kind: "busy", done: 0, total: protocols.length });
    for (const [i, p] of protocols.entries()) {
      const res = await fetch(`${apiRoot()}/protocols/${encodeURIComponent(p.id)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ body: p, revision: null, format_version: CURRENT_VERSION }),
      }).catch(() => null);
      if (!res?.ok) failed++;
      setInstall({ kind: "busy", done: i + 1, total: protocols.length });
    }
    if (failed) setInstall({ kind: "done", failed, total: protocols.length });
    else onDone();
  };

  const busy = install.kind === "busy";
  const label = busy
    ? `${t("sd.setup.dataInstalling")} ${install.done}/${install.total}`
    : install.kind === "done"
      ? t("sd.setup.dataFinish")
      : wanted
        ? t("sd.setup.dataInstallAction")
        : t("sd.setup.dataSkip");

  return (
    <StepCard icon={<PackageOpen size={16} className="text-primary" />} title={t("sd.setup.dataTitle")} description={t("sd.setup.dataDescription")}>
      {install.kind !== "done" && (
        <label className={cn("flex items-center gap-2 rounded-md border px-3 py-3 text-xs", busy ? "opacity-50" : "cursor-pointer")}>
          <Checkbox checked={wanted} disabled={busy} onCheckedChange={(v) => setWanted(v === true)} />
          <span className="font-medium text-foreground">{t("sd.setup.dataInstall")}</span>
        </label>
      )}
      {install.kind === "done" && install.failed < install.total && (
        <p className="flex items-center gap-2 rounded-md border border-green-600/30 bg-green-600/5 p-4 text-xs text-foreground">
          <Check size={14} className="shrink-0 text-green-600" />
          {t("sd.setup.dataInstalled").replace("{n}", String(install.total - install.failed))}
        </p>
      )}
      {install.kind === "done" && (
        <p className="mt-3 flex items-start gap-2 text-xs text-muted-foreground">
          <TriangleAlert size={14} className="mt-px shrink-0 text-warning" />
          {t("sd.setup.dataFailed").replace("{n}", String(install.failed))}
        </p>
      )}
      <div className="flex items-center pt-5">
        <Button size="sm" className="ml-auto" disabled={busy} onClick={() => void (install.kind === "idle" && wanted ? run() : onDone())}>
          {busy && <Loader2 size={14} className="animate-spin" />}
          {label}
        </Button>
      </div>
    </StepCard>
  );
}
