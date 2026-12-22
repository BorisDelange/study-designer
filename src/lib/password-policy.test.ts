import { describe, expect, it } from "vitest";
import { newPasswordReady, passwordRuleError, passwordRuleFromDetail } from "./password-policy";

const rules = { minLength: 10, username: "ada" };

describe("passwordRuleError, the server's rules before the request", () => {
  it("names the first rule broken, in the server's order", () => {
    expect(passwordRuleError("short", rules)).toEqual({ code: "password_too_short", n: 10 });
    expect(passwordRuleError("é".repeat(40), rules)).toEqual({ code: "password_too_long", n: 72 });
    expect(passwordRuleError(" AdaAdaAda ", { minLength: 10, username: "adaadaada" })).toEqual({ code: "password_is_username" });
    expect(passwordRuleError("a long passphrase", { ...rules, current: "a long passphrase" })).toEqual({ code: "password_same_as_current" });
    expect(passwordRuleError("a long passphrase", rules)).toBeNull();
  });

  it("counts characters as the server does, code points rather than UTF-16 units", () => {
    expect(passwordRuleError("🙂".repeat(9), rules)?.code).toBe("password_too_short");
    expect(passwordRuleError("🙂".repeat(10), rules)).toBeNull();
  });
});

describe("newPasswordReady", () => {
  it("needs a password the rules accept, confirmed", () => {
    expect(newPasswordReady("a long passphrase", "a long passphrase", rules)).toBe(true);
    expect(newPasswordReady("a long passphrase", "a long passphras", rules)).toBe(false);
    expect(newPasswordReady("short", "short", rules)).toBe(false);
    expect(newPasswordReady("", "", rules)).toBe(false);
  });
});

describe("passwordRuleFromDetail", () => {
  it("reads a password refusal of the server, with its number, and ignores the others", () => {
    expect(passwordRuleFromDetail({ code: "password_too_short", minLength: 12 })).toEqual({ code: "password_too_short", n: 12 });
    expect(passwordRuleFromDetail({ code: "password_common" })).toEqual({ code: "password_common" });
    expect(passwordRuleFromDetail({ code: "setup_token_invalid" })).toBeNull();
    expect(passwordRuleFromDetail(undefined)).toBeNull();
  });
});
