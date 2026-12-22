import { ApiError, apiJson } from "@/lib/api/client";
import { CURRENT_VERSION, readStoredProjectList, type StateLoad } from "../persistence";
import { protocolFacets } from "../portfolio-facets";
import { mergeProtocolSections } from "../tab-sync";
import type { StudyDesignerState, StudyProtocol } from "../types";
import type { ProtocolStore } from "./protocol-store";
import { openProtocol, serverProtocols, setProtocolMeta, updateServerProtocols, type MergeNote, type ProtocolMeta } from "./server-protocols";

/**
 * The protocols on the server (server mode), each its own document with its revision
 * (dual-mode-plan.md, §3.4).
 *
 * `save` gets the app's whole state, as the local store does, and sends only the protocols that
 * changed since they were last read or written here, one by one, each with the revision it was
 * based on. A protocol a co-author saved meanwhile is refused (409) with theirs: the two are merged
 * section by section (`mergeProtocolSections`) and the merge is sent, the page told which sections
 * both changed. The open page asks every 10 s, and when it comes back to the front, which
 * protocols changed (`/protocols/revisions`), reads those, and hands them to `watch`, as another
 * tab's save is handed client-only.
 */

interface ServerProtocol {
  id: string;
  revision: number;
  formatVersion: number;
  visibility: "members" | "instance";
  role: ProtocolMeta["role"];
  createdBy: string | null;
  updatedBy: string | null;
  updatedAt: string;
  functions?: ProtocolMeta["functions"];
  body: unknown;
}

const POLL_MS = 10_000;
/** The app's own state beside the protocols (the sidebar folded, read or edit), this browser's. */
const UI_KEY = "linkr-sd-app-ui";

/** Each protocol as last read or written here: its revision and its document as text. */
const known = new Map<string, { revision: number; text: string }>();
/** Protocols this version cannot read (a later format, a broken document): never written over. */
const unreadable = new Set<string>();

function metaOf(p: ServerProtocol): ProtocolMeta {
  return { role: p.role, visibility: p.visibility, createdBy: p.createdBy, updatedBy: p.updatedBy, updatedAt: p.updatedAt, functions: p.functions ?? [] };
}

/** The protocol of a server's document, read and migrated as a file's is; null when it cannot be. */
function readOne(p: ServerProtocol): StudyProtocol | null {
  if (p.formatVersion > CURRENT_VERSION) return null;
  const { projects } = readStoredProjectList([p.body]);
  return projects[0] ?? null;
}

function remember(p: ServerProtocol, protocol: StudyProtocol): void {
  known.set(p.id, { revision: p.revision, text: JSON.stringify(protocol) });
  unreadable.delete(p.id);
  setProtocolMeta(p.id, metaOf(p));
}

function readAllOf(list: ServerProtocol[]): { projects: StudyProtocol[]; bad: ServerProtocol[] } {
  const projects: StudyProtocol[] = [];
  const bad: ServerProtocol[] = [];
  for (const p of list) {
    const protocol = readOne(p);
    if (protocol) {
      remember(p, protocol);
      projects.push(protocol);
    } else {
      unreadable.add(p.id);
      setProtocolMeta(p.id, metaOf(p));
      bad.push(p);
    }
  }
  return { projects, bad };
}

function readUi(): Partial<StudyDesignerState> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(UI_KEY) ?? "{}");
    if (parsed && typeof parsed === "object") {
      const { sidebarCollapsed, editMode } = parsed as Record<string, unknown>;
      return { sidebarCollapsed: sidebarCollapsed === true, editMode: editMode === true };
    }
  } catch {
    // Nothing kept: the defaults.
  }
  return {};
}

function storeUi(state: StudyDesignerState): void {
  try {
    localStorage.setItem(UI_KEY, JSON.stringify({ sidebarCollapsed: state.sidebarCollapsed, editMode: state.editMode }));
  } catch {
    // Not kept: a preference.
  }
}

const writable = (id: string) => {
  const role = serverProtocols().meta.get(id)?.role;
  return role === undefined || role === "owner" || role === "editor";
};

/** What the statistics count of it, sent with each write; a protocol they cannot be read from is still saved. */
function facetsOf(protocol: StudyProtocol) {
  try {
    return protocolFacets(protocol);
  } catch (err) {
    console.error("Working out the protocol's facets failed:", err);
    return undefined;
  }
}

/**
 * Sends one protocol, merged with a co-author's on a conflict. Returns the merge when there was
 * one (the page must show it, or its next save would send its own copy back), with a note when
 * both changed the same section.
 */
