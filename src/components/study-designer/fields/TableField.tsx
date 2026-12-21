import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { INPUT_CLASS } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { generateId } from "@/lib/study-designer/defaults";
import { fieldText, tableCellText, type TableRow, type TemplateField } from "@/lib/study-designer/template-fields";
import { useConfirmDelete } from "../ui/useConfirmDelete";
import { EMPTY } from "./empty-value";

/** A table field: its columns from the template, rows added and removed. */
export default function TableField({
  field,
  rows,
  onChange,
  readOnly,
  label,
  t,
  locale,
}: {
  field: TemplateField;
  rows: TableRow[];
  onChange: (rows: TableRow[] | undefined) => void;
  readOnly: boolean;
  label: string;
  t: (key: string) => string;
  locale: string;
}) {
  const { confirmDelete, dialog } = useConfirmDelete(t);
  const columns = field.columns ?? [];
  if (readOnly && rows.length === 0) return EMPTY;
  const setCell = (rowId: string, columnId: string, v: string) =>
    onChange(rows.map((r) => (r.id === rowId ? { ...r, cells: { ...r.cells, [columnId]: v } } : r)));
  const full = field.maxRows !== undefined && rows.length >= field.maxRows;
  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-md border border-border">
        <table className="w-full text-sm" aria-label={label}>
          <thead className="bg-muted/50">
            <tr>
              {columns.map((c) => (
                <th key={c.id} scope="col" className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">
                  {fieldText(c.label, locale)}
                </th>
              ))}
              {!readOnly && <th className="w-10" aria-hidden />}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={row.id} className="border-t border-border">
                {columns.map((c) => (
                  <td key={c.id} className={cn("align-top", readOnly ? "px-3 py-2" : "p-1")}>
                    {readOnly ? (
                      tableCellText(c, row.cells[c.id], t, locale) || <span className="text-muted-foreground/50">—</span>
                    ) : c.type === "yes-no" ? (
                      <select
                        value={row.cells[c.id] ?? ""}
                        onChange={(e) => setCell(row.id, c.id, e.target.value)}
                        aria-label={`${fieldText(c.label, locale)} ${i + 1}`}
                        className={cn(INPUT_CLASS, "px-2 text-xs")}
                      >
                        <option value="">—</option>
                        <option value="true">{t("sd.fields.yes")}</option>
                        <option value="false">{t("sd.fields.no")}</option>
                      </select>
                    ) : (
                      <input
                        type={c.type === "number" ? "number" : c.type === "date" ? "date" : "text"}
                        value={row.cells[c.id] ?? ""}
                        onChange={(e) => setCell(row.id, c.id, e.target.value)}
                        aria-label={`${fieldText(c.label, locale)} ${i + 1}`}
                        className={cn(INPUT_CLASS, "px-2 text-xs")}
                      />
                    )}
                  </td>
                ))}
                {!readOnly && (
                  <td className="p-1 text-center align-top">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="text-muted-foreground hover:text-destructive"
                      aria-label={t("sd.fields.removeRow").replace("{n}", String(i + 1))}
                      onClick={() => {
                        const remove = () => {
                          const next = rows.filter((r) => r.id !== row.id);
                          onChange(next.length ? next : undefined);
                        };
                        // An empty row goes at once; one with content asks first, named by its first cell written.
                        const named = columns.map((c) => tableCellText(c, row.cells[c.id], t, locale).trim()).find(Boolean);
                        if (named === undefined) remove();
                        else confirmDelete(named, remove);
                      }}
                    >
                      <Trash2 size={14} />
                    </Button>
                  </td>
                )}
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={columns.length + 1} className="px-3 py-3 text-center text-xs text-muted-foreground">
                  {t("sd.fields.noRow")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {!readOnly && (
        <div className="flex items-center justify-between gap-2">
          <Button type="button" variant="outline" size="sm" className="gap-1.5" disabled={full} onClick={() => onChange([...rows, { id: generateId(), cells: {} }])}>
            <Plus size={14} />
            {t("sd.fields.addRow")}
          </Button>
          {field.minRows !== undefined && rows.length < field.minRows && (
            <p className="text-xs text-muted-foreground">{t("sd.fields.minRows").replace("{n}", String(field.minRows))}</p>
          )}
        </div>
      )}
      {dialog}
    </div>
  );
}
