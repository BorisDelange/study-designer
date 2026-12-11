import { useEffect, useState } from "react";
import { DialogShell } from "@/components/ui/dialog-shell";
import { EMPTY_LIBRARY_AUTHOR_FIELDS, LIBRARY_AUTHOR_FIELDS, libraryAuthorName, libraryFields, type LibraryAuthor, type LibraryAuthorFields } from "@/lib/study-designer/author-library";
import AuthorFields from "./AuthorFields";

interface AuthorEditDialogProps {
  /** The entry to edit; null creates one. */
  author: LibraryAuthor | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (fields: LibraryAuthorFields) => void;
  t: (key: string) => string;
}

/** Create or edit a person of the author directory. */
export default function AuthorEditDialog({ author, open, onOpenChange, onSave, t }: AuthorEditDialogProps) {
  const [fields, setFields] = useState<LibraryAuthorFields>(EMPTY_LIBRARY_AUTHOR_FIELDS);

  // Reload the stored values on each opening, so a cancelled edit leaves nothing behind.
  useEffect(() => {
    if (open) setFields(author ? libraryFields(author) : { ...EMPTY_LIBRARY_AUTHOR_FIELDS });
  }, [open, author]);

  const clean = libraryFields(fields);
  const unchanged = author !== null && LIBRARY_AUTHOR_FIELDS.every((k) => clean[k] === author[k]);
  const named = libraryAuthorName(clean) !== "";

  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      kind="settings"
      className="sm:max-w-2xl"
      title={author ? t("sd.authors.editTitle") : t("sd.authors.newTitle")}
      confirmLabel={author ? undefined : t("sd.authors.create")}
      onConfirm={() => {
        onSave(clean);
        onOpenChange(false);
      }}
      confirmDisabled={unchanged || !named}
      dirtyTracked={author !== null}
    >
      <AuthorFields value={fields} onChange={(changes) => setFields((f) => ({ ...f, ...changes }))} t={t} />
    </DialogShell>
  );
}
