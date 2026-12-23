/**
 * A protocol read from the server and written back, as the site does (`api-protocol-store.ts`):
 * read and migrated by the site's reader, sent whole with the revision it was based on and its
 * facets. A write refused because the protocol moved meanwhile (the user typing in the open tab)
 * is applied again to the protocol as it is now: an agent's change is one section or some fields,
 * replaced, so applying it again is what the agent meant. The open tab merges it within 10 s.
 */
import { CURRENT_VERSION, readStoredProjectList } from "@/lib/study-designer/persistence";
import { protocolFacets } from "@/lib/study-designer/portfolio-facets";
import type { StudyProtocol } from "@/lib/study-designer/types";
import { ApiError, type SdApi } from "./api";

export interface ServerProtocol {
  id: string;
  revision: number;
  formatVersion: number;
  visibility: "members" | "instance";
  role: "owner" | "editor" | "viewer" | null;
  createdBy: string | null;
  updatedBy: string | null;
  updatedAt: string;
  body: unknown;
}

export interface ReadProtocol {
  meta: Omit<ServerProtocol, "body">;
  protocol: StudyProtocol;
}

const ATTEMPTS = 3;

/** The protocol of a server's document, as the site reads it; throws when this version cannot. */
export function protocolOf(p: ServerProtocol): StudyProtocol {
  if (p.formatVersion > CURRENT_VERSION) throw new Error(`The protocol ${p.id} was saved by a later Study Designer (format ${p.formatVersion}); this one reads up to ${CURRENT_VERSION}.`);
  const protocol = readStoredProjectList([structuredClone(p.body)]).projects[0];
  if (!protocol) throw new Error(`The protocol ${p.id} could not be read.`);
  return protocol;
}

function split(p: ServerProtocol): ReadProtocol {
  const { body: _, ...meta } = p;
  return { meta, protocol: protocolOf(p) };
}

export async function readProtocol(api: SdApi, id: string): Promise<ReadProtocol> {
  return split(await api.get<ServerProtocol>(`/protocols/${encodeURIComponent(id)}`));
}

export async function listProtocols(api: SdApi): Promise<{ readable: ReadProtocol[]; unreadable: string[] }> {
  const list = await api.get<ServerProtocol[]>("/protocols");
  const readable: ReadProtocol[] = [];
  const unreadable: string[] = [];
  for (const p of list) {
    try {
      readable.push(split(p));
    } catch {
      unreadable.push(p.id);
    }
  }
  return { readable, unreadable };
}

function facetsOf(protocol: StudyProtocol) {
  try {
    return protocolFacets(protocol);
  } catch {
    // The statistics' count of it: the protocol is saved without.
    return undefined;
  }
}

function put(api: SdApi, protocol: StudyProtocol, revision: number | null): Promise<ServerProtocol> {
  return api.put<ServerProtocol>(`/protocols/${encodeURIComponent(protocol.id)}`, { body: protocol, revision, format_version: CURRENT_VERSION, facets: facetsOf(protocol) });
}

/** A new protocol, stored. */
export async function createProtocol(api: SdApi, protocol: StudyProtocol): Promise<ReadProtocol> {
  return split(await put(api, protocol, null));
}

/** The protocol changed by `edit` (from the protocol as stored now), written; again on a conflict. */
export async function editProtocol(api: SdApi, id: string, edit: (stored: StudyProtocol) => StudyProtocol): Promise<ReadProtocol> {
  let current = await readProtocol(api, id);
  for (let attempt = 1; ; attempt++) {
    if (current.meta.role !== "owner" && current.meta.role !== "editor") {
      throw new ApiError(403, "forbidden", `You read this protocol (your role in it: ${current.meta.role ?? "none"}); you do not edit it.`);
    }
    const next = edit(current.protocol);
    try {
      return split(await put(api, next, current.meta.revision));
    } catch (err) {
      const moved = err instanceof ApiError && err.code === "revision_conflict" ? (err.detail.current as ServerProtocol | undefined) : undefined;
      if (!moved || attempt >= ATTEMPTS) throw err;
      current = split(moved);
    }
  }
}
