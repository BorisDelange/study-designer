import { useEffect, useMemo, useRef, type MouseEvent } from "react";
import { AlertTriangle, ArrowLeft, Download, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageContainer, PageHeader } from "@/components/ui/page-header";
import { fromLinkrMapping } from "@/lib/study-designer/linkr-schema";
import type { SchemaPresetSaved } from "@/lib/study-designer/types";
import DataModelMappingView from "../schema/DataModelMappingView";
import LinkrEditingNote from "./LinkrEditingNote";

interface DataModelPageProps {
  /** Undefined when the address names a model this browser does not hold. */
  model: SchemaPresetSaved | undefined;
  /** The list's address, for the back link. */
  listHref: string;
  onBack: () => void;
  onExport: (model: SchemaPresetSaved) => void;
  onDelete: (model: SchemaPresetSaved) => void;
  t: (key: string) => string;
  locale: string;
}

/** True when a model from Linkr holds parts Study Designer does not show (kept for its export). */
function linkrPartial(model: SchemaPresetSaved): boolean {
  const mapping = model.linkr?.mapping;
  return !!mapping && fromLinkrMapping(mapping, model.id, model.label).unsupported.length > 0;
}

/**
 * A data model's own page, read-only: its mapping as Linkr shows it, its actions
 * (export for Linkr, delete), and where to change it (Linkr). Opened from the list at
 * `?model=`; the back link and the browser's Back return to the list.
 */
export default function DataModelPage({ model, listHref, onBack, onExport, onDelete, t, locale }: DataModelPageProps) {
  const titleRef = useRef<HTMLSpanElement>(null);
  const partial = useMemo(() => (model ? linkrPartial(model) : false), [model]);

  // A new page for a screen reader and the keyboard: focus starts at its title.
  useEffect(() => {
    titleRef.current?.focus();
  }, [model?.id]);

  useEffect(() => {
    if (!model) return;
    const previous = document.title;
    document.title = `${model.label} · ${previous}`;
    return () => {
      document.title = previous;
    };
  }, [model?.label]);

  const back = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    onBack();
  };

  return (
    <PageContainer width="wide">
      <PageHeader
        above={
          <a
            href={listHref}
            onClick={back}
            className="inline-flex items-center gap-1 text-xs text-muted-foreground no-underline transition-colors hover:text-foreground"
          >
            <ArrowLeft size={13} />
            {t("sd.dataModels.back")}
          </a>
        }
        title={
          <span ref={titleRef} tabIndex={-1} className="outline-none">
            {model?.label ?? t("sd.dataModels.notFound")}
          </span>
        }
        actions={
          model && (
            <>
              <Button variant="outline" className="gap-1" onClick={() => onExport(model)}>
                <Download size={14} />
                {t("sd.schema.exportForLinkr")}
              </Button>
              <Button variant="outline" className="gap-1 text-destructive hover:text-destructive" onClick={() => onDelete(model)}>
                <Trash2 size={14} />
                {t("sd.dataModels.delete")}
              </Button>
            </>
          )
        }
      />

      {model ? (
        <>
          <LinkrEditingNote t={t} locale={locale} className="mt-4" />
          {partial && (
            <div role="note" className="mt-2 flex items-start gap-2 rounded-md border border-warning/40 bg-warning/5 px-3 py-2 text-sm">
              <AlertTriangle size={16} className="mt-0.5 shrink-0 text-warning" />
              <p className="whitespace-pre-line">{t("sd.schema.importedPartial")}</p>
            </div>
          )}
          <section aria-labelledby="data-model-mapping-title" className="mt-6">
            <h2 id="data-model-mapping-title" className="sr-only">{t("sd.dataModels.summaryTitle")}</h2>
            <DataModelMappingView mapping={model.mapping} t={t} />
          </section>
        </>
      ) : (
        <p className="mt-1 text-sm text-muted-foreground">{t("sd.dataModels.notFoundDesc")}</p>
      )}
    </PageContainer>
  );
}
