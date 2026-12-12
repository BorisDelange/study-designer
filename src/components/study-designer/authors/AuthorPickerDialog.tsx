import { useEffect, useState } from "react";
import { personAffiliation } from "@/lib/study-designer/person";
import { BookUser, Search } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogShell } from "@/components/ui/dialog-shell";
import { EmptyState } from "@/components/ui/empty-state";
import { SearchInput } from "@/components/ui/search-input";
import { libraryAuthorName, matchesAuthorSearch, type LibraryAuthor } from "@/lib/study-designer/author-library";
import { getLocalizedPath, type Locale } from "@/lib/i18n";
import { AuthorAvatar } from "../sections/general-info/AuthorCard";

interface AuthorPickerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  library: LibraryAuthor[];
  /** Lineages of the directory entries already among the protocol's authors. */
  alreadyListed: Set<string>;
  onPick: (entries: LibraryAuthor[]) => void;
  t: (key: string) => string;
  locale: string;
}

/** Pick one or several people of the directory to add to a protocol's authors. */
export default function AuthorPickerDialog({ open, onOpenChange, library, alreadyListed, onPick, t, locale }: AuthorPickerDialogProps) {
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!open) return;
    setSearch("");
    setPicked(new Set());
  }, [open]);

  const filtered = library.filter((a) => matchesAuthorSearch(a, search));

  function toggle(id: string, on: boolean) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function confirm() {
    onPick(library.filter((a) => picked.has(a.id)));
    onOpenChange(false);
  }

  const libraryHref = getLocalizedPath("/people", (locale === "en" ? "en" : "fr") as Locale);

  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      kind="settings"
      title={t("sd.authors.pickTitle")}
      description={t("sd.authors.pickDesc")}
      onConfirm={confirm}
      confirmDisabled={picked.size === 0}
      confirmLabel={picked.size > 1 ? t("sd.authors.pickConfirmMany").replace("{count}", String(picked.size)) : t("sd.authors.pickConfirm")}
    >
      {library.length === 0 ? (
        <EmptyState
          icon={BookUser}
          title={t("sd.authors.empty")}
          description={t("sd.authors.pickEmptyDesc")}
          action={
            <a href={libraryHref} className="text-sm font-medium text-primary hover:underline">
              {t("sd.authors.openLibrary")}
            </a>
          }
        />
      ) : (
        <>
          <SearchInput value={search} onChange={setSearch} placeholder={t("sd.authors.search")} clearLabel={t("sd.common.clear")} size="dense" autoFocus />
          {filtered.length === 0 ? (
            <EmptyState icon={Search} title={t("sd.authors.noMatch")} variant="filtered" />
          ) : (
            <ul className="max-h-80 space-y-1 overflow-y-auto" aria-label={t("sd.authors.title")}>
              {filtered.map((a) => {
                const listed = alreadyListed.has(a.lineageId);
                const id = `sd-pick-${a.id}`;
                return (
                  <li key={a.id}>
                    <label
                      htmlFor={id}
                      className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 hover:bg-accent has-[button:disabled]:cursor-default has-[button:disabled]:opacity-60 has-[button:disabled]:hover:bg-transparent"
                    >
                      <Checkbox
                        id={id}
                        checked={listed || picked.has(a.id)}
                        disabled={listed}
                        onCheckedChange={(v) => toggle(a.id, v === true)}
                        aria-label={libraryAuthorName(a)}
                      />
                      <AuthorAvatar author={a} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm text-foreground">{libraryAuthorName(a) || a.email}</span>
                        {(personAffiliation(a, locale) || listed) && (
                          <span className="block truncate text-xs text-muted-foreground">
                            {listed ? t("sd.authors.alreadyListed") : personAffiliation(a, locale)}
                          </span>
                        )}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </DialogShell>
  );
}
