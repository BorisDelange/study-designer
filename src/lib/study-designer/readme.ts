import type JSZip from "jszip";
import { asLabelLanguage, LABEL_LANGUAGES, type LabelLanguage } from "./localized-labels";
import type { LocalizedText } from "./protocol-template";

/**
 * An entity's README in each language, as Linkr keeps one (`{ en, fr }`): a protocol's, a
 * template's, a cost table's, this Study Designer's. In an entity's folder each language is a
 * file, `README.md` the English one and `README.fr.md` the French one; the JSON holds both.
 * The page shows the app's language, else the other; editing writes the app's language only.
 */
export type Readme = LocalizedText;

/** The file of each language in an entity's folder. */
export const README_FILES: Record<LabelLanguage, string> = { en: "README.md", fr: "README.fr.md" };

/**
 * A README as stored. A bare string, of before READMEs had languages, stands for both (as Linkr
 * backfills one), so that it shows whatever the language. Undefined when no language holds text.
 */
export function readReadme(raw: unknown): Readme | undefined {
  const out: Readme = {};
  if (typeof raw === "string") {
    if (raw.trim()) for (const l of LABEL_LANGUAGES) out[l] = raw;
  } else if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const v = raw as Record<string, unknown>;
    for (const l of LABEL_LANGUAGES) if (typeof v[l] === "string" && (v[l] as string).trim()) out[l] = v[l] as string;
  }
  return Object.keys(out).length ? out : undefined;
}

/** The README to show in `locale`: its text in that language, else in the other. */
export function readmeText(readme: Readme | undefined, locale: string): string {
  if (!readme) return "";
  const lang = asLabelLanguage(locale);
  return readme[lang]?.trim() ? readme[lang]! : (LABEL_LANGUAGES.map((l) => readme[l]).find((s) => s?.trim()) ?? "");
}

/** The language a README is shown in for `locale` (another one when it lacks that one), or undefined. */
export function readmeShownLanguage(readme: Readme | undefined, locale: string): LabelLanguage | undefined {
  if (!readme) return undefined;
  const lang = asLabelLanguage(locale);
  return readme[lang]?.trim() ? lang : LABEL_LANGUAGES.find((l) => readme[l]?.trim());
}

/** The README with its text in `locale` replaced (empty: that language removed); undefined when none is left. */
export function withReadme(readme: Readme | undefined, locale: string, text: string): Readme | undefined {
  const out: Readme = { ...readme };
  const lang = asLabelLanguage(locale);
  if (text.trim()) out[lang] = text;
  else delete out[lang];
  return readReadme(out);
}

/** The README with a text added at the end of each language's (both when it has none). */
export function appendToReadmes(readme: Readme | undefined, text: string): Readme | undefined {
  if (!text) return readme;
  const join = (s: string | undefined) => (s?.trim() ? `${s.trimEnd()}\n\n${text}` : text);
  const langs = readme ? LABEL_LANGUAGES.filter((l) => readme[l]?.trim()) : [];
  const out: Readme = { ...readme };
  for (const l of langs.length ? langs : LABEL_LANGUAGES) out[l] = join(readme?.[l]);
  return out;
}

/** Writes each language of a README as its file under `root` (`README.md`, `README.fr.md`). */
export function writeReadmeFiles(zip: JSZip, root: string, readme: Readme | undefined): void {
  for (const l of LABEL_LANGUAGES) if (readme?.[l]?.trim()) zip.file(`${root}${README_FILES[l]}`, readme[l]!);
}

/**
 * The README of an entity's folder: its JSON's, each language it lacks taken from that
 * language's file (`README.md`, `README.fr.md`), as a forge or Linkr may have written only those.
 * The JSON's text wins where both have one.
 */
export async function readmeWithFiles(zip: JSZip, root: string, readme: Readme | undefined): Promise<Readme | undefined> {
  const out: Readme = { ...readme };
  for (const l of LABEL_LANGUAGES) {
    if (out[l]?.trim()) continue;
    const file = zip.file(`${root}${README_FILES[l]}`);
    if (file) out[l] = await file.async("string");
  }
  return readReadme(out);
}
