import { useCallback, useEffect, useId, useState } from "react";
import { Check, Plus, Tag, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorDialog } from "@/components/ui/error-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useBadgeCategories } from "@/hooks/use-badge-categories";
import {
  BADGE_CATEGORY_LANGUAGES,
  categoryName,
  categoryNameError,
  countCategoryBadges,
  newBadgeCategory,
  renameBadgeCategory,
  renameCategoryInProtocols,
  type BadgeCategory,
  type BadgeCategoryLanguage,
  type CategoryNameError,
} from "@/lib/study-designer/badge-categories";
import { generateId } from "@/lib/study-designer/defaults";
import { STORAGE_KEY, readStoredProtocols } from "@/lib/study-designer/persistence";
import type { BadgeColor, StudyProtocol } from "@/lib/study-designer/types";
import { cn } from "@/lib/utils";
import ConfirmDialog from "@/components/study-designer/ui/ConfirmDialog";
import { InfoTip } from "@/components/study-designer/ui/InfoTip";
import { BadgeColorButton, CategoryChip } from "@/components/study-designer/ui/ProtocolBadges";
import { SubsectionHeader } from "@/components/study-designer/ui/SectionHeader";

interface BadgeCategoriesPanelProps {
  t: (key: string) => string;
  locale: string;
}

const NAME_LABEL: Record<BadgeCategoryLanguage, string> = { fr: "sd.badgeCategories.nameFr", en: "sd.badgeCategories.nameEn" };
const NAME_PLACEHOLDER: Record<BadgeCategoryLanguage, string> = { fr: "sd.badgeCategories.namePlaceholder", en: "sd.badgeCategories.namePlaceholderEn" };
const NAME_ERROR: Record<Exclude<CategoryNameError, null> | "required", string> = {
  colon: "sd.badgeCategories.nameNoColon",
  taken: "sd.badgeCategories.nameExists",
  required: "sd.badgeCategories.nameRequired",
};

/** The protocols as stored, followed across tabs: the panel runs outside the protocol app. */
function useStoredProtocols(): { projects: StudyProtocol[]; reload: () => void } {
  const [projects, setProjects] = useState<StudyProtocol[]>([]);
  const reload = useCallback(() => setProjects(readStoredProtocols()), []);
  useEffect(() => {
    reload();
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) reload();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [reload]);
  return { projects, reload };
}

/**
 * The badge categories of this browser, Linkr's workspace badge categories: each
 * with a sample chip, its colour, its name in French and English, how many badges
 * use it, whether it is exclusive, and a delete; then a form to add one. Renaming
 * rewrites the protocols' badges after a confirmation that gives their count.
 * Works outside the protocol app: it reads and writes the stored protocols itself.
 */
