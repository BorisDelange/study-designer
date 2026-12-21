import { useState } from "react";
import { ErrorDialog } from "@/components/ui/error-dialog";
import { BookUser, FileStack, Landmark, Plus, Search, Upload, UsersRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CardGrid } from "@/components/ui/card-grid";
import { EmptyState } from "@/components/ui/empty-state";
import { ImportConflictDialog } from "@/components/ui/import-conflict-dialog";
import { PageContainer, PageHeader } from "@/components/ui/page-header";
import { SearchInput } from "@/components/ui/search-input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuthorLibrary } from "@/hooks/use-author-library";
import { useOrganizationLibrary } from "@/hooks/use-organization-library";
import { useUrlTab } from "@/hooks/use-url-tab";
import {
  authorAsCopy,
  authorAsReplacement,
  authorLibraryFileName,
  exportAuthorLibrary,
  libraryAuthorName,
  matchesAuthorSearch,
  newLibraryAuthor,
  parseAuthorLibraryFile,
  parseDirectoryOrganizations,
  partitionAuthorImport,
  unlinkOrganization,
  updateLibraryAuthor,
  upsertLibraryAuthor,
  withOrganizations,
  type AuthorConflict,
  type LibraryAuthor,
} from "@/lib/study-designer/author-library";
import {
  matchesOrganizationSearch,
  newOrganization,
  organizationAsCopy,
  organizationAsReplacement,
  organizationName,
  partitionOrganizationImport,
  peopleLinkedTo,
  updateOrganization,
  upsertOrganization,
  type Organization,
  type OrganizationConflict,
} from "@/lib/study-designer/organization-library";
import { downloadBlob } from "@/lib/study-designer/persistence";
import { stampAuthored } from "@/lib/user-profile";
import { useConfirmDelete } from "../ui/useConfirmDelete";
import ConfirmDialog from "../ui/ConfirmDialog";
import { pickFiles } from "../templates/pick-files";
import AuthorEditDialog from "./AuthorEditDialog";
import LibraryAuthorCard from "./LibraryAuthorCard";
import OrganizationCard from "./OrganizationCard";
import OrganizationEditDialog from "./OrganizationEditDialog";

const TABS = ["people", "organizations"] as const;
type DirectoryTab = (typeof TABS)[number];

interface AuthorLibraryPageProps {
  t: (key: string) => string;
  locale: string;
}

/** An imported entry already here, asked about one at a time: a person or an organisation. */
type Conflict = { kind: "person"; conflict: AuthorConflict } | { kind: "organization"; conflict: OrganizationConflict };

/**
 * People and organisations, on the list-page model of the templates page: a tab each, Import
 * and New in the header, a card per person or organisation. A person may be linked to
 * organisations (their affiliations stay free text). "Export all" writes one file holding both,
 * which Import reads back on another computer, identity (lineage) included.
 */
