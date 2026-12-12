import { useStudyDesigner } from "./context/StudyDesignerContext";
import SummarySection from "./sections/SummarySection";
import FieldsSection from "./sections/FieldsSection";
import { fieldsPage, protocolTemplate } from "@/lib/study-designer/protocol-template";

/**
 * The page open: the Summary, else the template's page of that id (its fields and the app's
 * blocks); a page the template lacks opens the Summary.
 */
export default function SectionRouter(_: { locale: string }) {
  const { state, activeProject } = useStudyDesigner();
  if (state.activeSectionId !== "summary" && activeProject && fieldsPage(protocolTemplate(activeProject), state.activeSectionId)) {
    return <FieldsSection pageId={state.activeSectionId} />;
  }
  return <SummarySection />;
}