export default function BadgeCategoriesPanel({ t, locale }: BadgeCategoriesPanelProps) {
  const { categories, loaded, save } = useBadgeCategories();
  const { projects, reload } = useStoredProtocols();
  const [toRename, setToRename] = useState<{ previous: BadgeCategory; next: BadgeCategory; lang: BadgeCategoryLanguage; count: number } | null>(null);
  const [toDelete, setToDelete] = useState<BadgeCategory | null>(null);
  const [failed, setFailed] = useState(false);

  function store(list: BadgeCategory[]): boolean {
    try {
      save(list);
      return true;
    } catch {
      setFailed(true);
      return false;
    }
  }

  function patch(id: string, changes: Partial<BadgeCategory>) {
    store(categories.map((c) => (c.id === id ? { ...c, ...changes } : c)));
  }

  function applyRename(previous: BadgeCategory, next: BadgeCategory) {
    try {
      renameBadgeCategory(categories, previous, next, locale);
    } catch {
      setFailed(true);
    }
    reload();
  }

  /** A rename that touches badges asks first; one that touches none is saved at once. */
  function rename(category: BadgeCategory, lang: BadgeCategoryLanguage, name: string) {
    const next = { ...category, name: { ...category.name, [lang]: name.trim() } };
    const count = renameCategoryInProtocols(projects, category, next, locale).changed;
    if (count > 0) setToRename({ previous: category, next, lang, count });
    else applyRename(category, next);
  }

  if (!loaded) return null;

  const renameFrom = toRename ? toRename.previous.name[toRename.lang] || categoryName(toRename.previous, toRename.lang) : "";
  const renameTo = toRename ? toRename.next.name[toRename.lang] || categoryName(toRename.next, toRename.lang) : "";

  return (
    <div className="space-y-4" data-testid="badge-categories">
      <SubsectionHeader title={t("sd.badgeCategories.title")} description={t("sd.badgeCategories.info")} />

      {categories.length === 0 ? (
        <Card className="py-0">
          <EmptyState icon={Tag} title={t("sd.badgeCategories.empty")} description={t("sd.badgeCategories.emptyDesc")} className="py-8" />
        </Card>
      ) : (
        <ul className="space-y-2">
          {categories.map((category) => (
            <CategoryRow
              key={category.id}
              category={category}
              categories={categories}
              count={countCategoryBadges(projects, category)}
              t={t}
              locale={locale}
              onPatch={(changes) => patch(category.id, changes)}
              onRename={(lang, name) => rename(category, lang, name)}
              onDelete={() => setToDelete(category)}
            />
          ))}
        </ul>
      )}

      <AddCategoryForm categories={categories} t={t} onAdd={(category) => store([...categories, category])} />

      <ConfirmDialog
        open={toRename !== null}
        onClose={() => setToRename(null)}
        onConfirm={() => {
          const pending = toRename;
          setToRename(null);
          if (pending) applyRename(pending.previous, pending.next);
        }}
        title={t("sd.badgeCategories.renameTitle")}
        message={t("sd.badgeCategories.renameDesc")
          .replace("{from}", renameFrom)
          .replace("{to}", renameTo)
          .replace("{count}", String(toRename?.count ?? 0))}
        confirmLabel={t("sd.badgeCategories.renameConfirm")}
        cancelLabel={t("sd.dialog.cancel")}
      />
      <ConfirmDialog
        open={toDelete !== null}
        onClose={() => setToDelete(null)}
        onConfirm={() => {
          const pending = toDelete;
          setToDelete(null);
          if (pending) store(categories.filter((c) => c.id !== pending.id));
        }}
        title={t("sd.badgeCategories.deleteTitle")}
        message={t("sd.badgeCategories.deleteDesc")
          .replace("{name}", toDelete ? categoryName(toDelete, locale) : "")
          .replace("{count}", String(toDelete ? countCategoryBadges(projects, toDelete) : 0))}
        confirmLabel={t("sd.confirm.delete")}
        cancelLabel={t("sd.dialog.cancel")}
        variant="destructive"
      />
      <ErrorDialog
        open={failed}
        onClose={() => setFailed(false)}
        title={t("sd.badgeCategories.saveError")}
        message={t("sd.badgeCategories.saveErrorDesc")}
      />
    </div>
  );
}

function usedByLabel(count: number, t: (key: string) => string): string {
  if (count === 0) return t("sd.badgeCategories.usedByNone");
  if (count === 1) return t("sd.badgeCategories.usedByOne");
  return t("sd.badgeCategories.usedBy").replace("{count}", String(count));
}

interface CategoryRowProps {
  category: BadgeCategory;
  categories: BadgeCategory[];
  count: number;
  t: (key: string) => string;
  locale: string;
  onPatch: (changes: Partial<BadgeCategory>) => void;
  onRename: (lang: BadgeCategoryLanguage, name: string) => void;
  onDelete: () => void;
}

function CategoryRow({ category, categories, count, t, locale, onPatch, onRename, onDelete }: CategoryRowProps) {
  const ids = useId();
  const name = categoryName(category, locale);
  return (
    <li aria-label={name}>
      <Card className="gap-3 px-3 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <BadgeColorButton value={category.color} onChange={(color) => onPatch({ color })} label={t("sd.badgeCategories.color")} className="size-8" />
          <CategoryChip category={name} value={t("sd.badgeCategories.sampleValue")} color={category.color} />
          <div className="ml-auto flex shrink-0 items-center gap-3">
            <span className="text-xs text-muted-foreground">{usedByLabel(count, t)}</span>
            <div className="flex items-center gap-1.5">
              <Checkbox
                id={`${ids}-exclusive`}
                checked={category.exclusive}
                onCheckedChange={(checked) => onPatch({ exclusive: checked === true })}
              />
              <Label htmlFor={`${ids}-exclusive`} className="text-xs font-normal text-muted-foreground">
                {t("sd.badgeCategories.exclusive")}
              </Label>
              <InfoTip label={t("sd.info.field")}>{t("sd.badgeCategories.exclusiveInfo")}</InfoTip>
            </div>
            <Button variant="ghost" size="icon-sm" aria-label={t("sd.badgeCategories.delete")} onClick={onDelete} className="text-destructive hover:text-destructive">
              <Trash2 size={14} />
            </Button>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {BADGE_CATEGORY_LANGUAGES.map((lang) => (
            <NameField
              key={lang}
              id={`${ids}-${lang}`}
              label={t(NAME_LABEL[lang])}
              value={category.name[lang]}
              error={(draft) => {
                const other = BADGE_CATEGORY_LANGUAGES.find((l) => l !== lang)!;
                if (!draft.trim() && !category.name[other].trim()) return t(NAME_ERROR.required);
                const why = categoryNameError(categories, draft, category.id);
                return why ? t(NAME_ERROR[why]) : null;
              }}
              onCommit={(next) => onRename(lang, next)}
              t={t}
            />
          ))}
        </div>
      </Card>
    </li>
  );
}

