/**
 * The tools of the `study-designer` MCP server (docs/planning/mcp-plan.md): each a name, a
 * description written for a model that knows nothing of Study Designer, its arguments, its
 * annotations (reads apart from writes, so a client approves reads alone) and what it does,
 * through the API as the user (`api.ts`).
 *
 * Out of reach by design: members and sharing, users, roles and keys, deleting a protocol, git,
 * resets, vocabulary imports, uploads, library writes.
 */
import { readFileSync } from "node:fs";
import { z } from "zod";
import { ui } from "@/lib/i18n";
import { parseProfile, authoredBy } from "@/lib/user-profile";
import { normalizeConceptSet, getConceptSetName, getConceptSetCategory } from "@/lib/study-designer/concept-sets";
import { createDefaultProtocol, generateId } from "@/lib/study-designer/defaults";
import { exportToMarkdown } from "@/lib/study-designer/export-markdown";
import { isAcronymTaken } from "@/lib/study-designer/project-names";
import { localizedText, protocolTemplate, withFieldDefaults } from "@/lib/study-designer/protocol-template";
import { currentVersion, templateLibraryOf } from "@/lib/study-designer/protocol-template-library";
import { parseProtocolStatuses } from "@/lib/study-designer/protocol-statuses";
import { protocolView, writtenIn } from "@/lib/study-designer/protocol-texts";
import { generatedSql, protocolScripts, scriptSql } from "@/lib/study-designer/scripts";
import { preferredTemplateId, templateItems } from "@/lib/study-designer/template-picking";
import type { ConceptSet, StudyProtocol } from "@/lib/study-designer/types";
import type { SdApi } from "./api";
import { SECTIONS, SECTION_KEYS, fieldsOverview, protocolOverview, replaceSection, setFields, type Language } from "./protocol-edit";
import { createProtocol, editProtocol, listProtocols, readProtocol } from "./protocol-io";

export interface ToolContext {
  api: SdApi;
}

export interface ToolDef<S extends z.ZodObject = z.ZodObject> {
  name: string;
  title: string;
  description: string;
  input: S;
  /** A read changes nothing; a write changes the instance's data (never deletes it). */
  kind: "read" | "write";
  idempotent?: boolean;
  run: (args: z.infer<S>, ctx: ToolContext) => Promise<unknown>;
}

const tool = <S extends z.ZodObject>(def: ToolDef<S>): ToolDef => def as unknown as ToolDef;

const ABOUT =
  "Study Designer is a tool to write clinical research protocols aligned with the OMOP common data model: a protocol has an identity (acronym, title, status), " +
  "scientific sections (context, objectives, eligibility criteria, OMOP concept sets, variables, analyses, timeline, references…), the fields of its template's own pages " +
  "(a template is the protocol's structure: its pages, groups and fields, e.g. a hospital's research forms), and SQL generated from its criteria and variables. " +
  "Texts are kept in French and in English: a write is in one language and keeps the other's.";

const protocolId = z.string().min(1).describe("The protocol's id (list_protocols gives them; get_context gives the ones the user has open).");
const language = z.enum(["fr", "en"]).default("fr").describe("The language the protocol's texts are read or written in ('fr' or 'en'); the other language's texts are kept.");

function labels(lang: Language): (key: string) => string {
  const table = ui[lang] as Record<string, string>;
  return (key) => table[key] ?? key;
}

async function library(api: SdApi, kind: string): Promise<{ revision: number; body: unknown }> {
  return api.get(`/libraries/${kind}`);
}

const bodyText = (body: unknown) => (body === null || body === undefined ? null : JSON.stringify(body));

async function me(api: SdApi): Promise<{ id: number; username: string; role: string; permissions: string[]; displayName: string; profile: unknown }> {
  return api.get("/auth/me");
}

// The protocol document's TypeScript declarations, read where the site keeps them (the Docker image keeps them there too).
let format: string | null = null;
function protocolFormat(): string {
  format ??= readFileSync(new URL("../../src/lib/study-designer/types.ts", import.meta.url), "utf-8");
  return format;
}

