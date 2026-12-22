import { describe, expect, it } from "vitest";
import { apiRoot, permissionsCss } from "./client";

describe("permissionsCss", () => {
  it("hides every gated element without an account", () => {
    expect(permissionsCss(null)).toBe("[data-sd-needs]{display:none!important}");
  });

  it("keeps the elements of the account's permissions and hides the others", () => {
    expect(permissionsCss(["stats:read", "protocol:read-any"])).toBe('[data-sd-needs]:not([data-sd-needs="stats:read"]):not([data-sd-needs="protocol:read-any"]){display:none!important}');
  });

  it("drops a permission that could break out of the selector", () => {
    expect(permissionsCss(['x"]{} body{display:none}', "stats:read"])).toBe('[data-sd-needs]:not([data-sd-needs="stats:read"]){display:none!important}');
  });
});

describe("apiRoot", () => {
  it("is the site's own origin under its base when the URL is /", () => {
    expect(apiRoot("/", "/sd/")).toBe("/sd/api/v1");
    expect(apiRoot("https://sd.example.org/", "/")).toBe("https://sd.example.org/api/v1");
  });
});
