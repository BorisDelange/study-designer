import { cleanOrganizationFields, isNamed, type OrganizationFields } from "./organization-library";
import { storedValue } from "./storage/stored-value";

/**
 * The organisation this Study Designer belongs to: one, set in Settings. Study Designer stands
 * where a Linkr workspace does (a workspace is tied to its organisation), with no level above it,
 * so there is a single organisation rather than a list. Kept in `localStorage`; pure besides
 * `load` and `save`.
 */
export const INSTANCE_ORGANIZATION_KEY = "linkr-sd-organization";

/** The organisation stored, or null when none is set or the stored value is not one. */
export function parseInstanceOrganization(raw: string | null): OrganizationFields | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw);
    if (!value || typeof value !== "object") return null;
    const fields = cleanOrganizationFields(value);
    return isNamed(fields) ? fields : null;
  } catch {
    return null;
  }
}

/** Sent on `window` when the organisation is saved, so the Summary follows. */
export const INSTANCE_ORGANIZATION_CHANGED_EVENT = "study-designer:instance-organization-changed";

/** The organisation's stored text, cleaned; null (or an unnamed one) removes it. */
export function serializeInstanceOrganization(fields: OrganizationFields | null): string | null {
  const clean = fields && cleanOrganizationFields(fields);
  return !clean || !isNamed(clean) ? null : JSON.stringify(clean);
}

/** The organisation, where this build keeps it. */
export const instanceOrganizationStore = storedValue<OrganizationFields | null>({
  kind: "instance-organization",
  key: INSTANCE_ORGANIZATION_KEY,
  event: INSTANCE_ORGANIZATION_CHANGED_EVENT,
  parse: parseInstanceOrganization,
  serialize: serializeInstanceOrganization,
});