interface NameFieldProps {
  id: string;
  label: string;
  value: string;
  /** Why `draft` cannot be saved, or null. */
  error: (draft: string) => string | null;
  onCommit: (next: string) => void;
  t: (key: string) => string;
}

/**
 * A category's name in one language, saved by its check button or Enter, never on
 * blur: a rename rewrites badges across every protocol, so it does not happen by
 * clicking away. Escape or the cross puts the name back.
 */
function NameField({ id, label, value, error, onCommit, t }: NameFieldProps) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const dirty = draft.trim() !== value.trim();
  const message = dirty ? error(draft) : null;
  const canSave = dirty && !message;
  const commit = () => {
    if (canSave) onCommit(draft);
  };

  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              commit();
            } else if (e.key === "Escape") {
              e.preventDefault();
              setDraft(value);
            }
          }}
          aria-invalid={!!message || undefined}
          className={cn(dirty && "pr-16")}
        />
        {dirty && (
          <div className="absolute top-1/2 right-1 flex -translate-y-1/2 items-center gap-0.5">
            <Button type="button" variant="ghost" size="icon-xs" aria-label={t("sd.badgeCategories.cancel")} onClick={() => setDraft(value)} className="text-muted-foreground">
              <X size={13} />
            </Button>
            <Button type="button" variant="ghost" size="icon-xs" aria-label={t("sd.badgeCategories.save")} onClick={commit} disabled={!canSave} className="text-primary">
              <Check size={13} />
            </Button>
          </div>
        )}
      </div>
      {message && <p className="text-xs text-destructive">{message}</p>}
    </div>
  );
}

function AddCategoryForm({ categories, t, onAdd }: { categories: BadgeCategory[]; t: (key: string) => string; onAdd: (category: BadgeCategory) => boolean }) {
  const ids = useId();
  const [names, setNames] = useState<Record<BadgeCategoryLanguage, string>>({ fr: "", en: "" });
  const [color, setColor] = useState<BadgeColor>("blue");
  const errors = Object.fromEntries(BADGE_CATEGORY_LANGUAGES.map((l) => [l, categoryNameError(categories, names[l])])) as Record<BadgeCategoryLanguage, CategoryNameError>;
  const canAdd = BADGE_CATEGORY_LANGUAGES.some((l) => names[l].trim()) && BADGE_CATEGORY_LANGUAGES.every((l) => !errors[l]);

  function add() {
    if (!canAdd) return;
    if (onAdd(newBadgeCategory(generateId(), names, color))) setNames({ fr: "", en: "" });
  }

  return (
    <Card className="gap-3 px-3 py-3">
      <div className="flex items-center gap-1">
        <p className="text-sm font-medium">{t("sd.badgeCategories.add")}</p>
        <InfoTip label={t("sd.info.field")}>{t("sd.badgeCategories.nameInfo")}</InfoTip>
      </div>
      <div className="flex flex-wrap items-start gap-2">
        {BADGE_CATEGORY_LANGUAGES.map((lang) => (
          <div key={lang} className="min-w-40 flex-1 space-y-1.5">
            <Label htmlFor={`${ids}-${lang}`}>{t(NAME_LABEL[lang])}</Label>
            <Input
              id={`${ids}-${lang}`}
              value={names[lang]}
              onChange={(e) => setNames((n) => ({ ...n, [lang]: e.target.value }))}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  add();
                }
              }}
              placeholder={t(NAME_PLACEHOLDER[lang])}
              aria-invalid={!!errors[lang] || undefined}
            />
            {errors[lang] && <p className="text-xs text-destructive">{t(NAME_ERROR[errors[lang]!])}</p>}
          </div>
        ))}
        <div className="flex items-center gap-2 self-start pt-6.5">
          <BadgeColorButton value={color} onChange={setColor} label={t("sd.badgeCategories.color")} />
          <Button type="button" variant="outline" className="h-9 gap-1" onClick={add} disabled={!canAdd}>
            <Plus size={14} />
            {t("sd.badgeCategories.addButton")}
          </Button>
        </div>
      </div>
    </Card>
  );
}
