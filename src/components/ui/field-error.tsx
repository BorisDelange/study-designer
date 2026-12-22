import { TriangleAlert } from "lucide-react";

/** Why the value of the field above cannot be sent, as Linkr's `FieldError`; nothing without a message. */
export function FieldError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p className="flex items-center gap-1 text-xs text-destructive">
      <TriangleAlert size={12} className="shrink-0" />
      {message}
    </p>
  );
}
