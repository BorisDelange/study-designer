import { Languages } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  currentLocale: string;
  currentPath: string;
}

export default function LanguageSwitcher({ currentLocale, currentPath }: Props) {
  const label = currentLocale === "fr" ? "EN" : "FR";

  const targetFor = (path: string) =>
    currentLocale === "fr" ? `/en${path === "/" ? "/" : path}` : path.replace(/^\/en/, "") || "/";

  return (
    <a
      href={targetFor(currentPath)}
      // The app changes the address as you move around (a protocol, a section, a tab):
      // switch language on the page you are on, not the one the site was built for.
      onClick={(e) => {
        e.preventDefault();
        window.location.href = targetFor(window.location.pathname) + window.location.search;
      }}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
      )}
      aria-label={`Switch to ${label}`}
    >
      <Languages className="h-4 w-4" />
      <span>{label}</span>
    </a>
  );
}
