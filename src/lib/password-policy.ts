/**
 * The password rules of an account, as the forms say them before the request: the server
 * (`api/app/security.py`, `password_policy_error`) enforces them, in the same order. The list of
 * common passwords stays on the server, and its refusal comes back as `password_common`.
 * The rules Linkr's forms state (`lib/password-policy.ts` there), written anew.
 */

/** bcrypt reads no further. */
export const PASSWORD_MAX_BYTES = 72;

export type PasswordRuleCode = "password_too_short" | "password_too_long" | "password_is_username" | "password_same_as_current" | "password_common";

export interface PasswordRuleError {
  code: PasswordRuleCode;
  /** The number the message names: the least characters, or the most bytes. */
  n?: number;
}

const CODES = new Set<string>(["password_too_short", "password_too_long", "password_is_username", "password_same_as_current", "password_common"]);

/** Why the server would refuse `password`, or null. `current`: the password it replaces. */
export function passwordRuleError(password: string, { minLength, username = "", current }: { minLength: number; username?: string; current?: string }): PasswordRuleError | null {
  // The server counts characters as Python does, code points.
  if ([...password].length < minLength) return { code: "password_too_short", n: minLength };
  if (new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES) return { code: "password_too_long", n: PASSWORD_MAX_BYTES };
  if (username && password.trim().toLowerCase() === username.trim().toLowerCase()) return { code: "password_is_username" };
  if (current !== undefined && password === current) return { code: "password_same_as_current" };
  return null;
}

/** Whether a new password and its confirmation can be sent. */
export function newPasswordReady(password: string, confirm: string, rules: { minLength: number; username?: string; current?: string }): boolean {
  return password.length > 0 && password === confirm && !passwordRuleError(password, rules);
}

/** The password rule a refusal of the server names (its `detail`), or null for another refusal. */
export function passwordRuleFromDetail(detail: { code?: unknown; minLength?: unknown; maxBytes?: unknown } | undefined): PasswordRuleError | null {
  if (!detail || typeof detail.code !== "string" || !CODES.has(detail.code)) return null;
  const n = typeof detail.minLength === "number" ? detail.minLength : typeof detail.maxBytes === "number" ? detail.maxBytes : undefined;
  return { code: detail.code as PasswordRuleCode, ...(n !== undefined ? { n } : {}) };
}
