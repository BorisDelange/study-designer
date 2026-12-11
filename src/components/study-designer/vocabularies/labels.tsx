import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";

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
 * The Vocabularies page's labels. The page runs outside the protocol app (its
 * own island), so it does not get `useStudyDesigner().t`; the Astro page passes
 * the same `sd.*` table.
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

/** An error to show: the library's errors carry a label key as their message. */
export function errorText(t: VocabLabels["t"], err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  return message.startsWith("sd.") ? t(message) : message;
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
