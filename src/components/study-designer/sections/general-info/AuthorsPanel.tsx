import { useState } from "react";
import { newAffiliation } from "@/lib/study-designer/person";
import { BookCheck, BookPlus, BookUser, ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown, GripVertical, Plus, Search, Trash2, UserRoundPlus } from "lucide-react";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy, arrayMove } from "@dnd-kit/sortable";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import { CSS } from "@dnd-kit/utilities";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { SearchInput } from "@/components/ui/search-input";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useProfile } from "@/hooks/use-profile";
import { useAuthorLibrary } from "@/hooks/use-author-library";
import {
  findLibraryEntry,
  personFields,
  isInSyncWithLibrary,
  matchesAuthorSearch,
  mergeFromProtocolAuthor,
  protocolAuthorFromLibrary,
  upsertLibraryAuthor,
  type LibraryAuthor,
} from "@/lib/study-designer/author-library";
import { generateId } from "@/lib/study-designer/defaults";
import type { Author } from "@/lib/study-designer/types";
import { profileDisplayName, stampAuthored } from "@/lib/user-profile";
import { useConfirmDelete } from "../../ui/useConfirmDelete";
import AuthorFields from "../../authors/AuthorFields";
import { professionLabel } from "@/lib/study-designer/person";
import AuthorPickerDialog from "../../authors/AuthorPickerDialog";
import { AuthorAvatar, AuthorCard } from "./AuthorCard";

type T = (key: string) => string;

interface EditableAuthorCardProps {
  author: Author;
  expanded: boolean;
  /** Dragging reorders the full list; it is off while a search hides some authors. */
  sortable: boolean;
  libraryEntry: LibraryAuthor | undefined;
  onToggle: () => void;
  onUpdate: (changes: Partial<Author>) => void;
  onRemove: () => void;
  onSaveToLibrary: () => void;
  t: T;
  locale: string;
}

/** An author in edit mode: a header that folds the card (avatar, name, role), then the fields. */
function EditableAuthorCard({ author, expanded, sortable, libraryEntry, onToggle, onUpdate, onRemove, onSaveToLibrary, t, locale }: EditableAuthorCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: author.id, disabled: !sortable });
  const style = { transform: CSS.Translate.toString(transform), transition, opacity: isDragging ? 0.5 : 1 };
  const name = profileDisplayName(author) || t("sd.generalInfo.authorName");
  const inSync = libraryEntry !== undefined && author.libraryLineageId === libraryEntry.lineageId && isInSyncWithLibrary(author, libraryEntry);
  const Chevron = expanded ? ChevronDown : ChevronRight;

  return (
    <div ref={setNodeRef} style={style} data-testid="author-card" className="rounded-xl border bg-card shadow-sm">
      <div className="flex items-center gap-2 py-2 pl-2 pr-3">
        {sortable && (
          <button
            type="button"
            {...attributes}
            {...listeners}
            aria-label={t("sd.authors.reorder").replace("{name}", name)}
            className="cursor-grab touch-none text-muted-foreground/50 hover:text-muted-foreground active:cursor-grabbing"
          >
            <GripVertical className="h-4 w-4" />
          </button>
        )}
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          aria-label={`${expanded ? t("sd.authors.collapse") : t("sd.authors.expand")} : ${name}`}
          className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md py-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Chevron size={14} className="shrink-0 text-muted-foreground" />
          <AuthorAvatar author={author} size="sm" />
          <span className="truncate text-sm font-medium text-foreground">{name}</span>
          {author.role && (
            <span className="shrink-0 rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-medium text-violet-700 dark:bg-violet-950 dark:text-violet-300">{author.role}</span>
          )}
          {author.profession && (
            <span className="hidden shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium text-secondary-foreground sm:inline">
              {professionLabel(author, t, locale)}
            </span>
          )}
        </button>
        {inSync ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground" tabIndex={0} data-testid="author-in-library">
                <BookCheck size={14} className="text-emerald-600 dark:text-emerald-400" />
                {t("sd.authors.inLibrary")}
              </span>
            </TooltipTrigger>
            <TooltipContent>{t("sd.authors.inLibraryHint")}</TooltipContent>
          </Tooltip>
        ) : (
          <Button
            variant="ghost"
            size="sm"
            className="shrink-0 gap-1.5 text-muted-foreground"
            onClick={onSaveToLibrary}
            disabled={!profileDisplayName(author) && !author.email.trim()}
          >
            <BookPlus size={14} />
            {libraryEntry ? t("sd.authors.updateLibrary") : t("sd.authors.saveToLibrary")}
          </Button>
        )}
        <Button variant="ghost" size="icon-sm" onClick={onRemove} aria-label={t("sd.dashboard.delete")} className="shrink-0 text-muted-foreground hover:text-destructive">
          <Trash2 size={14} />
        </Button>
      </div>
      {expanded && (
        <div className="border-t px-4 pb-4 pt-3">
          <AuthorFields value={{ ...personFields(author), role: author.role }} onChange={onUpdate} withRole t={t} locale={locale} />
        </div>
      )}
    </div>
  );
}

interface AuthorsPanelProps {
  authors: Author[];
  onChange: (authors: Author[]) => void;
  readOnly: boolean;
  locale: string;
  t: T;
}

/**
 * A protocol's authors. In edit mode each card folds; a search narrows the list; the add
 * buttons sit above it, with the profile (*Add me*) and the app's author directory.
 */
