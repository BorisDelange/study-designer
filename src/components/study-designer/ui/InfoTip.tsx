import type { ReactNode } from "react";
import { Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

interface InfoTipProps {
  /** The button's accessible name. Keep it free of the field's own name, or `getByLabel` and screen readers mistake the button for the field. */
  label: string;
  children: ReactNode;
  side?: "top" | "right" | "bottom" | "left";
  align?: "start" | "center" | "end";
  /** `card` for rich content (links, several paragraphs); plain text keeps the default dark tooltip. */
  variant?: "default" | "card";
  className?: string;
  contentClassName?: string;
}

/**
 * An info icon that explains what sits beside it: a section's purpose next to
 * its title, what a field expects next to its label. Opens on hover and on
 * keyboard focus. Help lives here rather than as visible text under a title.
 */
export function InfoTip({ label, children, side = "top", align = "center", variant = "default", className, contentClassName }: InfoTipProps) {
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button type="button" variant="ghost" size="icon-xs" aria-label={label} className={cn("size-5 text-muted-foreground hover:text-foreground", className)}>
            <Info className="size-3.5" />
          </Button>
        </TooltipTrigger>
        <TooltipContent
          variant={variant}
          side={side}
          align={align}
          className={cn("max-w-xs whitespace-pre-line text-left text-pretty", contentClassName)}
        >
          {children}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
