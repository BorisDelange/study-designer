import { attachmentFileName, mimeTypeFromName } from "./attachments";
import { generateId } from "./defaults";
import { readAttachmentList } from "./entity-attachments";
import type { CriteriaGroupNode, CriteriaTreeNode, ProtocolAttachment } from "./types";

/**
 * The shape a protocol must have before the app reads it, for one that comes from a file or from
 * storage: the screens, the texts' view (`protocol-texts.ts`) and the exports walk it without
 * checking each step. Only what would break them is repaired; the rest is `migrateProject`'s.
 * Pure.
 */

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

/** An id as the app keys it: a string; a number is written as one; anything else is none. */
function idOf(v: unknown): string {
  if (typeof v === "string") return v;
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return "";
}

const OPERATORS = new Set(["AND", "OR"]);

/**
 * A criteria tree the app can walk: a group at the root, every group's `children` a list, every
 * node an object with a string id (one missing or taken gets a new one), a criterion a type and a
 * config. A node that is neither a group nor a criterion is dropped. Returns undefined when the
 * root is not an object (the protocol then takes the default criteria).
 */
export function repairCriteriaTree(raw: unknown): CriteriaGroupNode | undefined {
  if (!isObj(raw)) return undefined;
  const seen = new Set<string>();
  const uniqueId = (v: unknown) => {
    let id = idOf(v);
    if (!id || seen.has(id)) id = generateId();
    seen.add(id);
    return id;
  };
  const node = (n: unknown, isRoot: boolean): CriteriaTreeNode | null => {
    if (!isObj(n)) return null;
    const common = {
      operator: (OPERATORS.has(n.operator as string) ? n.operator : "AND") as "AND" | "OR",
      exclude: n.exclude === true,
      enabled: n.enabled !== false,
    };
    if (isRoot || n.kind === "group") {
      const children = (Array.isArray(n.children) ? n.children : []).map((c) => node(c, false)).filter((c): c is CriteriaTreeNode => c !== null);
      const group = { ...n, ...common, kind: "group", id: uniqueId(n.id), children } as CriteriaGroupNode;
      if (typeof n.label !== "string") delete group.label;
      return group;
    }
    if (n.kind !== "criterion" || typeof n.type !== "string") return null;
    return { ...n, ...common, kind: "criterion", id: uniqueId(n.id), type: n.type, config: isObj(n.config) ? n.config : {} } as CriteriaTreeNode;
  };
  const root = node(raw, true) as CriteriaGroupNode;
  return root;
}

/**
 * A protocol's attachments as the app reads them: each with an id, a file name that is a name
 * alone (never a path) and unique in the protocol, a type (from the name when missing). An entry
 * without an id or a file name is dropped. A name already safe keeps it (the protocol's Markdown
 * cites it); another one is made safe around them. Its description's languages are kept.
 */
export function normalizeAttachments(raw: unknown): ProtocolAttachment[] {
  if (!Array.isArray(raw)) return [];
  const read: { item: Obj; base: ProtocolAttachment }[] = [];
  for (const item of raw) {
    const [base] = readAttachmentList([item]) ?? [];
    if (base && isObj(item) && !read.some((r) => r.base.id === base.id)) read.push({ item, base });
  }
  const isSafe = (name: string) => attachmentFileName(name, []) === name;
  const lower = (name: string) => name.toLowerCase();
  const reserved = new Set(read.map((r) => r.base.fileName).filter(isSafe).map(lower));
  const used = new Set<string>();
  return read.map(({ item, base }) => {
    const keep = isSafe(base.fileName) && !used.has(lower(base.fileName));
    const fileName = keep ? base.fileName : attachmentFileName(base.fileName, [...used, ...reserved]);
    used.add(lower(fileName));
    const given = typeof item.mimeType === "string" && item.mimeType.trim() ? item.mimeType : "";
    const attachment: ProtocolAttachment = { ...base, fileName, mimeType: given || mimeTypeFromName(fileName) };
    if (isObj(item.translations)) attachment.translations = item.translations as ProtocolAttachment["translations"];
    return attachment;
  });
}

/**
 * The protocols of a file or of storage, each an object with its own id: anything else is
 * dropped, a protocol with no id gets one, and one whose id an earlier one took gets a new id
 * (and, when it had none, a lineage of its own, so that the two are not taken for one).
 */
export function protocolObjects(raw: readonly unknown[]): Obj[] {
  const seen = new Set<string>();
  const out: Obj[] = [];
  for (const item of raw) {
    if (!isObj(item)) continue;
    let id = idOf(item.id);
    if (!id || seen.has(id)) {
      if (id && typeof item.lineageId !== "string") item.lineageId = generateId();
      id = generateId();
    }
    item.id = id;
    seen.add(id);
    out.push(item);
  }
  return out;
}

/** The attachment ids this browser keeps bytes for, or `"all"` when they are unknown. */
export type HeldAttachmentIds = ReadonlySet<string> | "all";

/**
 * Attachments read from a file, the ones whose id is in `held` (bytes this browser already keeps
 * for something else) under a new id, so that storing the file's bytes never replaces those.
 * `rekeyed` maps each old id to its new one, shared by the protocols of one file: two that shared
 * a file still do. `"all"`: what this browser keeps is unknown (its protocols could not be read).
 */

export function rekeyHeldAttachments(attachments: ProtocolAttachment[], held: HeldAttachmentIds, rekeyed: Map<string, string>): ProtocolAttachment[] {
  return attachments.map((a) => {
    if (held !== "all" && !held.has(a.id)) return a;
    let id = rekeyed.get(a.id);
    if (!id) {
      id = generateId();
      rekeyed.set(a.id, id);
    }
    return { ...a, id };
  });
}
