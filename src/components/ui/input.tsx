// Differs from Linkr: its classes are exported as `INPUT_CLASS`, for a field that cannot be an <Input>.
import * as React from "react"

import { cn } from "@/lib/utils"

/**
 * Linkr's field look (height, text, border, the focus ring in `--ring`), for a field
 * that cannot be an <Input>: a native <select>, a date, an input of a hand-made picker.
 * Use it rather than writing border and focus classes by hand.
 */
const INPUT_CLASS = cn(
  "text-foreground file:text-foreground placeholder:text-muted-foreground selection:bg-primary selection:text-primary-foreground dark:bg-input/30 border-input h-8 w-full min-w-0 rounded-md border bg-transparent px-3 py-1 text-[13px] shadow-xs transition-[color,box-shadow] outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-[13px] file:font-medium disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
  "focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]",
  "aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive",
)

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(INPUT_CLASS, className)}
      {...props}
    />
  )
}

export { Input, INPUT_CLASS }
