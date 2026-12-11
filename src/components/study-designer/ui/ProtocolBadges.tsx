import { useState, type ReactNode } from "react";
import { Check, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { pageLanguage, useBadgeCategories } from "@/hooks/use-badge-categories";
import { BADGE_COLORS, badgeChipClass, badgeOutlineClass } from "@/lib/study-designer/badges";
import {
  addCategorizedBadge,
  badgeReplacedBy,
  categoryName,
  categoryOfLabel,
  describeBadge,
  joinBadgeLabel,
  type BadgeCategory,
} from "@/lib/study-designer/badge-categories";
import { generateId } from "@/lib/study-designer/defaults";
import type { BadgeColor, ProtocolBadge } from "@/lib/study-designer/types";
import { cn } from "@/lib/utils";

const chipBase = "inline-flex max-w-32 shrink-0 items-center gap-1 truncate rounded-full px-2 py-0.5 text-[10px] font-medium";

/** Radix Select forbids an empty value: this one stands for "no category". */
const NO_CATEGORY = "__none__";

interface CategoryChipProps {
  category: string;
  value: string;
  color: BadgeColor;
  /** Drawn before the category (a suggestion's `+`). */
  leading?: ReactNode;
  /** Drawn after the value (a remove button). */
  trailing?: ReactNode;
  className?: string;
}

/**
 * A categorized badge, GitLab's scoped label as Linkr draws it: the category half
 * filled in the category's colour, the value half on the page ground with the colour
 * as border and text. The `::` itself is not drawn: the change of fill marks it.
 */
export function CategoryChip({ category, value, color, leading, trailing, className }: CategoryChipProps) {
  return (
    <span
      className={cn("inline-flex max-w-48 shrink-0 items-center overflow-hidden rounded-full border text-[10px] font-medium", badgeOutlineClass(color), className)}
      title={`${category} · ${value}`}
      data-badge-category={category}
    >
      <span className={cn("inline-flex shrink-0 items-center gap-1 px-2 py-px", badgeChipClass(color))}>
        {leading}
        {category}
      </span>
      <span className={cn("flex min-w-0 items-center gap-1 border-l bg-background px-2 py-px", badgeOutlineClass(color))}>
        <span className="truncate">{value}</span>
        {trailing}
      </span>
    </span>
  );
}

function RemoveButton({ onRemove, label }: { onRemove: () => void; label?: string }) {
  return (
    <button type="button" onClick={onRemove} aria-label={label} className="-mr-0.5 rounded-full opacity-60 hover:opacity-100">
      <X size={10} />
    </button>
  );
}

interface ProtocolBadgeChipProps {
  badge: ProtocolBadge;
  /** The declared categories: a badge whose prefix names one shows two-tone. */
  categories?: BadgeCategory[];
  lang?: string;
  onRemove?: () => void;
  removeLabel?: string;
}

/** One badge, Linkr's look: a rounded chip in its colour, two-tone when it has a category. */
export function ProtocolBadgeChip({ badge, categories = [], lang = "fr", onRemove, removeLabel }: ProtocolBadgeChipProps) {
  const shown = describeBadge(badge.label, categories, lang);
  const remove = onRemove ? <RemoveButton onRemove={onRemove} label={removeLabel} /> : undefined;
  if (shown.category) {
    return <CategoryChip category={shown.categoryLabel} value={shown.value} color={shown.category.color} trailing={remove} />;
  }
  return (
    <span className={cn(chipBase, badgeChipClass(badge.color))} title={badge.label}>
      <span className="truncate">{badge.label}</span>
      {remove}
    </span>
  );
}

/** The badges of a card, on one row (overflow hidden). */
export function BadgeStrip({ badges, className, locale }: { badges: ProtocolBadge[]; className?: string; locale?: string }) {
  const { categories } = useBadgeCategories();
  if (!badges.length) return null;
  const lang = locale ?? pageLanguage();
  return (
    <div className={cn("flex min-w-0 items-center gap-1 overflow-hidden", className)} data-testid="badge-strip">
      {badges.map((b) => (
        <ProtocolBadgeChip key={b.id} badge={b} categories={categories} lang={lang} />
      ))}
    </div>
  );
}

/** A single swatch that opens Linkr's preset colours. */
export function BadgeColorButton({ value, onChange, label, className }: { value: BadgeColor; onChange: (c: BadgeColor) => void; label: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const swatch = BADGE_COLORS.find((c) => c.value === value)?.swatch ?? BADGE_COLORS[0].swatch;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={label}
          className={cn("flex size-9 shrink-0 items-center justify-center rounded-md border border-input bg-background hover:bg-accent", className)}
        >
          <span className={cn("size-4 rounded-full", swatch)} />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-auto p-2">
        <div className="grid grid-cols-4 gap-1.5">
          {BADGE_COLORS.map((c) => (
            <button
              key={c.value}
              type="button"
              aria-label={c.value}
              aria-pressed={c.value === value}
              onClick={() => {
                onChange(c.value);
                setOpen(false);
              }}
              className={cn("flex size-6 items-center justify-center rounded-full", c.swatch)}
            >
              {c.value === value && <Check size={12} className="text-white" />}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

interface BadgeEditorProps {
  value: ProtocolBadge[];
  onChange: (next: ProtocolBadge[]) => void;
  /** Badges of the other protocols, offered in one click (see `badgeSuggestions`). */
  suggestions: ProtocolBadge[];
  t: (key: string) => string;
  /** The page's language, for the categories' names; read from the page when omitted. */
  locale?: string;
}

/**
 * Linkr's badge editor (`badge-editor.tsx`, rewritten here): the attached chips,
 * each removable; the other protocols' badges as one-click suggestions; a new
 * label with its colour. With badge categories declared, a category is picked
 * before the value (the badge then takes the category's colour), and a value of an
 * exclusive category replaces the one the protocol has. Free text stays possible,
 * `Category::value` included.
 */
export function BadgeEditor({ value, onChange, suggestions, t, locale }: BadgeEditorProps) {
  const { categories } = useBadgeCategories();
  const [label, setLabel] = useState("");
  const [color, setColor] = useState<BadgeColor>("blue");
  const [categoryId, setCategoryId] = useState("");
  const lang = locale ?? pageLanguage();
  const category = categories.find((c) => c.id === categoryId);

  const composed = category && label.trim() ? joinBadgeLabel(categoryName(category, lang), label) : label.trim();
  const duplicate = !!composed && value.some((b) => b.label.trim().toLowerCase() === composed.toLowerCase());
  const replaced = composed && !duplicate ? badgeReplacedBy(value, composed, categories) : undefined;

  function add(badge: ProtocolBadge) {
    const next = addCategorizedBadge(value, badge, categories);
    if (next !== value) onChange(next);
  }

  function addTyped() {
    if (!composed || duplicate) return;
    // A categorized badge wears its category's colour, also where categories are unknown (a Linkr export).
    const own = categoryOfLabel(composed, categories);
    add({ id: generateId(), label: composed, color: own?.color ?? color });
    setLabel("");
  }

  const replacedText = replaced ? describeBadge(replaced.label, categories, lang).value : "";

  return (
    <div className="grid gap-2">
      <Label htmlFor="badge-new">{t("sd.badges.title")}</Label>
      {value.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5" data-testid="badge-attached">
          {value.map((b) => (
            <ProtocolBadgeChip
              key={b.id}
              badge={b}
              categories={categories}
              lang={lang}
              removeLabel={t("sd.badges.remove").replace("{name}", b.label)}
              onRemove={() => onChange(value.filter((x) => x.id !== b.id))}
            />
          ))}
        </div>
      )}
      {suggestions.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-muted-foreground">{t("sd.badges.suggestions")}</span>
          {suggestions.map((b) => {
            const shown = describeBadge(b.label, categories, lang);
            const name = t("sd.badges.addNamed").replace("{name}", b.label);
            const pick = () => add({ ...b, id: generateId(), color: shown.category?.color ?? b.color });
            if (shown.category) {
              return (
                <button key={b.id} type="button" onClick={pick} aria-label={name} className="cursor-pointer rounded-full opacity-70 hover:opacity-100">
                  <CategoryChip category={shown.categoryLabel} value={shown.value} color={shown.category.color} leading={<Plus size={10} />} />
                </button>
              );
            }
            return (
              <button
                key={b.id}
                type="button"
                onClick={pick}
                className={cn(chipBase, badgeChipClass(b.color), "cursor-pointer opacity-70 hover:opacity-100")}
                aria-label={name}
                title={name}
              >
                <Plus size={10} />
                {b.label}
              </button>
            );
          })}
        </div>
      )}
      <div className="flex items-center gap-2">
        {categories.length > 0 && (
          <Select value={categoryId || NO_CATEGORY} onValueChange={(v) => setCategoryId(v === NO_CATEGORY ? "" : v)}>
            <SelectTrigger className="w-40 shrink-0" aria-label={t("sd.badges.category")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_CATEGORY}>{t("sd.badges.noCategory")}</SelectItem>
              {categories.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  <span className={cn("size-2 shrink-0 rounded-full", BADGE_COLORS.find((x) => x.value === c.color)?.swatch)} />
                  {categoryName(c, lang)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <Input
          id="badge-new"
          // Enter adds the badge; it does not confirm the dialog.
          data-no-enter-submit
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              addTyped();
            }
          }}
          placeholder={t(category ? "sd.badges.valuePlaceholder" : "sd.badges.placeholder")}
          aria-invalid={duplicate || undefined}
        />
        {/* A categorized badge takes its category's colour: no colour to pick. */}
        {!category && <BadgeColorButton value={color} onChange={setColor} label={t("sd.badges.color")} />}
        <Button type="button" variant="outline" size="sm" className="h-9 gap-1" onClick={addTyped} disabled={!composed || duplicate}>
          <Plus size={14} />
          {t("sd.badges.add")}
        </Button>
      </div>
      {duplicate && <p className="text-xs text-destructive">{t("sd.badges.duplicate")}</p>}
      {replaced && <p className="text-xs text-muted-foreground">{t("sd.badges.replaces").replace("{value}", replacedText)}</p>}
    </div>
  );
}
