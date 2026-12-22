import { useId, useState, type ReactNode } from "react";
import { Label } from "@/components/ui/label";
import { RequiredMark } from "@/components/ui/required-mark";
import { PasswordInput } from "@/components/ui/password-input";
import { FieldError } from "@/components/ui/field-error";
import { passwordRuleError, type PasswordRuleError } from "@/lib/password-policy";
import { uiLabel } from "@/lib/ui-labels";
import { cn } from "@/lib/utils";

/** A password rule in the page's words. */
export function passwordRuleMessage(rule: PasswordRuleError, t: (key: string) => string = uiLabel): string {
  return t(`sd.password.${rule.code}`).replace("{n}", String(rule.n ?? ""));
}

/**
 * A new password and its confirmation, as Linkr's `NewPasswordFields`: the rules stated up front,
 * and under each field why its value would be refused, so the button is never disabled with
 * nothing saying why. "Too short" waits until the field is left or the confirmation started; a
 * confirmation still being typed is not yet a mismatch.
 */
export function NewPasswordFields({
  password,
  confirm,
  onPasswordChange,
  onConfirmChange,
  username,
  current,
  minLength,
  serverError,
  passwordLabel,
  confirmLabel,
  required,
  columns,
}: {
  password: string;
  confirm: string;
  onPasswordChange: (value: string) => void;
  onConfirmChange: (value: string) => void;
  /** Whose password it is: it may not be the username. */
  username: string;
  /** The password it replaces, when the user typed it: the new one must differ. */
  current?: string;
  minLength: number;
  /** What the server refused on the last send (a common password). Clear it when the password changes. */
  serverError?: PasswordRuleError | null;
  passwordLabel: ReactNode;
  confirmLabel: ReactNode;
  required?: boolean;
  /** Side by side, the rules under the pair (a wide panel). */
  columns?: boolean;
}) {
  const t = uiLabel;
  const id = useId();
  const [left, setLeft] = useState(false);
  const rule = password ? (passwordRuleError(password, { minLength, username, current }) ?? serverError ?? null) : null;
  const showRule = rule && (rule.code !== "password_too_short" || left || confirm.length > 0);
  const mismatch = confirm.length > 0 && confirm !== password && (confirm.length >= password.length || !password.startsWith(confirm));
  const hint = <p className="text-xs text-muted-foreground">{t("sd.password.hint").replace("{n}", String(minLength))}</p>;

  return (
    <>
      <div className={cn(columns ? "grid gap-4 sm:grid-cols-2" : "space-y-4")}>
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-new`}>
            {passwordLabel}
            {required && <RequiredMark />}
          </Label>
          {!columns && hint}
          <PasswordInput
            id={`${id}-new`}
            value={password}
            autoComplete="new-password"
            aria-required={required || undefined}
            aria-invalid={!!showRule || undefined}
            onChange={(e) => onPasswordChange(e.target.value)}
            onBlur={() => setLeft(true)}
          />
          <FieldError message={showRule ? passwordRuleMessage(rule) : null} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-confirm`}>
            {confirmLabel}
            {required && <RequiredMark />}
          </Label>
          <PasswordInput
            id={`${id}-confirm`}
            value={confirm}
            autoComplete="new-password"
            aria-required={required || undefined}
            aria-invalid={mismatch || undefined}
            onChange={(e) => onConfirmChange(e.target.value)}
          />
          <FieldError message={mismatch ? t("sd.password.mismatch") : null} />
        </div>
      </div>
      {columns && hint}
    </>
  );
}
