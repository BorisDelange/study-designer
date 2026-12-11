import { useStudyDesigner } from "../context/StudyDesignerContext";
import CriteriaPanel from "../criteria/CriteriaPanel";
import { FormSelect, FormField } from "../ui/FormField";
import type { CriteriaGroupNode, StatisticalUnit } from "@/lib/study-designer/types";

export default function CriteriaSection() {
  const { activeProject, dispatch, state, t } = useStudyDesigner();
  if (!activeProject) return null;

  const tree = activeProject.criteria;
  const readOnly = !state.editMode;

  function updateTree(newTree: CriteriaGroupNode) {
    dispatch({
      type: "UPDATE_SECTION",
      projectId: activeProject!.id,
      section: "criteria",
      data: newTree,
    });
  }

  function updateStatisticalUnit(value: string) {
    dispatch({
      type: "UPDATE_SECTION",
      projectId: activeProject!.id,
      section: "statisticalUnit",
      data: value as StatisticalUnit,
    });
  }

  const statisticalUnitOptions = [
    { value: "patient", label: t("sd.criteria.statisticalUnit.patient") },
    { value: "visit", label: t("sd.criteria.statisticalUnit.visit") },
    { value: "visit_detail", label: t("sd.criteria.statisticalUnit.visit_detail") },
    { value: "event", label: t("sd.criteria.statisticalUnit.event") },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-foreground">
          {t("sd.criteria.title")}
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          {t("sd.criteria.desc")}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div>
          <FormSelect
            inline
            label={t("sd.criteria.statisticalUnit")}
            value={activeProject.statisticalUnit}
            onChange={updateStatisticalUnit}
            options={statisticalUnitOptions}
            tooltip={t("sd.criteria.statisticalUnitTooltip")}
            readOnly={readOnly}
          />
        </div>
        {activeProject.statisticalUnit === "event" && (
          <div className="min-w-64 flex-1 max-w-md">
            <FormField
              label={t("sd.criteria.eventDescription")}
              value={activeProject.eventDescription || ""}
              onChange={(v) =>
                dispatch({
                  type: "UPDATE_SECTION",
                  projectId: activeProject!.id,
                  section: "eventDescription",
                  data: v,
                })
              }
              placeholder={t("sd.criteria.eventDescriptionPlaceholder")}
              readOnly={readOnly}
            />
          </div>
        )}
      </div>

      <div className="rounded-lg border border-border bg-card p-6">
        <CriteriaPanel
          tree={tree}
          onChange={updateTree}
          t={t}
          readOnly={readOnly}
        />
      </div>
    </div>
  );
}
