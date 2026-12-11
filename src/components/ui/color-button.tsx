import { useState } from "react";
import { Check } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/**
 * Adapted from Linkr's `BadgeColorButton` (apps/web/src/components/ui/badge-color-button.tsx):
 * a single swatch that opens a popover with the palette and a custom colour. Changes: the
 * values are hex colours (a phase's colour goes into SVG and reports, not Tailwind classes),
 * the palette is passed in, and the labels come as props.
 */
interface ColorButtonProps {
  value: string;
  onChange: (color: string) => void;
  palette: readonly string[];
  label: string;
  customLabel: string;
  disabled?: boolean;
  className?: string;
}

export function ColorButton({ value, onChange, palette, label, customLabel, disabled, className }: ColorButtonProps) {
  const [open, setOpen] = useState(false);
  const custom = !palette.some((c) => c.toLowerCase() === value.toLowerCase());

  return (
    <Popover open={open} onOpenChange={(next) => { if (!disabled) setOpen(next); }}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          aria-label={label}
          title={label}
          className={cn(
            "flex size-8 shrink-0 items-center justify-center rounded-md border transition-colors",
            disabled ? "cursor-default opacity-60" : "hover:bg-accent/50",
            className,
          )}
        >
          <span className="size-4 rounded-full" style={{ backgroundColor: value }} />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={4} className="w-auto p-2">
        <div className="flex items-center gap-1.5">
          {palette.map((c) => {
            const selected = c.toLowerCase() === value.toLowerCase();
            return (
              <button
                key={c}
                type="button"
                title={c}
                aria-label={c}
                aria-pressed={selected}
                onClick={() => { onChange(c); setOpen(false); }}
                style={{ backgroundColor: c }}
                className={cn(
                  "flex size-6 items-center justify-center rounded-full ring-offset-background transition-all",
                  selected ? "ring-2 ring-ring ring-offset-2" : "hover:ring-1 hover:ring-ring hover:ring-offset-1",
                )}
              >
                {selected && <Check size={12} className="text-white drop-shadow" />}
              </button>
            );
          })}
          <label
            title={customLabel}
            className={cn(
              "relative size-6 cursor-pointer overflow-hidden rounded-full ring-offset-background transition-all",
              "bg-[conic-gradient(red,yellow,lime,aqua,blue,magenta,red)]",
              custom ? "ring-2 ring-ring ring-offset-2" : "hover:ring-1 hover:ring-ring hover:ring-offset-1",
            )}
          >
            <input
              type="color"
              aria-label={customLabel}
              value={/^#[0-9a-f]{6}$/i.test(value) ? value : "#6366f1"}
              onChange={(e) => onChange(e.target.value)}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
          </label>
        </div>
      </PopoverContent>
    </Popover>
  );
}
