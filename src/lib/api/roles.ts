/**
 * The instance's roles (server mode), as `GET /roles` gives them (api/app/routes/users.py): each the
 * permissions of the server's catalogue it holds, its name and description in French and English.
 */

import { localizedText, type LocalizedText } from "../study-designer/protocol-template";
import { apiJson } from "./client";

export interface RoleDef {
  id: string;
  label: LocalizedText;
  description: LocalizedText;
  /** One of the five the instance starts with: never removed. */
  system: boolean;
  permissions: string[];
  /** False for the admin's, which holds every permission. */
  editable: boolean;
  /** Accounts that hold it. */
  users: number;
}

export interface RolesCatalogue {
  roles: RoleDef[];
  /** Every permission, with the server's description, in its order. */
  permissions: Record<string, string>;
}

/** A role's name in the page's language, else its id (a role removed since). */
export function roleName(id: string, roles: readonly RoleDef[] | null | undefined, locale: string): string {
  const role = roles?.find((r) => r.id === id);
  return (role && localizedText(role.label, locale)) || id;
}

/** The roles with one role's permissions toggled; the others as they were. */
export function withPermission(roles: readonly RoleDef[], roleId: string, permission: string, on: boolean, order: readonly string[]): RoleDef[] {
  return roles.map((r) => {
    if (r.id !== roleId || !r.editable) return r;
    const set = new Set(r.permissions);
    if (on) set.add(permission);
    else set.delete(permission);
    return { ...r, permissions: order.filter((p) => set.has(p)) };
  });
}

/** The roles whose permissions differ from the saved ones: what *Save* sends. */
export function changedRoles(draft: readonly RoleDef[], saved: readonly RoleDef[]): RoleDef[] {
  return draft.filter((d) => {
    const s = saved.find((x) => x.id === d.id);
    return !!s && d.editable && (s.permissions.length !== d.permissions.length || s.permissions.some((p, i) => p !== d.permissions[i]));
  });
}

export const ROLES_CHANGED_EVENT = "sd-roles-changed";

let pending: Promise<RolesCatalogue> | null = null;

/** The roles, read once per page; `fresh` reads them again (after a change). */
export function loadRoles(fresh = false): Promise<RolesCatalogue> {
  if (fresh || !pending) {
    pending = apiJson<RolesCatalogue>("/roles");
    pending.catch(() => {
      pending = null;
    });
  }
  return pending;
}

/** After a change of roles: every reader of them reads them again. */
export function rolesChanged(): void {
  pending = null;
  if (typeof window !== "undefined") window.dispatchEvent(new Event(ROLES_CHANGED_EVENT));
}
