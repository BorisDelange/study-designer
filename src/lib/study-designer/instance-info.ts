import { parseProtocolLicense } from "./protocol-summary";
import type { ProtocolLicense } from "./types";
import { readReadme, type Readme } from "./readme";

/**
 * What this Study Designer is, shown on its Summary page as a Linkr workspace's: its name and a
 * line on what it is for, its README and its licence. Study Designer stands where a workspace
 * does (its organisation in Settings, `instance-organization.ts`). Kept in `localStorage`; pure
 * besides `load` and `save`.
 */
export const INSTANCE_INFO_KEY = "linkr-sd-instance";

export interface InstanceInfo {
  /** Empty: the page says "Study Designer". */
  name: string;
  description: string;
  /** In each language (`readme.ts`). */
  readme?: Readme;
  license?: ProtocolLicense;
}

export const EMPTY_INSTANCE_INFO: InstanceInfo = { name: "", description: "" };

export function parseInstanceInfo(raw: string | null): InstanceInfo {
  if (!raw) return { ...EMPTY_INSTANCE_INFO };
  try {
    const v = JSON.parse(raw) as Record<string, unknown>;
    if (!v || typeof v !== "object") return { ...EMPTY_INSTANCE_INFO };
    const str = (x: unknown) => (typeof x === "string" ? x : "");
    const license = parseProtocolLicense(v.license);
    const readme = readReadme(v.readme);
    return { name: str(v.name).trim(), description: str(v.description).trim(), ...(readme ? { readme } : {}), ...(license ? { license } : {}) };
  } catch {
    return { ...EMPTY_INSTANCE_INFO };
  }
}

export function loadInstanceInfo(): InstanceInfo {
  if (typeof localStorage === "undefined") return { ...EMPTY_INSTANCE_INFO };
  return parseInstanceInfo(localStorage.getItem(INSTANCE_INFO_KEY));
}

export function saveInstanceInfo(info: InstanceInfo): void {
  const clean = parseInstanceInfo(JSON.stringify(info));
  if (!clean.name && !clean.description && !clean.readme && !clean.license) localStorage.removeItem(INSTANCE_INFO_KEY);
  else localStorage.setItem(INSTANCE_INFO_KEY, JSON.stringify(clean));
}