const MAX_TEXT = 100_000;
function bounded(value: unknown): unknown {
  const text = JSON.stringify(value);
  return text.length > MAX_TEXT ? { truncated: true, size: text.length, start: text.slice(0, MAX_TEXT) } : value;
}

function conceptSetLine(set: ConceptSet, lang: Language) {
  return { id: set.id, name: getConceptSetName(set, lang), category: getConceptSetCategory(set, lang) || undefined, dictionary: set.dictionary, concepts: set.expression?.items?.length ?? 0 };
}

export const TOOLS: ToolDef[] = [
  // ── Context ──
  tool({
    name: "get_context",
    title: "Context",
    description: `Start here. ${ABOUT} Returns who the agent acts as (account, role, permissions), the instance's version, the protocols the user has open in Study Designer right now (the defaults for "this protocol"), and the protocol statuses the instance defines.`,
    input: z.object({}),
    kind: "read",
    run: async (_args, { api }) => {
      const [account, health, open, statuses, protocols] = await Promise.all([
        me(api),
        api.get<Record<string, unknown>>("/health").catch(() => null),
        api.get<{ protocols: { id: string; name: string }[] }>("/protocols/open").catch(() => ({ protocols: [] })),
        library(api, "protocol-statuses").catch(() => ({ revision: 0, body: null })),
        listProtocols(api),
      ]);
      const byId = new Map(protocols.readable.map((r) => [r.meta.id, r.protocol.generalInfo]));
      return {
        about: ABOUT,
        account: { username: account.username, name: account.displayName, role: account.role, permissions: account.permissions },
        instance: health ? { version: health.version, site: health.site_version } : null,
        openProtocols: open.protocols.map((p) => ({ id: p.id, acronym: byId.get(p.id)?.acronym ?? "", title: byId.get(p.id)?.title ?? p.name })),
        statuses: parseProtocolStatuses(bodyText(statuses.body)).map((s) => ({ id: s.id, label: s.label, restricted: s.restricted || undefined })),
        note: "A restricted status is set or left only by an account with the status:restricted permission.",
      };
    },
  }),
  tool({
    name: "list_protocols",
    title: "List protocols",
    description: "The protocols the user can read: id, acronym, title, status, the user's role in it (owner, editor or viewer: only owners and editors write), template, last change.",
    input: z.object({ search: z.string().optional().describe("Words the acronym, title or name must contain (case ignored)."), language }),
    kind: "read",
    run: async ({ search, language: lang }, { api }) => {
      const { readable, unreadable } = await listProtocols(api);
      const words = (search ?? "").toLowerCase().split(/\s+/).filter(Boolean);
      const rows = readable
        .map(({ meta, protocol }) => {
          const view = protocolView(protocol, lang);
          return {
            id: meta.id,
            acronym: view.generalInfo?.acronym ?? "",
            title: view.generalInfo?.title ?? "",
            name: view.name,
            status: view.generalInfo?.status ?? "",
            role: meta.role,
            visibility: meta.visibility,
            template: localizedText(protocolTemplate(view).name, lang),
            updatedAt: meta.updatedAt,
            updatedBy: meta.updatedBy,
          };
        })
        .filter((r) => words.every((w) => `${r.acronym} ${r.title} ${r.name}`.toLowerCase().includes(w)));
      return { protocols: rows, ...(unreadable.length ? { unreadable } : {}) };
    },
  }),
  tool({
    name: "get_protocol",
    title: "Protocol overview",
    description: "One protocol at a glance: identity, status, template, how many of the template's fields are filled (and which required ones are not), and what each section holds. Read a section in full with get_protocol_section, or the whole protocol with read_protocol_document.",
    input: z.object({ protocol_id: protocolId, language }),
    kind: "read",
    run: async ({ protocol_id, language: lang }, { api }) => {
      const { meta, protocol } = await readProtocol(api, protocol_id);
      return { ...protocolOverview(protocol, lang), role: meta.role, revision: meta.revision, updatedBy: meta.updatedBy };
    },
  }),
  tool({
    name: "read_protocol_document",
    title: "Read the protocol",
    description: "The whole protocol as Markdown, as Study Designer exports it: every section in order, in the language given. The best way to read a protocol before revising it.",
    input: z.object({ protocol_id: protocolId, language }),
    kind: "read",
    run: async ({ protocol_id, language: lang }, { api }) => {
      const { protocol } = await readProtocol(api, protocol_id);
      return exportToMarkdown(protocolView(protocol, lang), labels(lang), lang);
    },
  }),
  tool({
    name: "get_protocol_section",
    title: "Read a section",
    description: `One section of a protocol, as JSON, in the language given: the value update_protocol_section replaces. Sections:\n${SECTION_KEYS.map((k) => `- ${k}: ${SECTIONS[k]}`).join("\n")}`,
    input: z.object({ protocol_id: protocolId, section: z.enum(SECTION_KEYS as [string, ...string[]]), language }),
    kind: "read",
    run: async ({ protocol_id, section, language: lang }, { api }) => {
      const { protocol } = await readProtocol(api, protocol_id);
      return { section, value: protocolView(protocol, lang)[section as keyof StudyProtocol] ?? null };
    },
  }),
  tool({
    name: "get_protocol_format",
    title: "Protocol format",
    description: "The TypeScript declarations of a protocol document (`StudyProtocol` and every section's type), as Study Designer's code has them: the shapes update_protocol_section expects.",
    input: z.object({}),
    kind: "read",
    run: async () => protocolFormat(),
  }),
  tool({
    name: "get_template_fields",
    title: "Template fields",
    description: "The protocol's template's own pages and their fields: id, label, type, what each takes, whether it is required and filled, and its value. Fields of type 'block' are parts of the app written through their section (the criteria, the variables…); the others are written with set_template_fields.",
    input: z.object({ protocol_id: protocolId, language }),
    kind: "read",
    run: async ({ protocol_id, language: lang }, { api }) => {
      const { protocol } = await readProtocol(api, protocol_id);
      return { template: localizedText(protocolTemplate(protocol).name, lang), pages: fieldsOverview(protocol, lang) };
    },
  }),
  tool({
    name: "get_protocol_sql",
    title: "Protocol SQL",
    description: "The SQL files of the protocol's Scripts page: generated from its criteria, concept sets and variables for its data model (cohort, filtered views, wide format), or as the user edited them.",
    input: z.object({ protocol_id: protocolId }),
    kind: "read",
    run: async ({ protocol_id }, { api }) => {
      const { protocol } = await readProtocol(api, protocol_id);
      const generated = generatedSql(protocol);
      return protocolScripts(protocol).map((s) => ({ name: s.name, generated: s.generated ?? null, edited: s.sql !== undefined, sql: scriptSql(s, generated) }));
    },
  }),

  // ── Writing ──
  tool({
    name: "create_protocol",
    title: "Create a protocol",
    description: "A new protocol, made from a template of the instance's library (list_protocol_templates; the instance's default when none is named), with the template's default texts. The account becomes its owner. Returns its id.",
    input: z.object({
      acronym: z.string().trim().min(1).max(60).describe("A short name, unique among the user's protocols."),
      title: z.string().trim().min(1).max(500),
      description: z.string().max(5000).optional().describe("A few lines on what the protocol is about."),
      template_id: z.string().optional(),
      status: z.string().optional().describe("A status id (get_context lists them); 'draft' by default."),
      version: z.string().optional().describe("'1.0.0' by default."),
      language,
    }),
    kind: "write",
    run: async ({ acronym, title, description, template_id, status, version, language: lang }, { api }) => {
      const [account, templates, existing] = await Promise.all([me(api), library(api, "protocol-templates"), listProtocols(api)]);
      if (isAcronymTaken(existing.readable.map((r) => r.protocol), "", acronym)) throw new Error(`A protocol is already named ${acronym}: choose another acronym.`);
      const entries = templateLibraryOf(bodyText(templates.body));
      const id = template_id ?? preferredTemplateId(entries);
      const item = templateItems(entries).find((i) => i.template.id === id);
      if (template_id && !item) throw new Error(`No template ${template_id} in the library (list_protocol_templates lists them).`);
      // The default template unchanged has no entry: a protocol without a template copy has it.
      const entry = item?.entry;
      const created: StudyProtocol = { ...createDefaultProtocol(), ...authoredBy(parseProfile(JSON.stringify(account.profile ?? {}))) };
      created.generalInfo = { ...created.generalInfo, acronym, title, description: description ?? "", status: status ?? "draft", version: version ?? "1.0.0" };
      if (entry) created.template = structuredClone(currentVersion(entry));
      const protocol = writtenIn(withFieldDefaults(created, protocolTemplate(created), lang), lang);
      const saved = await createProtocol(api, protocol);
      return { id: saved.meta.id, revision: saved.meta.revision, template: localizedText(protocolTemplate(saved.protocol).name, lang) };
    },
  }),
  tool({
    name: "update_protocol_section",
    title: "Replace a section",
    description:
      "Replaces one section of a protocol with the value given (the whole section: read it first with get_protocol_section, change it, send it back), in the language given. " +
      "The other language's texts are kept. The value is read back as Study Designer reads it: a value it would drop or change is refused, with its paths (get_protocol_format gives the shapes). " +
      "New items (variables, concept sets, criteria…) need a unique `id` (new_ids gives some). The user sees the change in their open tab within seconds. " +
      `Sections: ${SECTION_KEYS.join(", ")}. The template's own fields are written with set_template_fields, not here.`,
    input: z.object({
      protocol_id: protocolId,
      section: z.enum(SECTION_KEYS as [string, ...string[]]),
      value: z.unknown().describe("The section's new value, of the section's type (an object, an array or a string)."),
      language,
    }),
    kind: "write",
    idempotent: true,
    run: async ({ protocol_id, section, value, language: lang }, { api }) => {
      const account = await me(api);
      const saved = await editProtocol(api, protocol_id, (stored) => replaceSection(stored, section, value ?? null, { language: lang, by: account.displayName, at: new Date().toISOString() }));
      return { id: saved.meta.id, revision: saved.meta.revision, section, value: protocolView(saved.protocol, lang)[section as keyof StudyProtocol] ?? null };
    },
  }),
  tool({
    name: "set_template_fields",
    title: "Fill template fields",
    description: "Sets the values of the protocol's template fields (get_template_fields lists them, with what each takes), by field id, in the language given; null empties a field. Each value is checked against its field's type (an option id for a choice, YYYY-MM-DD for a date…): if one does not fit, nothing is written.",
    input: z.object({
      protocol_id: protocolId,
      values: z.record(z.string(), z.unknown()).describe("Field id → value."),
      language,
    }),
    kind: "write",
    idempotent: true,
    run: async ({ protocol_id, values, language: lang }, { api }) => {
      const account = await me(api);
      const saved = await editProtocol(api, protocol_id, (stored) => setFields(stored, values, { language: lang, by: account.displayName, at: new Date().toISOString() }));
      const fields = fieldsOverview(saved.protocol, lang).flatMap((p) => p.fields).filter((f) => f.id in values);
      return { id: saved.meta.id, revision: saved.meta.revision, fields: fields.map((f) => ({ id: f.id, filled: f.filled, value: f.value })) };
    },
  }),
  tool({
    name: "new_ids",
    title: "New ids",
    description: "Unique ids for new items of a protocol (a variable, a concept set, a criterion, a phase…).",
    input: z.object({ count: z.number().int().min(1).max(50).default(1) }),
    kind: "read",
    run: async ({ count }) => Array.from({ length: count }, () => generateId()),
  }),

  // ── Vocabularies ──
  tool({
    name: "search_concepts",
    title: "Search concepts",
    description: "Searches the OMOP vocabularies imported on the instance (SNOMED, LOINC, RxNorm, ICD10…) by words or code: concept id, name, vocabulary, domain, concept class, code, standard ('S'), classification ('C') or not. Use the concepts found in a protocol's concept sets.",
    input: z.object({
      query: z.string().min(1).max(500),
      vocabularies: z.array(z.string()).optional().describe("Vocabulary ids to search in (list_vocabularies)."),
      domains: z.array(z.string()).optional().describe("OMOP domains: Condition, Drug, Measurement, Procedure, Observation, Device…"),
      standard: z.array(z.enum(["S", "C", ""])).optional().describe("'S' standard, 'C' classification, '' non-standard."),
      limit: z.number().int().min(1).max(200).default(30),
    }),
    kind: "read",
    run: async ({ query, vocabularies, domains, standard, limit }, { api }) => api.get("/concepts", { q: query, vocabulary: vocabularies, domain: domains, standard, limit }),
  }),
  tool({
    name: "get_concept",
    title: "Concept",
    description: "One OMOP concept of the instance's vocabularies, by its concept id: its details and relationships.",
    input: z.object({ concept_id: z.number().int() }),
    kind: "read",
    run: async ({ concept_id }, { api }) => api.get(`/concepts/${concept_id}`),
  }),
  tool({
    name: "list_vocabularies",
    title: "Vocabularies",
    description: "The OMOP vocabularies imported on the instance, with their versions and number of concepts.",
    input: z.object({}),
    kind: "read",
    run: async (_args, { api }) => api.get("/vocabularies"),
  }),
  tool({
    name: "list_dictionary_concept_sets",
    title: "Dictionary concept sets",
    description: "Concept sets of the data dictionaries imported on the instance (ready-made sets: a lab test, a drug class…): id, name, category, dictionary, number of concepts. A set is copied into a protocol's conceptSets section.",
    input: z.object({ search: z.string().optional().describe("Words the name or category must contain."), dictionary: z.string().optional(), language, limit: z.number().int().min(1).max(500).default(100) }),
    kind: "read",
    run: async ({ search, dictionary, language: lang, limit }, { api }) => {
      const sets = (await api.get<unknown[]>("/dictionaries/concept-sets", { dictionary })).map((s) => normalizeConceptSet(s));
      const words = (search ?? "").toLowerCase().split(/\s+/).filter(Boolean);
      const found = sets.map((s) => conceptSetLine(s, lang)).filter((s) => words.every((w) => `${s.name} ${s.category ?? ""}`.toLowerCase().includes(w)));
      return { total: found.length, sets: found.slice(0, limit) };
    },
  }),
  tool({
    name: "get_dictionary_concept_set",
    title: "Dictionary concept set",
    description: "One concept set of the instance's data dictionaries, in full (its concepts and metadata), to copy into a protocol's conceptSets section (with a new id).",
    input: z.object({ concept_set_id: z.string().min(1), dictionary: z.string().optional() }),
    kind: "read",
    run: async ({ concept_set_id, dictionary }, { api }) => {
      const sets = (await api.get<unknown[]>("/dictionaries/concept-sets", { dictionary })).map((s) => normalizeConceptSet(s));
      const set = sets.find((s) => s.id === concept_set_id);
      if (!set) throw new Error(`No concept set ${concept_set_id} in the instance's dictionaries.`);
      return set;
    },
  }),

  // ── Libraries ──
  tool({
    name: "list_protocol_templates",
    title: "Protocol templates",
    description: "The templates of the instance's library a protocol is made from: id, name, version, description, its pages, and which one is used by default.",
    input: z.object({ language }),
    kind: "read",
    run: async ({ language: lang }, { api }) => {
      const entries = templateLibraryOf(bodyText((await library(api, "protocol-templates")).body));
      const preferred = preferredTemplateId(entries);
      return templateItems(entries).map(({ template }) => ({
        id: template.id,
        name: localizedText(template.name, lang),
        version: template.version,
        description: localizedText(template.description, lang),
        default: template.id === preferred || undefined,
        pages: template.sections.map((s) => localizedText(s.label, lang)),
      }));
    },
  }),
  tool({
    name: "get_library",
    title: "Library",
    description: "One of the instance's libraries, as stored: people (authors), organizations, data-models, cost-tables, badge-categories, protocol-statuses, member-functions. Read only.",
    input: z.object({ kind: z.enum(["people", "organizations", "data-models", "cost-tables", "badge-categories", "protocol-statuses", "member-functions"]) }),
    kind: "read",
    run: async ({ kind }, { api }) => bounded((await library(api, kind)).body),
  }),
];
