import { isServerMode } from "@/lib/deployment";
import { apiProtocolStore } from "./api-protocol-store";
import { readState, readStoredProjectList, readStoredProtocols, storeState, updateStoredProtocols, STORAGE_KEY, type StateLoad } from "../persistence";
import type { StudyDesignerState, StudyProtocol } from "../types";

/**
 * Where the protocols are kept, whatever holds them: the app's state in this browser's
 * `localStorage` today (`persistence.ts`), the server's API in server mode
 * (docs/planning/dual-mode-plan.md, step 1). Asynchronous in both modes.
 */
export interface ProtocolStore {
  /** The stored protocols, each read and migrated on its own, and what could not be read. */
  load(): Promise<StateLoad>;
  /**
   * Saves the state's protocols. Rejects when the storage refuses (quota, private browsing). The
   * local store writes before its promise returns, so a save on `pagehide` still lands.
   */
  save(state: StudyDesignerState): Promise<void>;
  /** The protocols as stored, without the migrations: for a page that does not run the app. */
  readAll(): Promise<StudyProtocol[]>;
  /**
   * Rewrites the stored protocols from a page that does not run the app (a badge category
   * renamed). Nothing is written when `update` returns the same list. Rejects when refused.
   */
  update(update: (projects: StudyProtocol[]) => StudyProtocol[]): Promise<void>;
  /**
   * Follows the protocols saved elsewhere (another tab; later the server): `onChange` gets them,
   * each read; an empty list when they were all removed.
   */
  watch(onChange: (theirs: StudyProtocol[]) => void): () => void;
  /** The stored data as found, for the user to download when the app cannot show it; null when there is none. */
  storedText(): Promise<string | null>;
}

/** The protocols of a stored value another tab wrote; null for a value that is no state. */
function protocolsOfText(text: string): StudyProtocol[] | null {
  try {
    const parsed: unknown = JSON.parse(text);
    const list = parsed && typeof parsed === "object" && Array.isArray((parsed as { projects?: unknown }).projects) ? (parsed as { projects: unknown[] }).projects : null;
    return list ? readStoredProjectList(list).projects : null;
  } catch {
    return null;
  }
}

/** The protocols in this browser's `localStorage`, under `linkr-study-designer`. */
export const localProtocolStore: ProtocolStore = {
  load: async () => readState(),
  save: async (state) => storeState(state),
  readAll: async () => readStoredProtocols(),
  update: async (update) => updateStoredProtocols(update),
  watch(onChange) {
    const onStorage = (e: StorageEvent) => {
      if (e.storageArea !== localStorage || (e.key !== STORAGE_KEY && e.key !== null)) return;
      // The whole storage cleared, or the key removed (a reset): the protocols with it.
      if (e.key === null || e.newValue === null) return onChange([]);
      const theirs = protocolsOfText(e.newValue);
      if (theirs) onChange(theirs);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  },
  async storedText() {
    try {
      return localStorage.getItem(STORAGE_KEY);
    } catch {
      return null;
    }
  },
};

/** The protocols' store for this build: the server's in server mode, this browser's otherwise. */
export const protocolStore: ProtocolStore = isServerMode() ? apiProtocolStore : localProtocolStore;
