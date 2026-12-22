import { describe, expect, it } from "vitest";
import { changedRoles, roleName, withPermission, type RoleDef } from "./roles";

const ORDER = ["protocol:create", "library:edit", "stats:read"];
const role = (id: string, permissions: string[], editable = true): RoleDef => ({ id, label: { fr: `${id} fr`, en: `${id} en` }, description: {}, system: true, permissions, editable, users: 0 });

describe("roles", () => {
  it("names a role in the page's language, else by its id", () => {
    const roles = [role("editor", []), { ...role("analyst", []), label: { fr: "Analyste", en: "" } }];
    expect(roleName("editor", roles, "en")).toBe("editor en");
    expect(roleName("analyst", roles, "en")).toBe("Analyste");
    expect(roleName("gone", roles, "fr")).toBe("gone");
  });

  it("toggles a permission in the catalogue's order, never the admin's", () => {
    const roles = [role("admin", ORDER, false), role("editor", ["stats:read"])];
    const next = withPermission(roles, "editor", "protocol:create", true, ORDER);
    expect(next[1].permissions).toEqual(["protocol:create", "stats:read"]);
    expect(withPermission(next, "editor", "stats:read", false, ORDER)[1].permissions).toEqual(["protocol:create"]);
    expect(withPermission(roles, "admin", "stats:read", false, ORDER)[0].permissions).toEqual(ORDER);
  });

  it("sends only the roles whose permissions changed", () => {
    const saved = [role("editor", ["stats:read"]), role("viewer", [])];
    const draft = withPermission(saved, "viewer", "stats:read", true, ORDER);
    expect(changedRoles(draft, saved).map((r) => r.id)).toEqual(["viewer"]);
    expect(changedRoles(saved, saved)).toEqual([]);
  });
});
