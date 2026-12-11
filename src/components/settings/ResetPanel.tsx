import { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import ConfirmDialog from "@/components/study-designer/ui/ConfirmDialog";
import { InfoTip } from "@/components/study-designer/ui/InfoTip";
import { RESET_SCOPES, ResetBlockedError, resetData, type ResetScope } from "@/lib/study-designer/reset";

/** The address flag that says, after the reload that follows a reset, that it went through. */
const DONE_PARAM = "reset";

/**
 * Erasing what this browser holds, one kind per line, every kind ticked at first. The page
 * reloads after a reset, so the theme, the sidebar and the header start again from nothing.
 */
export default function ResetPanel({ t, versioningHref }: { t: (key: string) => string; versioningHref: string }) {
  const [scopes, setScopes] = useState<Set<ResetScope>>(() => new Set(RESET_SCOPES));
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<"done" | "blocked" | "error" | null>(null);

  // Back from the reload of a reset: say so once, and drop the flag from the address.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get(DONE_PARAM) !== "done") return;
    setResult("done");
    url.searchParams.delete(DONE_PARAM);
    history.replaceState(history.state, "", url);
  }, []);

  const picked = RESET_SCOPES.filter((s) => scopes.has(s));

  function toggle(scope: ResetScope) {
    setResult(null);
    setScopes((prev) => {
      const next = new Set(prev);
      if (next.has(scope)) next.delete(scope);
      else next.add(scope);
      return next;
    });
  }

  async function reset() {
    setBusy(true);
    try {
      await resetData(picked);
      const url = new URL(window.location.href);
      url.searchParams.set(DONE_PARAM, "done");
      window.location.replace(url);
    } catch (err) {
      console.error("Reset failed:", err);
      setResult(err instanceof ResetBlockedError ? "blocked" : "error");
      setBusy(false);
    }
  }

  return (
    <Card className="gap-4">
      <CardHeader>
        <div className="flex items-center gap-1">
          <CardTitle className="text-sm">{t("sd.settings.resetTitle")}</CardTitle>
          <InfoTip label={t("sd.settings.resetHelp")}>{t("sd.settings.resetHint")}</InfoTip>
        </div>
        <a href={versioningHref} className="inline-flex w-fit items-center gap-1 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
          {t("sd.settings.openVersioning")}
          <ArrowRight size={12} />
        </a>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <button type="button" className="underline hover:text-foreground" onClick={() => setScopes(new Set(RESET_SCOPES))}>
            {t("sd.versioning.selectAll")}
          </button>
          <span aria-hidden>/</span>
          <button type="button" className="underline hover:text-foreground" onClick={() => setScopes(new Set())}>
            {t("sd.versioning.selectNone")}
          </button>
        </div>
        <ul className="space-y-2.5">
          {RESET_SCOPES.map((scope) => {
            const id = `reset-${scope}`;
            return (
              <li key={scope} className="flex items-start gap-2">
                <Checkbox id={id} checked={scopes.has(scope)} onCheckedChange={() => toggle(scope)} className="mt-0.5" aria-describedby={`${id}-desc`} />
                <div className="min-w-0">
                  <Label htmlFor={id} className="cursor-pointer font-medium">{t(`sd.settings.scope.${scope}`)}</Label>
                  <p id={`${id}-desc`} className="text-xs text-muted-foreground">{t(`sd.settings.scopeDesc.${scope}`)}</p>
                </div>
              </li>
            );
          })}
        </ul>
        {result && (
          <p role="status" className={result === "done" ? "flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400" : "text-xs text-destructive"}>
            {result === "done" && <CheckCircle2 size={14} />}
            {t(result === "done" ? "sd.settings.resetDone" : result === "blocked" ? "sd.settings.resetBlocked" : "sd.settings.resetError")}
          </p>
        )}
      </CardContent>
      <CardFooter className="justify-end border-t pt-4">
        <Button variant="destructive" disabled={picked.length === 0 || busy} onClick={() => setConfirming(true)}>
          <RotateCcw size={14} />
          {t("sd.settings.resetButton")}
        </Button>
      </CardFooter>

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={reset}
        title={t("sd.settings.resetConfirmTitle")}
        message={t("sd.settings.resetConfirm").replace("{list}", picked.map((s) => t(`sd.settings.scope.${s}`)).join(", "))}
        confirmLabel={t("sd.settings.resetButton")}
        cancelLabel={t("sd.dialog.cancel")}
        variant="destructive"
      />
    </Card>
  );
}
