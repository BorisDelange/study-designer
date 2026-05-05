import { Languages } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  currentLocale: string;
  currentPath: string;
}

export default function LanguageSwitcher({ currentLocale, currentPath }: Props) {
  const label = currentLocale === "fr" ? "EN" : "FR";

  let targetPath: string;
  if (currentLocale === "fr") {
    targetPath = `/en${currentPath === "/" ? "/" : currentPath}`;
  } else {
    targetPath = currentPath.replace(/^\/en/, "") || "/";
  }

  return (
    <a
      href={targetPath}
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
