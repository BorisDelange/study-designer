import { Building2, Mail, Phone } from "lucide-react";
import { personAffiliation, personText, professionLabel } from "@/lib/study-designer/person";
import { TruncatedText } from "@/components/ui/truncated-text";
import type { Author } from "@/lib/study-designer/types";
import { cn } from "@/lib/utils";

type T = (key: string) => string;

/** Avatar colours, picked from the name so an author keeps theirs across renders and pages. */
const AVATAR = [
  "bg-violet-500/15 text-violet-700 dark:text-violet-300",
  "bg-blue-500/15 text-blue-700 dark:text-blue-300",
  "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  "bg-rose-500/15 text-rose-700 dark:text-rose-300",
  "bg-cyan-500/15 text-cyan-700 dark:text-cyan-300",
];

export function avatarClass(name: string): string {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR[h % AVATAR.length];
}

export function initials(a: Pick<Author, "firstName" | "lastName">): string {
  return ((a.firstName.trim()[0] ?? "") + (a.lastName.trim()[0] ?? "")).toUpperCase() || "?";
}

/** The round avatar of a person: their initials, in a colour picked from their name. */
export function AuthorAvatar({ author, size = "md" }: { author: Pick<Author, "firstName" | "lastName">; size?: "sm" | "md" }) {
  const name = `${author.firstName} ${author.lastName}`.trim();
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full font-semibold",
        size === "sm" ? "size-7 text-xs" : "size-10 text-sm",
        avatarClass(name || "?"),
      )}
      aria-hidden
    >
      {initials(author)}
    </span>
  );
}

/** An author in read mode: avatar, name, role and profession as chips, then how to reach them. */
export function AuthorCard({ author, t, locale }: { author: Author; t: T; locale: string }) {
  const name = [author.title, author.firstName, author.lastName].map((s) => s?.trim()).filter(Boolean).join(" ") || t("sd.generalInfo.authorName");
  const profession = professionLabel(author, t, locale);
  const specialty = personText(author, "specialty", locale);
  const position = personText(author, "position", locale);
  const affiliation = personAffiliation(author);
  return (
    <div className="flex items-start gap-3 rounded-xl border bg-card p-4 shadow-sm">
      <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold", avatarClass(name))} aria-hidden>
        {initials(author)}
      </span>
      <div className="min-w-0 flex-1 space-y-1.5">
        <TruncatedText text={name} className="text-sm font-medium text-foreground" />
        {(author.role || profession || specialty) && (
          <div className="flex flex-wrap gap-1.5">
            {author.role && (
              <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-medium text-violet-700 dark:bg-violet-950 dark:text-violet-300">{author.role}</span>
            )}
            {profession && <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium text-secondary-foreground">{profession}</span>}
            {specialty && <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium text-secondary-foreground">{specialty}</span>}
          </div>
        )}
        {(affiliation || position) && (
          <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            <Building2 size={12} className="shrink-0" />
            <TruncatedText text={[position, affiliation].filter(Boolean).join(" · ")} />
          </div>
        )}
        {(author.email || author.phone || author.orcid) && (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            {author.email && (
              <a href={`mailto:${author.email}`} className="flex min-w-0 items-center gap-1.5 text-muted-foreground hover:text-foreground hover:underline">
                <Mail size={12} className="shrink-0" />
                <span className="truncate">{author.email}</span>
              </a>
            )}
            {author.phone && (
              <a href={`tel:${author.phone.replace(/\s+/g, "")}`} className="flex min-w-0 items-center gap-1.5 text-muted-foreground hover:text-foreground hover:underline">
                <Phone size={12} className="shrink-0" />
                <span className="truncate">{author.phone}</span>
              </a>
            )}
            {author.orcid && (
              <a
                href={`https://orcid.org/${author.orcid}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 font-mono text-muted-foreground hover:text-foreground hover:underline"
              >
                <span className="rounded-sm bg-[#a6ce39] px-1 text-[9px] font-bold text-white" aria-hidden>iD</span>
                {author.orcid}
              </a>
            )}
          </p>
        )}
      </div>
    </div>
  );
}
