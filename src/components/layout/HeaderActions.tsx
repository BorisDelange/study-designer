import { useEffect, useState, type ReactNode } from "react";
import { BookOpen, Info, Languages, Moon, Sun, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { profileDisplayName, profileInitials } from "@/lib/user-profile";
import { useProfile } from "@/hooks/use-profile";
import { cn } from "@/lib/utils";
import { withBase, withoutBase } from "@/lib/base-path";

export interface HeaderActionsLabels {
  docs: string;
  about: string;
  docsShort: string;
  switchLanguage: string;
  toggleTheme: string;
  userMenu: string;
  noProfile: string;
  profile: string;
}

interface Props {
  locale: string;
  docsHref: string;
  aboutHref: string;
  /** On the About page: its button is shown as the current page. */
  aboutActive?: boolean;
  profileHref: string;
  labels: HeaderActionsLabels;
}

/**
 * The right of the header, in Linkr's order and styles (apps/web/src/components/layout/Header.tsx):
 * Docs as an amber button, About, the language, the theme, then the user's avatar whose menu
 * holds the profile. Settings are the sidebar's bottom entry.
 */
export default function HeaderActions({ locale, docsHref, aboutHref, aboutActive, profileHref, labels }: Props) {
  const profile = useProfile();
  const [dark, setDark] = useState(false);

  useEffect(() => setDark(document.documentElement.classList.contains("dark")), []);

  function toggleTheme() {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("theme", next ? "dark" : "light");
    } catch {
      // Site data blocked: the theme holds until the page is left.
    }
  }

  // The app changes the address as you move around (a protocol, a section, a tab):
  // switch language on the page you are on, not the one the site was built for. A protocol's
  // address has no file behind it: go straight to the app page with it, as the 404 page would
  // send it (`404.astro`), rather than through that page.
  function switchLanguage() {
    const path = withoutBase(window.location.pathname);
    const target = (locale === "fr" ? `/en${path === "/" ? "/" : path}` : path.replace(/^\/en/, "") || "/") + window.location.search;
    const protocol = target.match(/^(\/en)?\/protocols\//);
    window.location.href = withBase(protocol ? `${protocol[1] ?? ""}/?p=${encodeURIComponent(withBase(target))}` : target);
  }

  const name = profileDisplayName(profile);
  const initials = profileInitials(profile);

  return (
    <TooltipProvider>
    <div className="flex items-center gap-0.5">
      <Tip label={labels.docs}>
        <Button
          variant="ghost"
          size="sm"
          asChild
          className="gap-1.5 border border-amber-200 bg-amber-50 text-xs text-amber-700 hover:bg-amber-100 hover:text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-400 dark:hover:bg-amber-900"
        >
          <a href={docsHref} target="_blank" rel="noopener noreferrer" data-testid="header-docs">
            <BookOpen size={14} />
            {labels.docsShort}
          </a>
        </Button>
      </Tip>

      <Tip label={labels.about}>
        <Button variant="ghost" size="icon-sm" asChild className={cn("ml-1", aboutActive && "bg-accent text-accent-foreground")}>
          <a href={aboutHref} aria-label={labels.about} aria-current={aboutActive ? "page" : undefined}>
            <Info size={15} />
          </a>
        </Button>
      </Tip>

      <Tip label={labels.switchLanguage}>
        <Button variant="ghost" size="sm" className="gap-1.5 text-xs" onClick={switchLanguage} aria-label={labels.switchLanguage}>
          <Languages size={14} />
          {locale.toUpperCase()}
        </Button>
      </Tip>

      <Tip label={labels.toggleTheme}>
        <Button variant="ghost" size="icon-sm" onClick={toggleTheme} aria-label={labels.toggleTheme}>
          {dark ? <Sun size={15} /> : <Moon size={15} />}
        </Button>
      </Tip>

      <div className="ml-1">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" className="rounded-full" aria-label={labels.userMenu} data-testid="user-menu">
              <span className="flex size-7 items-center justify-center rounded-full bg-primary text-[11px] font-medium text-primary-foreground">
                {initials || <UserRound size={14} />}
              </span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-56">
            <DropdownMenuLabel className="font-normal">
              {name ? (
                <>
                  <p className="text-sm font-medium text-foreground">{name}</p>
                  {profile.affiliation && <p className="text-xs text-muted-foreground">{profile.affiliation}</p>}
                </>
              ) : (
                <p className="text-xs text-muted-foreground">{labels.noProfile}</p>
              )}
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <a href={profileHref}>
                <UserRound size={14} />
                {labels.profile}
              </a>
            </DropdownMenuItem>

          </DropdownMenuContent>
        </DropdownMenu>
      </div>

    </div>
    </TooltipProvider>
  );
}

function Tip({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  );
}