export default function AuthorLibraryPage({ t, locale }: AuthorLibraryPageProps) {
  const { authors, loaded, save } = useAuthorLibrary();
  const { organizations, loaded: orgsLoaded, save: saveOrganizations } = useOrganizationLibrary(locale);
  const [tab, setTab] = useUrlTab<DirectoryTab>({ key: "people", tabs: TABS, defaultTab: "people" });
  const { confirmDelete, dialog: confirmDialog } = useConfirmDelete(t);
  const [search, setSearch] = useState("");
  // undefined: closed; null: a new entry; else the entry edited.
  const [editing, setEditing] = useState<LibraryAuthor | null | undefined>(undefined);
  const [editingOrg, setEditingOrg] = useState<Organization | null | undefined>(undefined);
  const [deletingOrg, setDeletingOrg] = useState<Organization | null>(null);
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const [error, setError] = useState<"storage" | "unreadable" | null>(null);
  const conflict = conflicts[0];

  const people = authors.filter((a) => matchesAuthorSearch(a, search));
  const orgs = organizations.filter((o) => matchesOrganizationSearch(o, search));

  /** Stores a list; a refusal of the browser is shown in a dialog. */
  async function guarded(run: () => Promise<void>) {
    try {
      await run();
    } catch (err) {
      console.error("Saving the people directory failed:", err);
      setError("storage");
    }
  }
  const store = (list: LibraryAuthor[]) => guarded(() => save(list));
  const storeOrgs = (list: Organization[]) => guarded(() => saveOrganizations(list));

  function handleSave(fields: Parameters<typeof newLibraryAuthor>[0], notes: string, links: string[]) {
    if (editing) store(upsertLibraryAuthor(authors, withOrganizations(updateLibraryAuthor(editing, fields, new Date(), notes), links)));
    else store([...authors, withOrganizations(newLibraryAuthor(fields, { authored: stampAuthored(), notes }), links)]);
  }

  function handleSaveOrg(fields: Parameters<typeof newOrganization>[0], notes: string) {
    if (editingOrg) storeOrgs(upsertOrganization(organizations, updateOrganization(editingOrg, fields, new Date(), notes)));
    else storeOrgs([...organizations, newOrganization(fields, { authored: stampAuthored(), notes })]);
  }

  async function handleImport() {
    const [file] = await pickFiles({ accept: ".json,application/json" });
    if (!file) return;
    let incoming: LibraryAuthor[];
    let incomingOrgs: Organization[];
    try {
      const text = await file.text();
      incoming = parseAuthorLibraryFile(text);
      incomingOrgs = parseDirectoryOrganizations(text);
    } catch {
      setError("unreadable");
      return;
    }
    const found: Conflict[] = [];
    const o = partitionOrganizationImport(organizations, incomingOrgs);
    if (o.fresh.length) storeOrgs([...organizations, ...o.fresh]);
    found.push(...o.conflicts.map((conflict) => ({ kind: "organization" as const, conflict })));
    const p = partitionAuthorImport(authors, incoming);
    if (p.fresh.length) store([...authors, ...p.fresh]);
    found.push(...p.conflicts.map((conflict) => ({ kind: "person" as const, conflict })));
    setConflicts(found);
  }

  function handleExportAll() {
    downloadBlob(new Blob([exportAuthorLibrary(authors, new Date(), organizations)], { type: "application/json" }), authorLibraryFileName());
  }

  function conflictDescription(c: Conflict | undefined): string {
    if (!c) return "";
    const [incomingName, existingName] =
      c.kind === "person"
        ? [libraryAuthorName(c.conflict.incoming), libraryAuthorName(c.conflict.existing)]
        : [organizationName(c.conflict.incoming, locale), organizationName(c.conflict.existing, locale)];
    const text = t(c.kind === "person" ? "sd.authors.conflictDesc" : "sd.org.conflictDesc").replace("{name}", incomingName);
    return existingName === incomingName ? text : `${text} ${t("sd.authors.conflictRenamed").replace("{name}", existingName)}`;
  }

  /** What deleting an organisation does to the people linked to it. */
  const unlinkedNotice = (n: number) => (n === 0 ? "" : n === 1 ? t("sd.org.deleteUnlinksOne") : t("sd.org.deleteUnlinks").replace("{n}", String(n)));

  const onPeople = tab === "people";
  const empty = onPeople ? authors.length === 0 : organizations.length === 0;

  return (
    <PageContainer width="wide">
      <PageHeader
        title={t("sd.authors.title")}
        description={t("sd.authors.description")}
        actions={
          <>
            <Button variant="outline" size="sm" className="gap-1 text-xs" onClick={handleExportAll} disabled={authors.length === 0 && organizations.length === 0}>
              <FileStack size={14} />
              {t("sd.authors.exportAll")}
            </Button>
            <Button variant="outline" size="sm" className="gap-1 text-xs" onClick={handleImport}>
              <Upload size={14} />
              {t("sd.authors.import")}
            </Button>
            <Button size="sm" className="gap-1 text-xs" onClick={() => (onPeople ? setEditing(null) : setEditingOrg(null))}>
              <Plus size={14} />
              {onPeople ? t("sd.authors.new") : t("sd.org.new")}
            </Button>
          </>
        }
      />

      <Tabs value={tab} onValueChange={(v) => setTab(v as DirectoryTab)} className="mt-6">
        <TabsList>
          <TabsTrigger value="people" className="gap-1.5 px-3">
            <UsersRound size={14} />
            {t("sd.authors.tabPeople")}
            <Badge variant="secondary" className="px-1.5">{authors.length}</Badge>
          </TabsTrigger>
          <TabsTrigger value="organizations" className="gap-1.5 px-3">
            <Landmark size={14} />
            {t("sd.authors.tabOrganizations")}
            <Badge variant="secondary" className="px-1.5">{organizations.length}</Badge>
          </TabsTrigger>
        </TabsList>

        {!empty && <SearchInput value={search} onChange={setSearch} placeholder={t(onPeople ? "sd.authors.search" : "sd.org.search")} clearLabel={t("sd.common.clear")} className="mt-2" />}

        {/* Nothing until the lists are read: the server render would show them empty. */}
        <TabsContent value="people">
          {!loaded ? null : authors.length === 0 ? (
            <Card className="mt-2">
              <EmptyState icon={BookUser} title={t("sd.authors.empty")} description={t("sd.authors.emptyDesc")} />
            </Card>
          ) : people.length === 0 ? (
            <EmptyState icon={Search} title={t("sd.authors.noMatch")} variant="filtered" />
          ) : (
            <CardGrid className="mt-2">
              {people.map((a) => (
                <LibraryAuthorCard
                  key={a.id}
                  author={a}
                  organizations={organizations}
                  t={t}
                  locale={locale}
                  onEdit={() => setEditing(a)}
                  onDelete={() => confirmDelete(libraryAuthorName(a) || a.email, () => store(authors.filter((x) => x.id !== a.id)))}
                />
              ))}
            </CardGrid>
          )}
        </TabsContent>

        <TabsContent value="organizations">
          {!orgsLoaded ? null : organizations.length === 0 ? (
            <Card className="mt-2">
              <EmptyState icon={Landmark} title={t("sd.org.empty")} description={t("sd.org.emptyDesc")} />
            </Card>
          ) : orgs.length === 0 ? (
            <EmptyState icon={Search} title={t("sd.org.noMatch")} variant="filtered" />
          ) : (
            <CardGrid className="mt-2">
              {orgs.map((o) => (
                <OrganizationCard key={o.id} organization={o} people={peopleLinkedTo(o, authors)} t={t} locale={locale} onEdit={() => setEditingOrg(o)} onDelete={() => setDeletingOrg(o)} />
              ))}
            </CardGrid>
          )}
        </TabsContent>
      </Tabs>

      <AuthorEditDialog
        author={editing ?? null}
        open={editing !== undefined}
        onOpenChange={(open) => { if (!open) setEditing(undefined); }}
        onSave={handleSave}
        organizations={organizations}
        t={t}
        locale={locale}
      />

      <OrganizationEditDialog
        organization={editingOrg ?? null}
        open={editingOrg !== undefined}
        onOpenChange={(open) => { if (!open) setEditingOrg(undefined); }}
        onSave={handleSaveOrg}
        t={t}
        locale={locale}
      />

      {confirmDialog}

      {/* Deleting an organisation unlinks the people linked to it: the question says how many. */}
      <ConfirmDialog
        open={deletingOrg !== null}
        onClose={() => setDeletingOrg(null)}
        onConfirm={() => {
          if (deletingOrg) {
            storeOrgs(organizations.filter((o) => o.id !== deletingOrg.id));
            if (peopleLinkedTo(deletingOrg, authors)) store(unlinkOrganization(authors, deletingOrg.lineageId));
          }
          setDeletingOrg(null);
        }}
        title={t("sd.confirm.deleteTitle")}
        message={
          deletingOrg
            ? [t("sd.confirm.deleteNamed").replace("{name}", organizationName(deletingOrg, locale)), unlinkedNotice(peopleLinkedTo(deletingOrg, authors))].filter(Boolean).join(" ")
            : ""
        }
        confirmLabel={t("sd.confirm.delete")}
        cancelLabel={t("sd.dialog.cancel")}
        variant="destructive"
      />

      <ImportConflictDialog
        open={conflict !== undefined}
        onOpenChange={(open) => { if (!open) setConflicts((c) => c.slice(1)); }}
        title={t(conflict?.kind === "organization" ? "sd.org.conflictTitle" : "sd.authors.conflictTitle")}
        description={conflictDescription(conflict)}
        cancelLabel={t("sd.dialog.cancel")}
        duplicateLabel={t("sd.import.keepBoth")}
        overwriteLabel={t("sd.import.overwrite")}
        onDuplicate={() => {
          if (conflict?.kind === "person") store([...authors, authorAsCopy(conflict.conflict.incoming)]);
          else if (conflict) storeOrgs([...organizations, organizationAsCopy(conflict.conflict.incoming)]);
        }}
        onOverwrite={() => {
          if (conflict?.kind === "person") store(upsertLibraryAuthor(authors, authorAsReplacement(conflict.conflict.incoming, conflict.conflict.existing)));
          else if (conflict) storeOrgs(upsertOrganization(organizations, organizationAsReplacement(conflict.conflict.incoming, conflict.conflict.existing)));
        }}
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
