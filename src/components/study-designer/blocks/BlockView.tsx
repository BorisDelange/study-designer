import type { BlockId } from "@/lib/study-designer/template-builtins";
import { AuthorsBlock, IdentityBlock, StatusBlock, StudyObjectiveBlock, StudyPeriodBlock, StudyTypeBlock, VersionBlock } from "../sections/general-info/blocks";
import AnalysesBlock from "../analysis/AnalysesBlock";
import { SampleSizeCalculatorBlock } from "../sections/sample-size/SampleSizeCalculatorBlock";
import SchemaSection from "../sections/SchemaSection";
import ConceptSetsSection from "../sections/ConceptSetsSection";
import CriteriaSection from "../sections/CriteriaSection";
import VariablesSection from "../sections/VariablesSection";
import DataCollectionSection from "../sections/DataCollectionSection";
import TimelineSection from "../sections/TimelineSection";
import ReferencesSection from "../sections/ReferencesSection";
import AttachmentsSection from "../sections/AttachmentsSection";
import ScriptsSection from "../sections/ScriptsSection";
import ExportSection from "../sections/ExportSection";
import BudgetBlock from "../budget/BudgetBlock";
import type { TemplateField } from "@/lib/study-designer/template-fields";

/** One of the app's blocks, as a protocol's page holds it (`template-builtins.ts`); `field`, the template's (the budget's settings). */
export function BlockView({ block, label, help, locale, field }: { block: BlockId; label?: string; help?: string; locale: string; field?: TemplateField }) {
  const props = { label: label || undefined, help: help || undefined, locale };
  switch (block) {
    case "identity":
      return <IdentityBlock {...props} />;
    case "study-type":
      return <StudyTypeBlock {...props} />;
    case "study-objective":
      return <StudyObjectiveBlock {...props} />;
    case "status":
      return <StatusBlock {...props} />;
    case "version":
      return <VersionBlock {...props} />;
    case "study-period":
      return <StudyPeriodBlock {...props} />;
    case "authors":
      return <AuthorsBlock {...props} />;
    case "analyses":
      return <AnalysesBlock />;
    case "sample-size-calculator":
      return <SampleSizeCalculatorBlock />;
    case "schema":
      return <SchemaSection />;
    case "concept-sets":
      return <ConceptSetsSection locale={locale} />;
    case "criteria":
      return <CriteriaSection />;
    case "variables":
      return <VariablesSection locale={locale} />;
    case "data-collection":
      return <DataCollectionSection />;
    case "timeline":
      return <TimelineSection locale={locale} />;
    case "references":
      return <ReferencesSection />;
    case "attachments":
      return <AttachmentsSection />;
    case "scripts":
      return <ScriptsSection locale={locale} />;
    case "export":
      return <ExportSection />;
    case "budget":
      return <BudgetBlock field={field} {...props} />;
  }
}
