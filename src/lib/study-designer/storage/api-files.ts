import { ApiError, apiFetch, apiJson } from "@/lib/api/client";

/**
 * Files on the server (server mode): `/files/<id>`, the bytes kept by their hash. The attachments'
 * and the Word files' stores are built on these.
 */

export async function putFile(id: string, data: Blob, scope: "attachment" | "word-template", meta: Record<string, unknown> = {}, name = id): Promise<void> {
  const form = new FormData();
  form.append("file", data, name);
  form.append("scope", scope);
  form.append("meta", JSON.stringify(meta));
  await apiFetch(`/files/${encodeURIComponent(id)}`, { method: "PUT", body: form });
}

/** The file's bytes, or null when the server has none under this id. */
export async function getFile(id: string, type = ""): Promise<Blob | null> {
  try {
    const res = await apiFetch(`/files/${encodeURIComponent(id)}`);
    const blob = await res.blob();
    // The server sends every file as bytes; its type comes beside it.
    return new Blob([blob], { type: type || res.headers.get("X-SD-Content-Type") || "" });
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}

export async function removeFile(id: string): Promise<void> {
  await apiFetch(`/files/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export interface ServerFile {
  id: string;
  size: number;
  contentType: string;
  meta: Record<string, unknown>;
}

export function listFiles(scope: "attachment" | "word-template"): Promise<ServerFile[]> {
  return apiJson<ServerFile[]>(`/files?scope=${scope}`);
}
