import { useEffect, useRef, type MouseEvent } from "react";
import { ArrowLeft, Banknote, BookOpen, Coins, Download, Pencil, Scale, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { PageContainer, PageHeader } from "@/components/ui/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUrlTab } from "@/hooks/use-url-tab";
import { costTableName, type CostTable, type LibraryCostTable } from "@/lib/study-designer/cost-references";
import { localizedText as costText } from "@/lib/study-designer/protocol-template";
import { EntityLicensePanel } from "../ui/EntityLicensePanel";
import { AttachmentsStoreProvider } from "../context/AttachmentsContext";
import { releaseEntityAttachments } from "@/lib/study-designer/archive-store";
import { EntityReadmePanel } from "../ui/EntityReadmePanel";
import { HeaderEntityChip } from "../ui/HeaderEntityChip";
import CostRowsEditor from "./CostRowsEditor";
import { validityText } from "./CostTableCard";

const TABS = ["rows", "readme", "license"] as const;
type CostTab = (typeof TABS)[number];

interface CostTablePageProps {
  /** Undefined when the address names a table this list does not hold. */
  entry: LibraryCostTable | undefined;
  listHref: string;
  onBack: () => void;
  onChange: (table: CostTable) => void;
  onExport: () => void;
  onDelete: () => void;
  /** Opens its dialog: name, currency, organisation, sources, version, validity. */
  onEdit: () => void;
  t: (key: string) => string;
  locale: string;
}

/**
 * A cost table's own page, opened from the list at `?table=`: its rows edited in place (one
 * table, each row its nature and period), its README and its licence, as Linkr's entity tabs. What it is (name,
 * currency, organisation, sources, version, validity) is edited from its chip in the header,
 * *Edit*, in its dialog, as an open template's. Every change is kept at once.
 */
export default function CostTablePage({ entry, listHref, onBack, onChange, onExport, onDelete, onEdit, t, locale }: CostTablePageProps) {
  const [tab, setTab] = useUrlTab<CostTab>({ key: "cost-table", tabs: TABS, defaultTab: "rows" });
  const titleRef = useRef<HTMLSpanElement>(null);
  const table = entry?.table;
  const name = table ? costTableName(table, locale) || t("sd.ptpl.unnamed") : t("sd.cost.notFound");

  useEffect(() => {
    titleRef.current?.focus();
  }, [table?.id]);

  useEffect(() => {
    if (!table) return;
    const previous = document.title;
    document.title = `${name} · ${previous}`;
    return () => {
      document.title = previous;
    };
  }, [name, table]);

  const back = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    onBack();
  };

  const validity = table ? validityText(table.validFrom, table.validTo, locale) : "";

  return (
    <PageContainer width="wide">
      <PageHeader
        above={
          <a href={listHref} onClick={back} className="inline-flex items-center gap-1 text-xs text-muted-foreground no-underline transition-colors hover:text-foreground">
            <ArrowLeft size={13} />
            {t("sd.cost.back")}
          </a>
        }
        title={
          <span ref={titleRef} tabIndex={-1} className="outline-none">
            {name}
          </span>
        }
      />
      {/* As an open template's: what it is is edited from its chip in the header. */}
      {entry && (
        <HeaderEntityChip
          icon={Coins}
          name={name}
          menuLabel={t("sd.cost.menuLabel").replace("{name}", name)}
          actions={[
            { label: t("sd.cost.edit"), icon: Pencil, onClick: onEdit },
            { label: t("sd.cost.export"), icon: Download, onClick: onExport },
            { label: t("sd.ptpl.delete"), icon: Trash2, onClick: onDelete, destructive: true },
          ]}
        />
      )}

      {!entry || !table ? (
        <p className="mt-1 text-sm text-muted-foreground">{t("sd.cost.notFoundDesc")}</p>
      ) : (
        <>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <Badge variant="outline">{t(`sd.cost.currency.${table.currency}`)}</Badge>
            <Badge variant="outline">v{table.version}</Badge>
            {validity && <span className="ml-1">{validity}</span>}
          </div>
          {table.description && costText(table.description, locale) && <p className="mt-1 text-sm text-muted-foreground">{costText(table.description, locale)}</p>}
          {table.sources.length > 0 && (
            <p className="mt-1 flex flex-wrap items-center gap-x-1 text-xs text-muted-foreground">
              <span>{t("sd.cost.sourcesLabel")}</span>
              {table.sources.map((s, i) => (
                <span key={s.id}>
                  {i + 1}.{" "}
                  {s.url && /^https?:\/\//.test(s.url) ? (
                    <a href={s.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-foreground">
                      {s.title || s.url}
                    </a>
                  ) : (
                    s.title
                  )}
                  {i < table.sources.length - 1 && t("sd.cost.sourceSeparator")}
                </span>
              ))}
            </p>
          )}

          <Tabs value={tab} onValueChange={(v) => setTab(v as CostTab)} className="mt-6">
            <TabsList variant="line" className="self-start!">
              <TabsTrigger value="rows" className="gap-1.5">
                <Banknote size={14} />
                {t("sd.cost.tabRows")}
              </TabsTrigger>
              <TabsTrigger value="readme" className="gap-1.5">
                <BookOpen size={14} />
                README
              </TabsTrigger>
              <TabsTrigger value="license" className="gap-1.5">
                <Scale size={14} />
                {t("sd.summary.tabLicense")}
              </TabsTrigger>
            </TabsList>
            <TabsContent value="rows" className="pt-4">
              <CostRowsEditor key={table.id} table={table} onChange={onChange} t={t} locale={locale} />
            </TabsContent>
            <TabsContent value="readme" className="flex min-h-[70vh] flex-col pt-4">
              <AttachmentsStoreProvider
                attachments={table.attachments ?? []}
                onChange={(attachments) => onChange({ ...table, attachments: attachments.length ? attachments : undefined })}
                // After the table is saved without it: its bytes go once nothing holds them.
                onRemoved={(id) => setTimeout(() => void releaseEntityAttachments([id]))}
              >
                <EntityReadmePanel value={table.readme} onSave={(readme) => onChange({ ...table, readme })} placeholder={t("sd.cost.readmePlaceholder")} emptyText={t("sd.readme.empty")} />
              </AttachmentsStoreProvider>
            </TabsContent>
            <TabsContent value="license" className="flex min-h-[70vh] flex-col pt-4">
              <EntityLicensePanel license={table.license} onChange={(license) => onChange({ ...table, license })} />
            </TabsContent>
          </Tabs>
        </>
      )}
    </PageContainer>
  );
}
