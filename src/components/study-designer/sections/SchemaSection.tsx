import { useStudyDesigner } from "../context/StudyDesignerContext";
import SchemaMappingEditor from "../schema/SchemaMappingEditor";

export default function SchemaSection() {
  const { t } = useStudyDesigner();

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-foreground">
          {t("sd.schema.title")}
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          {t("sd.schema.desc")}
        </p>
      </div>
      <SchemaMappingEditor />
    </div>
  );
}
