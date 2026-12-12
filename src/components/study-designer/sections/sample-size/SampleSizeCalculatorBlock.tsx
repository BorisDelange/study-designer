import { useContext } from "react";
import { useStudyDesigner } from "../../context/StudyDesignerContext";
import { PageTabsContext } from "../../ui/SectionHeader";
import { SampleSizeCalculator } from "./SampleSizeCalculator";

/**
 * The sample size calculator, a block of the Sample size page (`template-builtins.ts`), shown
 * while editing: a result inserted lands at the end of the justification text, whose tab shows.
 */
export function SampleSizeCalculatorBlock() {
  const { activeProject, dispatch, state, t } = useStudyDesigner();
  const tabs = useContext(PageTabsContext);
  if (!activeProject || !state.editMode) return null;
  const data = activeProject.sampleSize;
  function handleInsert(markdown: string) {
    dispatch({ type: "UPDATE_SECTION", projectId: activeProject!.id, section: "sampleSize", data: { ...data, content: data.content ? data.content + "\n\n" + markdown : markdown } });
    tabs?.showTarget("sampleSize.content");
  }
  return <SampleSizeCalculator t={t} onInsert={handleInsert} />;
}
