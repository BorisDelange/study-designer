import { useStudyDesigner } from "./context/StudyDesignerContext";
import GeneralInfoSection from "./sections/GeneralInfoSection";
import ContextSection from "./sections/ContextSection";
import ObjectivesSection from "./sections/ObjectivesSection";
import CriteriaSection from "./sections/CriteriaSection";
import VariablesSection from "./sections/VariablesSection";
import AnalysisSection from "./sections/AnalysisSection";
import TimelineSection from "./sections/TimelineSection";
import DataSourcesSection from "./sections/DataSourcesSection";
import SchemaSection from "./sections/SchemaSection";
import ConceptSetsSection from "./sections/ConceptSetsSection";
import ScriptsSection from "./sections/ScriptsSection";
import RegulatorySection from "./sections/RegulatorySection";
import SampleSizeSection from "./sections/SampleSizeSection";
import MissingDataSection from "./sections/MissingDataSection";
import ReferencesSection from "./sections/ReferencesSection";
import CustomSectionsSection from "./sections/CustomSectionsSection";
import ExportSection from "./sections/ExportSection";
import DataCollectionSection from "./sections/DataCollectionSection";
import AttachmentsSection from "./sections/AttachmentsSection";
import SummarySection from "./sections/SummarySection";
import FieldsSection from "./sections/FieldsSection";
import { fieldsPage, protocolTemplate } from "@/lib/study-designer/protocol-template";

export default function SectionRouter({ locale }: { locale: string }) {
  const { state, activeProject } = useStudyDesigner();

  switch (state.activeSectionId) {
    case "summary":
      return <SummarySection />;
    case "general-info":
      return <GeneralInfoSection locale={locale} />;
    case "context":
      return <ContextSection />;
    case "objectives":
      return <ObjectivesSection />;
    case "criteria":
      return <CriteriaSection />;
    case "variables":
      return <VariablesSection locale={locale} />;
    case "analysis":
      return <AnalysisSection />;
    case "timeline":
      return <TimelineSection locale={locale} />;
    case "data-sources":
      return <DataSourcesSection />;
    case "schema":
      return <SchemaSection />;
    case "concept-sets":
      return <ConceptSetsSection locale={locale} />;
    case "scripts":
      return <ScriptsSection locale={locale} />;
    case "regulatory":
      return <RegulatorySection />;
    case "sample-size":
      return <SampleSizeSection />;
    case "missing-data":
      return <MissingDataSection />;
    case "references":
      return <ReferencesSection />;
    case "custom-sections":
      return <CustomSectionsSection />;
    case "data-collection":
      return <DataCollectionSection />;
    case "attachments":
      return <AttachmentsSection />;
    case "export":
      return <ExportSection />;
    default:
      // A page of the protocol's template's own, made of fields.
      if (activeProject && fieldsPage(protocolTemplate(activeProject), state.activeSectionId)) return <FieldsSection pageId={state.activeSectionId} />;
      return <GeneralInfoSection locale={locale} />;
  }
}
