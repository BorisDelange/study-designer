import { describe, expect, it } from "vitest";
import { withBase, withoutBase } from "./base-path";

describe("the site's base path", () => {
  it("puts a path under the base once, and takes it off", () => {
    expect(withBase("/people", "/docker-42")).toBe("/docker-42/people");
    expect(withBase("/docker-42/people", "/docker-42")).toBe("/docker-42/people");
    expect(withBase("relative", "/docker-42")).toBe("relative");
    expect(withBase("/people", "")).toBe("/people");
    expect(withoutBase("/docker-42/en/people", "/docker-42")).toBe("/en/people");
    expect(withoutBase("/docker-42", "/docker-42")).toBe("/");
    expect(withoutBase("/docker-420/x", "/docker-42")).toBe("/docker-420/x");
  });
});
