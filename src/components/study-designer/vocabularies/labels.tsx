import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";
import { ApiError } from "@/lib/api/client";
import { serverErrorMessage } from "@/lib/api/errors";

type Vars = Record<string, string | number>;

interface VocabLabels {
  /** The label for `key`, with `{name}` placeholders filled from `vars`. */
  t: (key: string, vars?: Vars) => string;
  locale: string;
}

const VocabLabelsContext = createContext<VocabLabels | null>(null);

export function fillLabel(text: string, vars?: Vars): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (match, name: string) => (name in vars ? String(vars[name]) : match));
}

/**
 * The Vocabularies page's labels. The page runs outside the protocol app (a page
 * of its own), so it does not get `useStudyDesigner().t`; it reads the same
 * `sd.*` table (`getStudyDesignerLabels`).
 */
export function VocabLabelsProvider({ labels, locale, children }: { labels: Record<string, string>; locale: string; children: ReactNode }) {
  const t = useCallback((key: string, vars?: Vars) => fillLabel(labels[key] ?? key, vars), [labels]);
  const value = useMemo(() => ({ t, locale }), [t, locale]);
  return <VocabLabelsContext.Provider value={value}>{children}</VocabLabelsContext.Provider>;
}

export function useVocabLabels(): VocabLabels {
  const ctx = useContext(VocabLabelsContext);
  if (!ctx) throw new Error("useVocabLabels outside VocabLabelsProvider");
  return ctx;
}

/** An error as shown: what went wrong in the reader's words, and the technical detail when there is one. */
export interface VocabError {
  message: string;
  detail?: string;
}

/**
 * An error to show. The library's errors carry a label key as their message; any other
 * (the browser's, IndexedDB's, in English and technical) reads as a generic message in the
 * page's language, its own text kept as the detail, as `ErrorDialog` shows it.
 */
export function describeError(t: VocabLabels["t"], err: unknown): VocabError {
  // A refusal of the server (server mode): in its own words when it has them.
  if (err instanceof ApiError) {
    const said = serverErrorMessage(err, t);
    return said === err.message ? { message: t("sd.vocabularies.errors.unexpected"), detail: err.message } : { message: said };
  }
  const message = err instanceof Error ? err.message : String(err);
  if (/^sd\.[\w.]+$/.test(message)) return { message: t(message) };
  return { message: t("sd.vocabularies.errors.unexpected"), detail: message || undefined };
}

/** The error as text, the detail after the message. */
export function errorText(t: VocabLabels["t"], err: unknown): string {
  const { message, detail } = describeError(t, err);
  return detail ? `${message} (${detail})` : message;
}

/** An error under what failed: the message in red, the detail under it in small monospace. */
export function VocabErrorLine({ error, className }: { error: VocabError | null; className?: string }) {
  if (!error) return null;
  return (
    <div role="alert" className={className ?? "text-xs text-destructive"}>
      <p>{error.message}</p>
      {error.detail && <p className="mt-0.5 break-words font-mono text-[10px] text-destructive/80">{error.detail}</p>}
    </div>
  );
}

export function formatNumber(n: number, locale: string): string {
  return n.toLocaleString(locale);
}

export function formatDate(iso: string | undefined, locale: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(locale);
}

export function formatBytes(bytes: number, locale: string): string {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i++;
  }
  return `${value.toLocaleString(locale, { maximumFractionDigits: i === 0 ? 0 : 1 })} ${units[i]}`;
}
