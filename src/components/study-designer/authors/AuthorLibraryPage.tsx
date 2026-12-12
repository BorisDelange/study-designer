import { useState } from "react";
import { ErrorDialog } from "@/components/ui/error-dialog";
import { BookUser, FileStack, Plus, Search, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CardGrid } from "@/components/ui/card-grid";
import { EmptyState } from "@/components/ui/empty-state";
import { ImportConflictDialog } from "@/components/ui/import-conflict-dialog";
import { PageContainer, PageHeader } from "@/components/ui/page-header";
import { SearchInput } from "@/components/ui/search-input";
import { useAuthorLibrary } from "@/hooks/use-author-library";
import {
  authorAsCopy,
  authorAsReplacement,
  authorLibraryFileName,
  exportAuthorLibrary,
  libraryAuthorName,
  matchesAuthorSearch,
  newLibraryAuthor,
  parseAuthorLibraryFile,
  partitionAuthorImport,
  updateLibraryAuthor,
  upsertLibraryAuthor,
  type AuthorConflict,
  type LibraryAuthor,
} from "@/lib/study-designer/author-library";
import { downloadBlob } from "@/lib/study-designer/persistence";
import { stampAuthored } from "@/lib/user-profile";
import { useConfirmDelete } from "../ui/useConfirmDelete";
import { pickFiles } from "../templates/pick-files";
import AuthorEditDialog from "./AuthorEditDialog";
import LibraryAuthorCard from "./LibraryAuthorCard";

interface AuthorLibraryPageProps {
  t: (key: string) => string;
  locale: string;
}

/**
 * The app's author directory, on the list-page model of the templates page: Import and New
 * in the header, a card per person. "Export all" writes one file that Import reads back on
 * another computer, identity (lineage) included.
 */
export default function AuthorLibraryPage({ t, locale }: AuthorLibraryPageProps) {
  const { authors, loaded, save } = useAuthorLibrary();
  const { confirmDelete, dialog: confirmDialog } = useConfirmDelete(t);
  const [search, setSearch] = useState("");
  // undefined: closed; null: a new entry; else the entry edited.
  const [editing, setEditing] = useState<LibraryAuthor | null | undefined>(undefined);
  const [conflicts, setConflicts] = useState<AuthorConflict[]>([]);
  const [error, setError] = useState<"storage" | "unreadable" | null>(null);
  const conflict = conflicts[0];

  const filtered = authors.filter((a) => matchesAuthorSearch(a, search));

  /** Stores the directory; a refusal of the browser is shown in a dialog. */
  function store(list: LibraryAuthor[]) {
    try {
      save(list);
    } catch (err) {
      console.error("Saving the author directory failed:", err);
      setError("storage");
    }
  }

  function handleSave(fields: Parameters<typeof newLibraryAuthor>[0], notes: string) {
    if (editing) store(upsertLibraryAuthor(authors, updateLibraryAuthor(editing, fields, new Date(), notes)));
    else store([...authors, newLibraryAuthor(fields, { authored: stampAuthored(), notes })]);
  }

  async function handleImport() {
    const [file] = await pickFiles({ accept: ".json,application/json" });
    if (!file) return;
    let incoming: LibraryAuthor[];
    try {
      incoming = parseAuthorLibraryFile(await file.text());
    } catch {
      setError("unreadable");
      return;
    }
    const { fresh, conflicts: found } = partitionAuthorImport(authors, incoming);
    if (fresh.length) store([...authors, ...fresh]);
    setConflicts(found);
  }

  function handleExportAll() {
    downloadBlob(new Blob([exportAuthorLibrary(authors)], { type: "application/json" }), authorLibraryFileName());
  }

  function conflictDescription(c: AuthorConflict | undefined): string {
    if (!c) return "";
    const incomingName = libraryAuthorName(c.incoming);
    const existingName = libraryAuthorName(c.existing);
    const text = t("sd.authors.conflictDesc").replace("{name}", incomingName);
    return existingName === incomingName ? text : `${text} ${t("sd.authors.conflictRenamed").replace("{name}", existingName)}`;
  }

  return (
    <PageContainer width="wide">
      <PageHeader
        title={t("sd.authors.title")}
        description={t("sd.authors.description")}
        actions={
          <>
            <Button variant="outline" size="sm" className="gap-1 text-xs" onClick={handleExportAll} disabled={authors.length === 0}>
              <FileStack size={14} />
              {t("sd.authors.exportAll")}
            </Button>
            <Button variant="outline" size="sm" className="gap-1 text-xs" onClick={handleImport}>
              <Upload size={14} />
              {t("sd.authors.import")}
            </Button>
            <Button size="sm" className="gap-1 text-xs" onClick={() => setEditing(null)}>
              <Plus size={14} />
              {t("sd.authors.new")}
            </Button>
          </>
        }
      />

      {authors.length > 0 && (
        <SearchInput value={search} onChange={setSearch} placeholder={t("sd.authors.search")} clearLabel={t("sd.common.clear")} className="mt-6" />
      )}

      {/* Nothing until the directory is read: the server render would show it empty. */}
      {!loaded ? null : authors.length === 0 ? (
        <Card className="mt-6">
          <EmptyState icon={BookUser} title={t("sd.authors.empty")} description={t("sd.authors.emptyDesc")} />
        </Card>
      ) : filtered.length === 0 ? (
        <EmptyState icon={Search} title={t("sd.authors.noMatch")} variant="filtered" />
      ) : (
        <CardGrid className="mt-4">
          {filtered.map((a) => (
            <LibraryAuthorCard
              key={a.id}
              author={a}
              t={t}
              locale={locale}
              onEdit={() => setEditing(a)}
              onDelete={() => confirmDelete(libraryAuthorName(a) || a.email, () => store(authors.filter((x) => x.id !== a.id)))}
            />
          ))}
        </CardGrid>
      )}

      <AuthorEditDialog
        author={editing ?? null}
        open={editing !== undefined}
        onOpenChange={(open) => { if (!open) setEditing(undefined); }}
        onSave={handleSave}
        t={t}
        locale={locale}
      />

      {confirmDialog}

      <ImportConflictDialog
        open={conflict !== undefined}
        onOpenChange={(open) => { if (!open) setConflicts((c) => c.slice(1)); }}
        title={t("sd.authors.conflictTitle")}
        description={conflictDescription(conflict)}
        cancelLabel={t("sd.dialog.cancel")}
        duplicateLabel={t("sd.import.keepBoth")}
        overwriteLabel={t("sd.import.overwrite")}
        onDuplicate={() => { if (conflict) store([...authors, authorAsCopy(conflict.incoming)]); }}
        onOverwrite={() => { if (conflict) store(upsertLibraryAuthor(authors, authorAsReplacement(conflict.incoming, conflict.existing))); }}
      />

      <ErrorDialog
        open={error !== null}
        onClose={() => setError(null)}
        title={t("sd.authors.errorTitle")}
        message={error === "unreadable" ? t("sd.authors.unreadable") : t("sd.authors.storageError")}
      />
    </PageContainer>
  );
}