export default function AuthorsPanel({ authors, onChange, readOnly, locale, t }: AuthorsPanelProps) {
  const profile = useProfile();
  const { authors: library, save: saveLibrary } = useAuthorLibrary();
  const { confirmDelete, dialog: confirmDialog } = useConfirmDelete(t);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [picking, setPicking] = useState(false);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(KeyboardSensor));

  const filtered = authors.filter((a) => matchesAuthorSearch(a, search));
  const searching = search.trim() !== "";

  const profileName = profileDisplayName(profile);
  const profileListed = authors.some((a) => profileDisplayName(a).toLowerCase() === profileName.toLowerCase());
  const listedLineages = new Set(authors.map((a) => a.libraryLineageId).filter((id): id is string => !!id));

  function setOpen(id: string, open: boolean) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (open) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function updateAuthor(id: string, changes: Partial<Author>) {
    onChange(authors.map((a) => (a.id === id ? { ...a, ...changes } : a)));
  }

  function addAuthor() {
    const id = generateId();
    onChange([...authors, { id, firstName: "", lastName: "", role: "", profession: "", email: "", orcid: "", affiliations: [newAffiliation()] }]);
    setOpen(id, true);
    setSearch("");
  }

  function addMe() {
    onChange([
      ...authors,
      {
        id: generateId(),
        firstName: profile.firstName,
        lastName: profile.lastName,
        role: "",
        profession: profile.profession,
        ...(profile.affiliation.trim() ? { affiliations: [newAffiliation(profile.affiliation.trim())] } : {}),
        email: profile.email,
        orcid: profile.orcid,
      },
    ]);
  }

  function addFromLibrary(entries: LibraryAuthor[]) {
    onChange([...authors, ...entries.map((e) => protocolAuthorFromLibrary(e))]);
  }

  async function saveToLibrary(author: Author) {
    const { entry } = mergeFromProtocolAuthor(library, author, { authored: stampAuthored() });
    try {
      await saveLibrary(upsertLibraryAuthor(library, entry));
    } catch (err) {
      console.error("Saving the author directory failed:", err);
      return;
    }
    updateAuthor(author.id, { libraryLineageId: entry.lineageId });
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = authors.findIndex((a) => a.id === active.id);
    const newIndex = authors.findIndex((a) => a.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    onChange(arrayMove(authors, oldIndex, newIndex));
  }

  return (
    <TooltipProvider delayDuration={200}>
      <div className="space-y-3">
        {!readOnly && (
          <div className="flex flex-wrap items-center gap-2">
            {authors.length > 0 && (
              <div className="flex gap-1">
                <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => setExpanded(new Set())}>
                  <ChevronsDownUp size={14} />
                  {t("sd.authors.collapseAll")}
                </Button>
                <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => setExpanded(new Set(authors.map((a) => a.id)))}>
                  <ChevronsUpDown size={14} />
                  {t("sd.authors.expandAll")}
                </Button>
              </div>
            )}
            {/* The add buttons at the right of the row, as elsewhere in the app. */}
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setPicking(true)}>
                <BookUser size={14} />
                {t("sd.authors.addFromLibrary")}
              </Button>
              {profileName && !profileListed && (
                <Button variant="outline" size="sm" className="gap-1.5" onClick={addMe}>
                  <UserRoundPlus size={14} />
                  {t("sd.generalInfo.addMe")}
                </Button>
              )}
              <Button size="sm" className="gap-1.5" onClick={addAuthor}>
                <Plus size={14} />
                {t("sd.generalInfo.addAuthor")}
              </Button>
            </div>
          </div>
        )}

        {authors.length > 0 && (
          <SearchInput value={search} onChange={setSearch} placeholder={t("sd.authors.searchProtocol")} clearLabel={t("sd.common.clear")} size="dense" className="max-w-sm" />
        )}

        {authors.length === 0 ? (
          <div className="rounded-xl border bg-card p-6 text-center text-sm text-muted-foreground">{t("sd.generalInfo.noAuthors")}</div>
        ) : filtered.length === 0 ? (
          <EmptyState icon={Search} title={t("sd.authors.noMatch")} variant="filtered" />
        ) : readOnly ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {filtered.map((author) => (
              <AuthorCard key={author.id} author={author} t={t} locale={locale} />
            ))}
          </div>
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[restrictToVerticalAxis]} onDragEnd={handleDragEnd}>
            <SortableContext items={filtered.map((a) => a.id)} strategy={verticalListSortingStrategy}>
              <div className="space-y-2">
                {filtered.map((author) => (
                  <EditableAuthorCard
                    key={author.id}
                    author={author}
                    expanded={expanded.has(author.id)}
                    sortable={!searching}
                    libraryEntry={findLibraryEntry(library, author)}
                    onToggle={() => setOpen(author.id, !expanded.has(author.id))}
                    onUpdate={(changes) => updateAuthor(author.id, changes)}
                    onRemove={() => confirmDelete(profileDisplayName(author), () => onChange(authors.filter((a) => a.id !== author.id)))}
                    onSaveToLibrary={() => saveToLibrary(author)}
                    t={t}
                    locale={locale}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )}

        <AuthorPickerDialog
          open={picking}
          onOpenChange={setPicking}
          library={library}
          alreadyListed={listedLineages}
          onPick={addFromLibrary}
          t={t}
          locale={locale}
        />
        {confirmDialog}
      </div>
    </TooltipProvider>
  );
}
