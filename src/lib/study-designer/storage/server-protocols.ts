/**
 * What the server says of each protocol beside its document (server mode): the account's role in
 * it, who changed it last, who shares it, who else has it open, and the sections a co-author's
 * edit took over. Held by the API's protocol store, read by the cards, the header and the
 * protocol's dialog through `useServerProtocols`. Empty client-only.
 */

export interface ProtocolMeta {
  role: "owner" | "editor" | "viewer" | null;
  visibility: "members" | "instance";
  createdBy: string | null;
  updatedBy: string | null;
  updatedAt: string;
  /** The members holding a function in the project (`member-functions.ts`): its referent… */
  functions: readonly MemberFunctions[];
}

/** A member and the functions they hold in a protocol. */
export interface MemberFunctions {
  userId: number;
  displayName: string;
  functions: readonly string[];
}

/** A section both this page and a co-author changed: theirs was kept (or this page's), said once. */
export interface MergeNote {
  protocolId: string;
  sections: string[];
  /** Whose edit was kept over the other: `mine` or the co-author's name. */
  kept: "mine" | "theirs";
  by: string | null;
}

export interface ServerProtocols {
  meta: ReadonlyMap<string, ProtocolMeta>;
  /** Who else has the open protocol open. */
  present: readonly { userId: number; displayName: string }[];
  notes: readonly MergeNote[];
}

let snapshot: ServerProtocols = { meta: new Map(), present: [], notes: [] };
const listeners = new Set<() => void>();

export function serverProtocols(): ServerProtocols {
  return snapshot;
}

export function subscribeServerProtocols(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

export function updateServerProtocols(change: Partial<ServerProtocols>): void {
  snapshot = { ...snapshot, ...change };
  for (const l of listeners) l();
}

export function setProtocolMeta(id: string, meta: ProtocolMeta | null): void {
  const next = new Map(snapshot.meta);
  if (meta) next.set(id, meta);
  else next.delete(id);
  updateServerProtocols({ meta: next });
}

export function dismissMergeNote(note: MergeNote): void {
  updateServerProtocols({ notes: snapshot.notes.filter((n) => n !== note) });
}

/** The protocol the page has open, for the server to know who has it open (the poll's `open`). */
let openId: string | null = null;
export function setOpenProtocol(id: string | null): void {
  openId = id;
}
export function openProtocol(): string | null {
  return openId;
}
