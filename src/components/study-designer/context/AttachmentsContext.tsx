import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { newAttachment, protocolAttachments } from "@/lib/study-designer/attachments";
import { getAttachmentFiles, putAttachmentFiles } from "@/lib/study-designer/attachment-store";
import { generateId } from "@/lib/study-designer/defaults";
import type { ProtocolAttachment } from "@/lib/study-designer/types";
import { useStudyDesigner } from "./StudyDesignerContext";

/**
 * The open protocol's attachments, for the screens that show or add them (the Attachments
 * section, the Markdown editor and its preview): their details, a browser address for each
 * file (a `blob:` URL made from its bytes in IndexedDB), and the actions. Addresses are
 * made when the protocol opens and revoked when it closes.
 */
interface AttachmentsValue {
  attachments: ProtocolAttachment[];
  /** The address of a file the protocol's text names by `fileName`, once its bytes are read. */
  urlFor: (fileName: string) => string | undefined;
  /** Stores the files and adds them to the protocol; resolves with their details. */
  add: (files: File[]) => Promise<ProtocolAttachment[]>;
  /** Changes an attachment's details (its description). */
  update: (attachment: ProtocolAttachment) => void;
  /** Takes the attachment out of the protocol; its bytes go once no protocol holds it. */
  remove: (id: string) => void;
}

const AttachmentsContext = createContext<AttachmentsValue | null>(null);

/** The open protocol's attachments, for its sections, its README and its texts. */
export function AttachmentsProvider({ children }: { children: ReactNode }) {
  const { activeProject, dispatch } = useStudyDesigner();
  const attachments = useMemo(() => protocolAttachments(activeProject), [activeProject]);
  const projectId = activeProject?.id;
  const onChange = useCallback(
    (next: ProtocolAttachment[]) => {
      if (projectId) dispatch({ type: "UPDATE_SECTION", projectId, section: "attachments", data: next });
    },
    [dispatch, projectId],
  );
  return (
    <AttachmentsStoreProvider attachments={attachments} onChange={onChange}>
      {children}
    </AttachmentsStoreProvider>
  );
}

/**
 * An entity's attachments (a protocol's, a template's, a cost table's README files): their
 * details as the entity holds them (`attachments`), changed through `onChange`; the bytes in
 * IndexedDB. `onRemoved` runs once one is taken out (an entity other than a protocol frees its
 * bytes there; a protocol's go when no protocol holds them, `StudyDesignerContext`).
 */
export function AttachmentsStoreProvider({ attachments, onChange, onRemoved, children }: { attachments: ProtocolAttachment[]; onChange: (next: ProtocolAttachment[]) => void; onRemoved?: (id: string) => void; children: ReactNode }) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const urlsRef = useRef(urls);
  urlsRef.current = urls;
  // The latest list and callbacks, for actions run after an await.
  const latest = useRef({ attachments, onChange, onRemoved });
  latest.current = { attachments, onChange, onRemoved };

  const idsKey = attachments.map((a) => a.id).join("\n");
  useEffect(() => {
    let live = true;
    const wanted = new Set(idsKey ? idsKey.split("\n") : []);
    setUrls((prev) => {
      const next: Record<string, string> = {};
      for (const [id, url] of Object.entries(prev)) {
        if (wanted.has(id)) next[id] = url;
        else URL.revokeObjectURL(url);
      }
      return next;
    });
    const missing = [...wanted].filter((id) => !urlsRef.current[id]);
    if (missing.length) {
      getAttachmentFiles(missing)
        .then((blobs) => {
          if (!live || !blobs.size) return;
          const types = new Map(latest.current.attachments.map((a) => [a.id, a.mimeType]));
          const made: Record<string, string> = {};
          for (const [id, blob] of blobs) {
            const typed = blob.type ? blob : new Blob([blob], { type: types.get(id) ?? "" });
            made[id] = URL.createObjectURL(typed);
          }
          setUrls((prev) => ({ ...prev, ...made }));
        })
        // Attachments illustrate a text: a failed read shows it without them.
        .catch(() => {});
    }
    return () => {
      live = false;
    };
  }, [idsKey]);

  // Every address is revoked when the app goes.
  useEffect(() => () => Object.values(urlsRef.current).forEach((u) => URL.revokeObjectURL(u)), []);

  const save = useCallback((next: ProtocolAttachment[]) => latest.current.onChange(next), []);

  const add = useCallback(
    async (files: File[]) => {
      const list = [...latest.current.attachments];
      const added: ProtocolAttachment[] = [];
      const bytes: [string, Blob][] = [];
      for (const file of files) {
        const a = newAttachment(file, list, generateId());
        list.push(a);
        added.push(a);
        bytes.push([a.id, new Blob([file], { type: a.mimeType })]);
      }
      if (!added.length) return [];
      await putAttachmentFiles(bytes);
      setUrls((prev) => ({ ...prev, ...Object.fromEntries(bytes.map(([id, blob]) => [id, URL.createObjectURL(blob)])) }));
      save([...latest.current.attachments, ...added]);
      return added;
    },
    [save],
  );

  const update = useCallback(
    (attachment: ProtocolAttachment) => save(latest.current.attachments.map((a) => (a.id === attachment.id ? attachment : a))),
    [save],
  );

  const remove = useCallback(
    (id: string) => {
      save(latest.current.attachments.filter((a) => a.id !== id));
      latest.current.onRemoved?.(id);
    },
    [save],
  );

  const urlFor = useCallback(
    (fileName: string) => {
      const a = attachments.find((x) => x.fileName === fileName) ?? attachments.find((x) => x.fileName.toLowerCase() === fileName.toLowerCase());
      return a ? urls[a.id] : undefined;
    },
    [attachments, urls],
  );

  const value = useMemo(() => ({ attachments, urlFor, add, update, remove }), [attachments, urlFor, add, update, remove]);
  return <AttachmentsContext.Provider value={value}>{children}</AttachmentsContext.Provider>;
}

/** The open protocol's attachments, or null outside a protocol (a page without the app). */
export function useAttachments(): AttachmentsValue | null {
  return useContext(AttachmentsContext);
}
