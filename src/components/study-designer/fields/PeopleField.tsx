import { useState } from "react";
import { Trash2, UserPlus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { INPUT_CLASS } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useAuthorLibrary } from "@/hooks/use-author-library";
import { libraryAuthorName, type LibraryAuthor } from "@/lib/study-designer/author-library";
import { generateId } from "@/lib/study-designer/defaults";
import { personAffiliation } from "@/lib/study-designer/person";
import { fieldText, roleLabel, type PeopleEntry, type TemplateField } from "@/lib/study-designer/template-fields";
import AuthorPickerDialog from "../authors/AuthorPickerDialog";
import { useConfirmDelete } from "../ui/useConfirmDelete";
import { EMPTY } from "./empty-value";

/**
 * A People field (a project team, a committee): people typed or taken from the people
 * directory, each with a role, one of the template's when it offers some, else typed. The role
 * belongs to this list, never to the person (people-directory-plan.md).
 */
export default function PeopleField({
  field,
  people,
  onChange,
  readOnly,
  label,
  t,
  locale,
}: {
  field: TemplateField;
  people: PeopleEntry[];
  onChange: (people: PeopleEntry[] | undefined) => void;
  readOnly: boolean;
  label: string;
  t: (key: string) => string;
  locale: string;
}) {
  const { authors } = useAuthorLibrary();
  const [picking, setPicking] = useState(false);
  const { confirmDelete, dialog } = useConfirmDelete(t);
  const roles = field.options ?? [];
  const full = field.maxRows !== undefined && people.length >= field.maxRows;
  const set = (id: string, changes: Partial<PeopleEntry>) => onChange(people.map((p) => (p.id === id ? { ...p, ...changes } : p)));

  if (readOnly) {
    const named = people.filter((p) => p.name.trim());
    if (!named.length) return EMPTY;
    return (
      <ul className="space-y-1 text-sm" aria-label={label}>
        {named.map((p) => (
          <li key={p.id}>
            <span className="font-medium text-foreground">{p.name}</span>
            {p.role && <span className="text-muted-foreground"> — {roleLabel(field, p.role, locale)}</span>}
            {p.affiliation && <span className="block text-xs text-muted-foreground">{p.affiliation}</span>}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="space-y-2">
      {people.length === 0 && <p className="text-xs text-muted-foreground">{t("sd.fields.noPerson")}</p>}
      <ul className="space-y-2" aria-label={label}>
        {people.map((p, i) => (
          <li key={p.id} className="grid grid-cols-1 gap-2 rounded-md border border-border p-2 sm:grid-cols-[1fr_12rem_auto]">
            <div className="min-w-0 space-y-1">
              <input value={p.name} onChange={(e) => set(p.id, { name: e.target.value })} placeholder={t("sd.fields.personName")} aria-label={`${t("sd.fields.personName")} ${i + 1}`} className={cn(INPUT_CLASS, "text-xs")} readOnly={!!p.libraryLineageId} />
              <input value={p.affiliation ?? ""} onChange={(e) => set(p.id, { affiliation: e.target.value || undefined })} placeholder={t("sd.fields.personAffiliation")} aria-label={`${t("sd.fields.personAffiliation")} ${i + 1}`} className={cn(INPUT_CLASS, "h-7 text-xs")} />
            </div>
            {roles.length ? (
              <select value={p.role} onChange={(e) => set(p.id, { role: e.target.value })} aria-label={`${t("sd.fields.personRole")} ${i + 1}`} className={cn(INPUT_CLASS, "text-xs")}>
                <option value="">{t("sd.fields.personRole")}…</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {fieldText(r.label, locale)}
                  </option>
                ))}
              </select>
            ) : (
              <input value={p.role} onChange={(e) => set(p.id, { role: e.target.value })} placeholder={t("sd.fields.personRole")} aria-label={`${t("sd.fields.personRole")} ${i + 1}`} className={cn(INPUT_CLASS, "text-xs")} />
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="text-muted-foreground hover:text-destructive"
              aria-label={t("sd.fields.removePerson").replace("{name}", p.name || String(i + 1))}
              onClick={() => {
                const remove = () => {
                  const next = people.filter((x) => x.id !== p.id);
                  onChange(next.length ? next : undefined);
                };
                // A line left empty goes at once; a person with something written asks first.
                if (!p.name.trim() && !p.affiliation?.trim() && !p.role.trim()) remove();
                else confirmDelete(p.name.trim() || p.affiliation?.trim() || `${label} ${i + 1}`, remove);
              }}
            >
              <Trash2 size={14} />
            </Button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" className="gap-1.5" disabled={full || authors.length === 0} onClick={() => setPicking(true)}>
          <Users size={14} />
          {t("sd.fields.addFromDirectory")}
        </Button>
        <Button type="button" variant="outline" size="sm" className="gap-1.5" disabled={full} onClick={() => onChange([...people, { id: generateId(), name: "", role: "" }])}>
          <UserPlus size={14} />
          {t("sd.fields.addPerson")}
        </Button>
      </div>
      <AuthorPickerDialog
        open={picking}
        onOpenChange={setPicking}
        library={authors}
        alreadyListed={new Set(people.flatMap((p) => (p.libraryLineageId ? [p.libraryLineageId] : [])))}
        onPick={(entries: LibraryAuthor[]) => {
          const added = entries.map((e) => ({ id: generateId(), name: libraryAuthorName(e), role: "", libraryLineageId: e.lineageId, ...(personAffiliation(e, locale) ? { affiliation: personAffiliation(e, locale) } : {}) }));
          onChange([...people, ...(field.maxRows ? added.slice(0, field.maxRows - people.length) : added)]);
        }}
        t={t}
        locale={locale}
      />
      {dialog}
    </div>
  );
}
