import { useEffect, useRef, type MouseEvent } from "react";
import { ArrowLeft, BookOpen, Download, History, Info, Rows3, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageContainer, PageHeader } from "@/components/ui/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUrlTab } from "@/hooks/use-url-tab";
import { costTableName, currentCostVersion, hasUnpublishedCostChanges, type CostTable, type LibraryCostTable } from "@/lib/study-designer/cost-references";
import type { Organization } from "@/lib/study-designer/organization-library";
import { MarkdownEditor } from "../ui/MarkdownEditor";
import CostInfoPanel from "./CostInfoPanel";
import CostRowsEditor from "./CostRowsEditor";
import CostVersionsPanel from "./CostVersionsPanel";
import { COST_KIND_LOOK } from "./cost-kinds";
import { validityText } from "./CostTableCard";

const TABS = ["rows", "info", "readme", "versions"] as const;
type CostTab = (typeof TABS)[number];

interface CostTablePageProps {
  /** Undefined when the address names a table this list does not hold. */
  entry: LibraryCostTable | undefined;
  listHref: string;
  onBack: () => void;
  onChange: (table: CostTable) => void;
  onPublish: (version: string) => void;
  onExport: () => void;
  onDelete: () => void;
  organizations: Organization[];
  t: (key: string) => string;
  locale: string;
}

/**
 * A cost table's own page, opened from the list at `?table=`: its rows edited in place (the
 * kind's editor), what it is and where its figures come from, its README, its versions. Every
 * change is kept at once in the draft; *Publish* makes it a version.
 */
export default function CostTablePage({ entry, listHref, onBack, onChange, onPublish, onExport, onDelete, organizations, t, locale }: CostTablePageProps) {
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
        actions={
          entry && (
            <>
              <Button variant="outline" className="gap-1" onClick={onExport}>
                <Download size={14} />
                {t("sd.cost.export")}
              </Button>
              <Button variant="outline" className="gap-1 text-destructive hover:text-destructive" onClick={onDelete}>
                <Trash2 size={14} />
                {t("sd.ptpl.delete")}
              </Button>
            </>
          )
        }
      />

      {!entry || !table ? (
        <p className="mt-1 text-sm text-muted-foreground">{t("sd.cost.notFoundDesc")}</p>
      ) : (
        <>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <Badge variant="secondary">{t(COST_KIND_LOOK[table.kind].label)}</Badge>
            <Badge variant="outline">{t(`sd.cost.currency.${table.currency}`)}</Badge>
            <Badge variant="outline">v{currentCostVersion(entry).version}</Badge>
            {hasUnpublishedCostChanges(entry) && entry.versions.length > 0 && <Badge variant="outline" className="border-amber-500/50 text-amber-700 dark:text-amber-400">{t("sd.ptpl.changed")}</Badge>}
            {validity && <span className="ml-1">{validity}</span>}
          </div>

          <Tabs value={tab} onValueChange={(v) => setTab(v as CostTab)} className="mt-6">
            <TabsList variant="line" className="self-start!">
              <TabsTrigger value="rows" className="gap-1.5">
                <Rows3 size={14} />
                {t("sd.cost.tabRows")}
              </TabsTrigger>
              <TabsTrigger value="info" className="gap-1.5">
                <Info size={14} />
                {t("sd.cost.tabInfo")}
              </TabsTrigger>
              <TabsTrigger value="readme" className="gap-1.5">
                <BookOpen size={14} />
                README
              </TabsTrigger>
              <TabsTrigger value="versions" className="gap-1.5">
                <History size={14} />
                {t("sd.cost.tabVersions")}
              </TabsTrigger>
            </TabsList>
            <TabsContent value="rows" className="pt-4">
              <CostRowsEditor table={table} onChange={onChange} t={t} locale={locale} />
            </TabsContent>
            <TabsContent value="info" className="pt-4">
              <CostInfoPanel table={table} onChange={onChange} organizations={organizations} t={t} locale={locale} />
            </TabsContent>
            <TabsContent value="readme" className="max-w-4xl pt-4">
              <MarkdownEditor label="README" hideLabel value={table.readme ?? ""} onChange={(readme) => onChange({ ...table, readme: readme || undefined })} minRows={12} placeholder={t("sd.cost.readmePlaceholder")} />
            </TabsContent>
            <TabsContent value="versions" className="pt-4">
              <CostVersionsPanel entry={entry} onPublish={onPublish} t={t} locale={locale} />
            </TabsContent>
          </Tabs>
        </>
      )}
    </PageContainer>
  );
}
