import { useState } from "react";
import { Check, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { BADGE_COLORS, addBadge, badgeChipClass } from "@/lib/study-designer/badges";
import { generateId } from "@/lib/study-designer/defaults";
import type { BadgeColor, ProtocolBadge } from "@/lib/study-designer/types";
import { cn } from "@/lib/utils";

const chipBase = "inline-flex max-w-32 shrink-0 items-center gap-1 truncate rounded-full px-2 py-0.5 text-[10px] font-medium";

/** One badge, Linkr's look: a rounded chip in its colour. */
export function ProtocolBadgeChip({ badge, onRemove, removeLabel }: { badge: ProtocolBadge; onRemove?: () => void; removeLabel?: string }) {
  return (
    <span className={cn(chipBase, badgeChipClass(badge.color))} title={badge.label}>
      <span className="truncate">{badge.label}</span>
      {onRemove && (
        <button type="button" onClick={onRemove} aria-label={removeLabel} className="-mr-0.5 rounded-full opacity-60 hover:opacity-100">
          <X size={10} />
        </button>
      )}
    </span>
  );
}

/** The badges of a card, on one row (overflow hidden). */
export function BadgeStrip({ badges, className }: { badges: ProtocolBadge[]; className?: string }) {
  if (!badges.length) return null;
  return (
    <div className={cn("flex min-w-0 items-center gap-1 overflow-hidden", className)} data-testid="badge-strip">
      {badges.map((b) => (
        <ProtocolBadgeChip key={b.id} badge={b} />
      ))}
    </div>
  );
}

/** A single swatch that opens Linkr's preset colours. */
function BadgeColorButton({ value, onChange, label }: { value: BadgeColor; onChange: (c: BadgeColor) => void; label: string }) {
  const [open, setOpen] = useState(false);
  const swatch = BADGE_COLORS.find((c) => c.value === value)?.swatch ?? BADGE_COLORS[0].swatch;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={label}
          className="flex size-9 shrink-0 items-center justify-center rounded-md border border-input bg-background hover:bg-accent"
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
}

/**
 * Linkr's badge editor (`badge-editor.tsx`, rewritten here): the attached chips,
 * each removable; the other protocols' badges as one-click suggestions; a new
 * label with its colour.
 */
export function BadgeEditor({ value, onChange, suggestions, t }: BadgeEditorProps) {
  const [label, setLabel] = useState("");
  const [color, setColor] = useState<BadgeColor>("blue");
  const duplicate = !!label.trim() && value.some((b) => b.label.trim().toLowerCase() === label.trim().toLowerCase());

  function addTyped() {
    const next = addBadge(value, label, color, generateId());
    if (next !== value) onChange(next);
    setLabel("");
  }

  return (
    <div className="grid gap-2">
      <Label htmlFor="badge-new">{t("sd.badges.title")}</Label>
      {value.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5" data-testid="badge-attached">
          {value.map((b) => (
            <ProtocolBadgeChip
              key={b.id}
              badge={b}
              removeLabel={t("sd.badges.remove").replace("{name}", b.label)}
              onRemove={() => onChange(value.filter((x) => x.id !== b.id))}
            />
          ))}
        </div>
      )}
      {suggestions.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-muted-foreground">{t("sd.badges.suggestions")}</span>
          {suggestions.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => onChange(addBadge(value, b.label, b.color, generateId()))}
              className={cn(chipBase, badgeChipClass(b.color), "cursor-pointer opacity-70 hover:opacity-100")}
              aria-label={t("sd.badges.addNamed").replace("{name}", b.label)}
              title={t("sd.badges.addNamed").replace("{name}", b.label)}
            >
              <Plus size={10} />
              {b.label}
            </button>
          ))}
        </div>
      )}
      <div className="flex items-center gap-2">
        <Input
          id="badge-new"
          // Enter adds the badge; it does not confirm the dialog.
          data-no-enter-submit
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (!duplicate) addTyped();
            }
          }}
          placeholder={t("sd.badges.placeholder")}
          aria-invalid={duplicate || undefined}
        />
        <BadgeColorButton value={color} onChange={setColor} label={t("sd.badges.color")} />
        <Button type="button" variant="outline" size="sm" className="h-9 gap-1" onClick={addTyped} disabled={!label.trim() || duplicate}>
          <Plus size={14} />
          {t("sd.badges.add")}
        </Button>
      </div>
      {duplicate && <p className="text-xs text-destructive">{t("sd.badges.duplicate")}</p>}
    </div>
  );
}
