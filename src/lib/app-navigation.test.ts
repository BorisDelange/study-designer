import { describe, expect, it } from "vitest";
import { navigationKind } from "./app-navigation";
import { addLeaveGuard, mayLeavePage } from "./leave-guard";

const url = (path: string, origin = "https://sd.example") => new URL(path, origin);

describe("how an address opens", () => {
  it("shows another page of the same language in place", () => {
    expect(navigationKind(url("/templates"), url("/"))).toBe("page");
    expect(navigationKind(url("/en/people/"), url("/en/protocols/1a2b3c4d/objectives"))).toBe("page");
  });

  it("follows the address on the page already shown", () => {
    expect(navigationKind(url("/protocols/1a2b3c4d"), url("/"))).toBe("same");
    expect(navigationKind(url("/templates?id=abc"), url("/templates/"))).toBe("same");
  });

  it("leaves to the browser another language, another site, an address that names no page", () => {
    expect(navigationKind(url("/en/templates"), url("/templates"))).toBe("load");
    expect(navigationKind(url("/templates", "https://other.example"), url("/"))).toBe("load");
    expect(navigationKind(url("/authors"), url("/"))).toBe("load");
    expect(navigationKind(url("/favicon.svg"), url("/"))).toBe("load");
  });
});

describe("leaving a page with something unsaved", () => {
  it("asks the first guard's question, and only when one has one", () => {
    const asked: string[] = [];
    const confirm = (m: string) => {
      asked.push(m);
      return false;
    };
    expect(mayLeavePage(confirm)).toBe(true);
    const removeNothing = addLeaveGuard(() => null);
    const removeDraft = addLeaveGuard(() => "Unsaved script");
    expect(mayLeavePage(confirm)).toBe(false);
    expect(mayLeavePage(() => true)).toBe(true);
    expect(asked).toEqual(["Unsaved script"]);
    removeDraft();
    removeNothing();
    expect(mayLeavePage(confirm)).toBe(true);
  });
});
