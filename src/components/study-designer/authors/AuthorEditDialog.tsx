import { useEffect, useState } from "react";
import { DialogShell } from "@/components/ui/dialog-shell";
import { libraryAuthorName, libraryFields, personFields, EMPTY_LIBRARY_AUTHOR_FIELDS, type LibraryAuthor, type LibraryAuthorFields } from "@/lib/study-designer/author-library";
import AuthorFields from "./AuthorFields";
import { newAffiliation } from "@/lib/study-designer/person";
import type { Organization } from "@/lib/study-designer/organization-library";

interface AuthorEditDialogProps {
  /** The entry to edit; null creates one. */
  author: LibraryAuthor | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (fields: LibraryAuthorFields, notes: string, organizations: string[]) => void;
  /** The directory's organisations, to link the person to. */
  organizations: Organization[];
  t: (key: string) => string;
  locale?: string;
}

/** Create or edit a person of the people directory: a wide dialog, the fields in tabs. */
export default function AuthorEditDialog({ author, open, onOpenChange, onSave, organizations, t, locale }: AuthorEditDialogProps) {
  const [fields, setFields] = useState<LibraryAuthorFields>(EMPTY_LIBRARY_AUTHOR_FIELDS);
  const [notes, setNotes] = useState("");
  const [links, setLinks] = useState<string[]>([]);

  // Reload the stored values on each opening, so a cancelled edit leaves nothing behind.
  useEffect(() => {
    if (!open) return;
    // A new person starts with one affiliation line to fill in.
    setFields(author ? personFields(author) : { ...EMPTY_LIBRARY_AUTHOR_FIELDS, affiliations: [newAffiliation()] });
    setNotes(author?.notes ?? "");
    setLinks(author?.organizations ?? []);
  }, [open, author]);

  const clean = libraryFields(fields);
  const unchanged = author !== null && JSON.stringify(clean) === JSON.stringify(libraryFields(author)) && notes.trim() === (author.notes ?? "") && JSON.stringify(links) === JSON.stringify(author.organizations ?? []);
  const named = libraryAuthorName(clean) !== "";

  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      kind="settings"
      className="sm:max-w-3xl"
      title={author ? t("sd.authors.editTitle") : t("sd.authors.newTitle")}
      confirmLabel={author ? undefined : t("sd.authors.create")}
      onConfirm={() => {
        onSave(clean, notes, links);
        onOpenChange(false);
      }}
      confirmDisabled={unchanged || !named}
      dirtyTracked={author !== null}
    >
      <AuthorFields value={fields} onChange={(changes) => setFields((f) => ({ ...f, ...changes }))} notes={{ value: notes, onChange: setNotes }} organizations={{ options: organizations, value: links, onChange: setLinks }} t={t} locale={locale} />
    </DialogShell>
  );
}
