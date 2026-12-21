import { parseProtocolLicense } from "./protocol-summary";
import type { ProtocolLicense } from "./types";
import { readReadme, type Readme } from "./readme";
import type { LocalizedText } from "./protocol-template";
import { storedValue } from "./storage/stored-value";

/**
 * What this Study Designer is, shown on its Summary page as a Linkr workspace's: its name and a
 * line on what it is for, its README and its licence, each text in each language (as a README
 * is). Study Designer stands where a workspace does (its organisation in Settings,
 * `instance-organization.ts`). Kept in `localStorage`; pure besides `load` and `save`.
 */
export const INSTANCE_INFO_KEY = "linkr-sd-instance";
/** Sent on `window` when the details are saved, so every screen of the page follows. */
export const INSTANCE_INFO_CHANGED_EVENT = "study-designer:instance-changed";

export interface InstanceInfo {
  /** Empty: the page says "Study Designer". */
  name: LocalizedText;
  description: LocalizedText;
  /** In each language (`readme.ts`). */
  readme?: Readme;
  license?: ProtocolLicense;
}

export const EMPTY_INSTANCE_INFO: InstanceInfo = { name: {}, description: {} };

/** A text in each language, trimmed, empty ones left out. A bare string, of before the texts had languages, stands for both. */
function readText(raw: unknown): LocalizedText {
  if (typeof raw === "string") return raw.trim() ? { fr: raw.trim(), en: raw.trim() } : {};
  if (!raw || typeof raw !== "object") return {};
  const v = raw as Record<string, unknown>;
  const out: LocalizedText = {};
  for (const l of ["fr", "en"] as const) if (typeof v[l] === "string" && (v[l] as string).trim()) out[l] = (v[l] as string).trim();
  return out;
}

const isEmpty = (text: LocalizedText) => !text.fr && !text.en;

export function parseInstanceInfo(raw: string | null): InstanceInfo {
  const empty = () => ({ name: {}, description: {} });
  if (!raw) return empty();
  try {
    const v = JSON.parse(raw) as Record<string, unknown>;
    if (!v || typeof v !== "object") return empty();
    const license = parseProtocolLicense(v.license);
    const readme = readReadme(v.readme);
    return { name: readText(v.name), description: readText(v.description), ...(readme ? { readme } : {}), ...(license ? { license } : {}) };
  } catch {
    return empty();
  }
}

/** The stored text of these details, cleaned; null when there is nothing to keep. */
export function serializeInstanceInfo(info: InstanceInfo): string | null {
  const clean = parseInstanceInfo(JSON.stringify(info));
  return isEmpty(clean.name) && isEmpty(clean.description) && !clean.readme && !clean.license ? null : JSON.stringify(clean);
}

/** What this Study Designer is, where this build keeps it. */
export const instanceInfoStore = storedValue<InstanceInfo>({
  kind: "instance-info",
  key: INSTANCE_INFO_KEY,
  event: INSTANCE_INFO_CHANGED_EVENT,
  parse: parseInstanceInfo,
  serialize: serializeInstanceInfo,
});
