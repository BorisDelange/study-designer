// Differs from Linkr: its classes are exported as `TEXTAREA_CLASS`, for a textarea that cannot be a <Textarea>.
import * as React from "react"

import { cn } from "@/lib/utils"

/** Linkr's textarea look, for a textarea that cannot be a <Textarea> (see `INPUT_CLASS`). */
const TEXTAREA_CLASS =
  "border-input placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive dark:bg-input/30 flex field-sizing-content min-h-16 w-full rounded-md border bg-transparent px-3 py-2 text-[13px] shadow-xs transition-[color,box-shadow] outline-none focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(TEXTAREA_CLASS, className)}
      {...props}
    />
  )
}

export { Textarea, TEXTAREA_CLASS }
