import { useState, type ComponentType } from "react";
import { ChevronDown, ClipboardList, FileSpreadsheet, FileText, Tags, Coins, Landmark, UsersRound } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { TruncatedText } from "@/components/ui/truncated-text";
import {
  ARCHIVE_KINDS,
  archiveItemKey,
  archiveItemName,
  type ArchiveContents,
  type ArchiveKind,
  type ArchiveSelection,
} from "@/lib/study-designer/archive";
import { cn } from "@/lib/utils";

/** One icon and hue per kind, the sidebar's where the kind has a page. */
export const KIND_META: Record<ArchiveKind, { icon: ComponentType<{ size?: number; className?: string }>; color: string }> = {
  protocols: { icon: ClipboardList, color: "text-violet-500" },
  authors: { icon: UsersRound, color: "text-amber-500" },
  organizations: { icon: Landmark, color: "text-amber-500" },
  templates: { icon: FileText, color: "text-blue-500" },
  schemas: { icon: FileSpreadsheet, color: "text-teal-500" },
  costReferences: { icon: Coins, color: "text-emerald-500" },
  badgeCategories: { icon: Tags, color: "text-slate-500" },
};

interface ArchiveSelectionListProps {
  /** Prefix of the checkboxes' ids, unique on the page. */
  idPrefix: string;
  contents: ArchiveContents;
  selection: ArchiveSelection;
  onChange: (selection: ArchiveSelection) => void;
  t: (key: string) => string;
  /** Leave out the kinds with nothing (a file); otherwise they show greyed, with `emptyLabel`. */
  hideEmpty?: boolean;
  emptyLabel?: string;
  /** A short pill after an element's name ("already here"). */
  itemNote?: (kind: ArchiveKind, key: string) => string | undefined;
}

/**
 * Linkr's export list (`WsExportTab`): one row per kind with its icon, its count and a
 * checkbox that takes or leaves every element, what the kind holds in a muted line,
 * then one checkbox per element, one per line. "All" / "None" at the row's right do the same
 * as the kind's checkbox, spelled out. A chevron folds and unfolds a kind's elements;
 * leaving a whole kind out folds it, taking it unfolds it.
 */
export default function ArchiveSelectionList({
  idPrefix,
  contents,
  selection,
  onChange,
  t,
  hideEmpty = false,
  emptyLabel,
  itemNote,
}: ArchiveSelectionListProps) {
  const kinds = ARCHIVE_KINDS.filter((k) => !hideEmpty || contents[k].length > 0);
  // A kind shows its elements while some are taken, unless the chevron said otherwise.
  const [unfolded, setUnfolded] = useState<Partial<Record<ArchiveKind, boolean>>>({});

  function setKind(kind: ArchiveKind, keys: string[]) {
    onChange({ ...selection, [kind]: keys });
  }

  const isOpen = (kind: ArchiveKind) => unfolded[kind] ?? selection[kind].length > 0;
  const setOpen = (kind: ArchiveKind, open: boolean | undefined) => setUnfolded((prev) => ({ ...prev, [kind]: open }));

  /** The whole kind taken or left out, from its checkbox or All / None: its elements show or hide with it. */
  function setWholeKind(kind: ArchiveKind, keys: string[]) {
    setKind(kind, keys);
    setOpen(kind, undefined);
  }

  function toggleItem(kind: ArchiveKind, key: string) {
    // Unticking the last element keeps the list in view, under the pointer.
    setOpen(kind, true);
    const picked = selection[kind];
    setKind(kind, picked.includes(key) ? picked.filter((k) => k !== key) : [...picked, key]);
  }

  return (
    <div className="space-y-3">
      {kinds.map((kind) => {
        const { icon: Icon, color } = KIND_META[kind];
        const items = contents[kind] as { id: string }[];
        const picked = new Set(selection[kind]);
        const count = items.length;
        const empty = count === 0;
        const all = !empty && items.every((i) => picked.has(archiveItemKey(i)));
        const some = items.some((i) => picked.has(archiveItemKey(i)));
        const sectionId = `${idPrefix}-${kind}`;
        const listId = `${sectionId}-items`;
        const open = !empty && isOpen(kind);
        return (
          <div key={kind} data-testid={`archive-section-${kind}`}>
            <div className="flex items-center gap-2 py-1">
              <Checkbox
                id={sectionId}
                disabled={empty}
                checked={all ? true : some ? "indeterminate" : false}
                onCheckedChange={() => setWholeKind(kind, all ? [] : items.map(archiveItemKey))}
              />
              <Label
                htmlFor={sectionId}
                className={cn("flex items-center gap-1.5 font-medium", empty ? "cursor-default text-muted-foreground/60" : "cursor-pointer")}
              >
                <Icon size={15} className={cn(color, empty && "opacity-50")} />
                {/* Label and count in one text node, so the count sits on the label's baseline. */}
                <span>
                  {t(`sd.versioning.kind.${kind}`)}
                  <span className="font-normal text-muted-foreground"> {empty ? `— ${emptyLabel ?? ""}` : `(${count})`}</span>
                </span>
              </Label>
              {!empty && (
                <div className="ml-auto flex items-center gap-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setWholeKind(kind, items.map(archiveItemKey))}
                    disabled={all}
                    aria-label={`${t("sd.versioning.selectAll")} — ${t(`sd.versioning.kind.${kind}`)}`}
                    className="rounded px-1.5 py-0.5 text-muted-foreground hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
                  >
                    {t("sd.versioning.selectAll")}
                  </button>
                  <span aria-hidden className="text-muted-foreground/40">/</span>
                  <button
                    type="button"
                    onClick={() => setWholeKind(kind, [])}
                    disabled={!some}
                    aria-label={`${t("sd.versioning.selectNone")} — ${t(`sd.versioning.kind.${kind}`)}`}
                    className="rounded px-1.5 py-0.5 text-muted-foreground hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
                  >
                    {t("sd.versioning.selectNone")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpen(kind, !open)}
                    aria-expanded={open}
                    aria-controls={listId}
                    aria-label={`${t(open ? "sd.versioning.fold" : "sd.versioning.unfold")} — ${t(`sd.versioning.kind.${kind}`)}`}
                    className="ml-1 rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                  >
                    <ChevronDown aria-hidden size={16} className={cn("transition-transform", open && "rotate-180")} />
                  </button>
                </div>
              )}
            </div>
            <p className="pb-1 pl-6 text-xs leading-relaxed text-muted-foreground/80">{t(`sd.versioning.kindDesc.${kind}`)}</p>
            {open && (
              <ul id={listId} className="space-y-1 pb-1 pl-6">
                {items.map((item) => {
                  const key = archiveItemKey(item);
                  const id = `${idPrefix}-item-${kind}-${key}`;
                  const note = itemNote?.(kind, key);
                  return (
                    <li key={key} className="flex min-w-0 items-center gap-2">
                      <Checkbox id={id} checked={picked.has(key)} onCheckedChange={() => toggleItem(kind, key)} />
                      <Label htmlFor={id} className="flex min-w-0 cursor-pointer items-center gap-1.5 text-xs font-normal text-muted-foreground">
                        <TruncatedText text={archiveItemName(kind, item as never, t("sd.project.untitled"))} className="min-w-0" />
                        {note && (
                          <span className="shrink-0 rounded-full bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium leading-none text-amber-700 dark:text-amber-400">
                            {note}
                          </span>
                        )}
                      </Label>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}
