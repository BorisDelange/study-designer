import { useState, type ReactNode } from "react";
import { Columns3 } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { mappingRelations, type RelationBlock, type RelationClass } from "@/lib/study-designer/data-model-view";
import type { SchemaMapping } from "@/lib/study-designer/types";
import { cn } from "@/lib/utils";

interface DataModelMappingViewProps {
  mapping: SchemaMapping;
  t: (key: string) => string;
}

type SectionId = "patient" | "stays" | "concepts" | "events";

/** One colour per clinical subject, as in Linkr's mapping: the block's header and the tab's dot. */
const TONES: Record<RelationClass, { header: string; dot: string }> = {
  patient: { header: "border-sky-500/20 bg-sky-500/10", dot: "bg-sky-500" },
  visit: { header: "border-violet-500/20 bg-violet-500/10", dot: "bg-violet-500" },
  concept: { header: "border-emerald-500/20 bg-emerald-500/10", dot: "bg-emerald-500" },
  event: { header: "border-rose-500/20 bg-rose-500/10", dot: "bg-rose-500" },
};

const GENDERS = [
  ["male", "sd.schema.genderMale"],
  ["female", "sd.schema.genderFemale"],
  ["unknown", "sd.schema.genderUnknown"],
] as const;

const BLOCK_GRID = "grid grid-cols-1 gap-4 xl:grid-cols-2";

function MicroLabel({ children }: { children: ReactNode }) {
  return <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">{children}</span>;
}

const Dot = ({ cls }: { cls: RelationClass }) => <span aria-hidden className={cn("size-2 shrink-0 rounded-full", TONES[cls].dot)} />;

function Relation({ block, name, title = name, t, children }: { block: RelationBlock; name: string; title?: ReactNode; t: (key: string) => string; children?: ReactNode }) {
  return (
    <div role="group" aria-label={name} className="flex h-full flex-col overflow-hidden rounded-md border bg-card">
      <div className={cn("flex min-h-10 items-center gap-2 border-b px-3 py-2", TONES[block.cls].header)}>
        <span className="truncate text-xs font-medium">{title}</span>
      </div>
      <div className="space-y-3 px-3 py-2">
        <div className="grid grid-cols-[100px_1fr] items-center gap-2">
          <MicroLabel>{t("sd.schema.table")}</MicroLabel>
          <code className="truncate text-xs">{block.table || "—"}</code>
        </div>
        <div className="space-y-1">
          <MicroLabel>{t("sd.schema.columns")}</MicroLabel>
          {block.fields.map((f) => (
            <div key={f.name} className="grid grid-cols-[150px_1fr] items-center gap-2">
              <code className="truncate text-xs">{f.name}</code>
              <code className="flex min-w-0 items-center gap-1 text-xs">
                <Columns3 size={11} className="shrink-0 text-muted-foreground" />
                <span className="truncate">{f.column}</span>
              </code>
            </div>
          ))}
        </div>
        {children}
      </div>
    </div>
  );
}

function NotMapped({ title, t }: { title: string; t: (key: string) => string }) {
  return (
    <div className="flex h-full flex-col justify-center rounded-md border border-dashed px-3 py-4 text-center">
      <p className="text-xs font-medium">{title}</p>
      <p className="mt-1 text-xs text-muted-foreground">{t("sd.schema.notMapped")}</p>
    </div>
  );
}

/**
 * A data model's mapping, read-only, as Linkr shows a schema's: one block per
 * relation (patients, stays, concept dictionaries, event tables), each with its
 * table and its columns under Linkr's names, grouped by subject behind tabs.
 */
export default function DataModelMappingView({ mapping, t }: DataModelMappingViewProps) {
  const [tab, setTab] = useState<"all" | SectionId>("all");
  const r = mappingRelations(mapping);
  const gender = mapping.genderValues;
  const none = <p className="col-span-full text-xs text-muted-foreground">{t("sd.schema.noneYet")}</p>;

  const sections: { id: SectionId; cls: RelationClass; label: string; blocks: ReactNode }[] = [
    {
      id: "patient",
      cls: "patient",
      label: t("sd.schema.sectionPatients"),
      blocks: r.patient ? (
        <Relation block={r.patient} name={t("sd.schema.patientTable")} t={t}>
          {(gender.male || gender.female || gender.unknown) && (
            <div className="space-y-1 border-t pt-2">
              <MicroLabel>{t("sd.schema.genderValues")}</MicroLabel>
              <div className="grid grid-cols-3 gap-2">
                {GENDERS.map(([k, label]) => (
                  <div key={k} className="space-y-0.5">
                    <span className="text-[10px] text-muted-foreground">{t(label)}</span>
                    <code className="block text-xs">{gender[k] || "—"}</code>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Relation>
      ) : (
        <NotMapped title={t("sd.schema.patientTable")} t={t} />
      ),
    },
    {
      id: "stays",
      cls: "visit",
      label: t("sd.schema.sectionStays"),
      blocks: r.visit ? <Relation block={r.visit} name={t("sd.schema.visitTable")} t={t} /> : <NotMapped title={t("sd.schema.visitTable")} t={t} />,
    },
    {
      id: "concepts",
      cls: "concept",
      label: t("sd.schema.sectionConcepts"),
      blocks: r.concepts.length === 0
        ? none
        : r.concepts.map((b, i) => (
            <Relation
              key={b.key}
              block={b}
              name={b.label}
              t={t}
              title={
                <>
                  {b.label}
                  {i === 0 && <span className="ml-1 text-[10px] text-muted-foreground">({t("sd.schema.defaultDictionary")})</span>}
                </>
              }
            />
          )),
    },
    {
      id: "events",
      cls: "event",
      label: t("sd.schema.sectionEvents"),
      blocks: r.events.length === 0 ? none : r.events.map((b) => <Relation key={b.key} block={b} name={b.label} t={t} />),
    },
  ];

  return (
    <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)} data-testid="data-model-mapping">
      <TabsList>
        <TabsTrigger value="all" className="px-3">{t("sd.schema.sectionAll")}</TabsTrigger>
        {sections.map((s) => (
          <TabsTrigger key={s.id} value={s.id} className="gap-1.5 px-3">
            <Dot cls={s.cls} />
            {s.label}
          </TabsTrigger>
        ))}
      </TabsList>

      <TabsContent value="all" className="space-y-6">
        {sections.map((s) => (
          <section key={s.id} aria-label={s.label} className="space-y-2">
            <div className="flex items-center gap-1.5">
              <Dot cls={s.cls} />
              <h3 className="text-sm font-semibold">{s.label}</h3>
            </div>
            <div className={BLOCK_GRID}>{s.blocks}</div>
          </section>
        ))}
      </TabsContent>
      {sections.map((s) => (
        <TabsContent key={s.id} value={s.id} className={BLOCK_GRID}>
          {s.blocks}
        </TabsContent>
      ))}
    </Tabs>
  );
}