async function send(protocol: StudyProtocol): Promise<{ merged: StudyProtocol; note: MergeNote | null } | null> {
  let mine = protocol;
  let note = null as MergeNote | null;
  let mergedOnce = false;
  for (let attempt = 0; attempt < 4; attempt++) {
    const before = known.get(mine.id);
    try {
      const res = await apiJson<ServerProtocol>(`/protocols/${encodeURIComponent(mine.id)}`, { method: "PUT", json: { body: mine, revision: before?.revision ?? null, format_version: CURRENT_VERSION, facets: facetsOf(mine) } });
      remember(res, mine);
      return mergedOnce ? { merged: mine, note } : null;
    } catch (err) {
      const current = err instanceof ApiError && err.code === "revision_conflict" ? (err.detail.current as ServerProtocol | undefined) : undefined;
      const theirs = current ? readOne(current) : null;
      if (!current || !theirs) throw err;
      const base = before ? (JSON.parse(before.text) as StudyProtocol) : theirs;
      const { merged, conflicts } = mergeProtocolSections(base, mine, theirs);
      known.set(mine.id, { revision: current.revision, text: JSON.stringify(theirs) });
      setProtocolMeta(mine.id, metaOf(current));
      if (conflicts.length) {
        const kept = (mine.updatedAt ?? "") >= (theirs.updatedAt ?? "") ? "mine" : "theirs";
        note = { protocolId: mine.id, sections: [...new Set([...(note?.sections ?? []), ...conflicts])], kept, by: current.updatedBy };
      }
      mine = merged;
      mergedOnce = true;
    }
  }
  throw new ApiError(409, "revision_conflict", "Co-authors keep saving this protocol: try again.");
}

/** The protocols as the server holds them now, as `watch` hands them. */
function storedList(): StudyProtocol[] {
  return [...known.values()].map((k) => JSON.parse(k.text) as StudyProtocol);
}

const watchers = new Set<(theirs: StudyProtocol[]) => void>();
const handOver = () => {
  const theirs = storedList();
  for (const w of watchers) w(theirs);
};

let saving: Promise<void> = Promise.resolve();

async function poll(): Promise<void> {
  const open = openProtocol();
  const res = await apiJson<{ revisions: Record<string, number>; present: { userId: number; displayName: string }[] }>(`/protocols/revisions${open ? `?open=${encodeURIComponent(open)}` : ""}`);
  updateServerProtocols({ present: res.present });
  // What this page is sending is read once it is sent.
  await saving;
  let changed = false;
  for (const [id, revision] of Object.entries(res.revisions)) {
    if (unreadable.has(id) || known.get(id)?.revision === revision) continue;
    const p = await apiJson<ServerProtocol>(`/protocols/${encodeURIComponent(id)}`).catch(() => null);
    const protocol = p && readOne(p);
    if (p && protocol) {
      remember(p, protocol);
      changed = true;
    }
  }
  for (const id of [...known.keys()]) {
    if (!(id in res.revisions)) {
      known.delete(id);
      setProtocolMeta(id, null);
      changed = true;
    }
  }
  if (changed) handOver();
}

export const apiProtocolStore: ProtocolStore = {
  async load(): Promise<StateLoad> {
    const list = await apiJson<ServerProtocol[]>("/protocols");
    known.clear();
    const { projects, bad } = readAllOf(list);
    const state: StudyDesignerState = { projects, activeProjectId: null, activeSectionId: "summary", sidebarCollapsed: false, view: "dashboard", editMode: false, ...readUi() };
    if (!bad.length) return { state, source: "stored", skipped: 0 };
    // The protocols it cannot read, for the user to download; never written over.
    return { state, source: "stored", skipped: bad.length, keptAside: null, raw: JSON.stringify({ version: CURRENT_VERSION, projects: bad.map((b) => b.body) }) };
  },

  save(state) {
    storeUi(state);
    const run = async () => {
      const ids = new Set(state.projects.map((p) => p.id));
      const notes: MergeNote[] = [];
      let merged = false;
      for (const p of state.projects) {
        if (unreadable.has(p.id) || !writable(p.id)) continue;
        if (known.get(p.id)?.text === JSON.stringify(p)) continue;
        const result = await send(p);
        if (result) {
          merged = true;
          if (result.note) notes.push(result.note);
        }
      }
      for (const id of [...known.keys()]) {
        if (ids.has(id)) continue;
        try {
          await apiJson(`/protocols/${encodeURIComponent(id)}`, { method: "DELETE" });
        } catch (err) {
          // Not this account's to delete: it comes back with the next read.
          if (!(err instanceof ApiError) || (err.status !== 403 && err.status !== 404)) throw err;
        }
        known.delete(id);
        setProtocolMeta(id, null);
      }
      if (notes.length) updateServerProtocols({ notes: [...serverProtocols().notes, ...notes] });
      // The merge shows on the page, as a co-author's save would.
      if (merged) setTimeout(handOver, 0);
    };
    saving = saving.then(run, run);
    return saving;
  },

  async readAll() {
    return readAllOf(await apiJson<ServerProtocol[]>("/protocols")).projects;
  },

  async update(update) {
    const before = await this.readAll();
    const after = update(before);
    if (after === before) return;
    const was = new Map(before.map((p) => [p.id, JSON.stringify(p)]));
    for (const p of after) if (was.get(p.id) !== JSON.stringify(p) && writable(p.id)) await send(p);
  },

  watch(onChange) {
    watchers.add(onChange);
    let timer: ReturnType<typeof setInterval> | undefined;
    const tick = () => void poll().catch((err: unknown) => console.warn("Could not ask the server what changed:", err));
    if (watchers.size === 1) timer = setInterval(tick, POLL_MS);
    const onFocus = () => tick();
    window.addEventListener("focus", onFocus);
    return () => {
      watchers.delete(onChange);
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  },

  async storedText() {
    const list = await apiJson<ServerProtocol[]>("/protocols");
    return JSON.stringify({ version: CURRENT_VERSION, projects: list.map((p) => p.body) });
  },
};
