import { useEffect, useState } from "react";
import { BookOpen, Download, Languages, Moon, RotateCcw, Sun, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import ConfirmDialog from "@/components/study-designer/ui/ConfirmDialog";
import { STUDY_DESIGNER_EVENTS } from "@/lib/study-designer/app-events";
import { profileDisplayName, profileInitials } from "@/lib/user-profile";
import { useProfile } from "@/hooks/use-profile";

export interface HeaderActionsLabels {
  docs: string;
  docsShort: string;
  switchLanguage: string;
  toggleTheme: string;
  userMenu: string;
  noProfile: string;
  profile: string;
  backupAll: string;
  reset: string;
  resetConfirm: string;
  cancel: string;
}

interface Props {
  locale: string;
  docsHref: string;
  profileHref: string;
  /** Show the actions on every protocol (back up all, reset): only on pages that run the app. */
  appActions: boolean;
  labels: HeaderActionsLabels;
}

/**
 * The right of the header, in Linkr's order and styles (apps/web/src/components/layout/Header.tsx):
 * Docs as an amber button, the language, the theme, then the user's avatar whose menu holds
 * the profile and the app-wide actions. Linkr has no settings button: settings go through
 * the avatar, and so they do here.
 */
export default function HeaderActions({ locale, docsHref, profileHref, appActions, labels }: Props) {
  const profile = useProfile();
  const [dark, setDark] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);

  useEffect(() => setDark(document.documentElement.classList.contains("dark")), []);

  function toggleTheme() {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("theme", next ? "dark" : "light");
  }

  // The app changes the address as you move around (a protocol, a section, a tab):
  // switch language on the page you are on, not the one the site was built for.
  function switchLanguage() {
    const path = window.location.pathname;
    const target = locale === "fr" ? `/en${path === "/" ? "/" : path}` : path.replace(/^\/en/, "") || "/";
    window.location.href = target + window.location.search;
  }

  const name = profileDisplayName(profile);
  const initials = profileInitials(profile);

  return (
    <div className="flex items-center gap-0.5">
      <Button
        variant="ghost"
        size="sm"
        asChild
        title={labels.docs}
        className="gap-1.5 border border-amber-200 bg-amber-50 text-xs text-amber-700 hover:bg-amber-100 hover:text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-400 dark:hover:bg-amber-900"
      >
        <a href={docsHref} target="_blank" rel="noopener noreferrer" data-testid="header-docs">
          <BookOpen size={14} />
          {labels.docsShort}
        </a>
      </Button>

      <Button variant="ghost" size="sm" className="ml-1 gap-1.5 text-xs" onClick={switchLanguage} aria-label={labels.switchLanguage} title={labels.switchLanguage}>
        <Languages size={14} />
        {locale.toUpperCase()}
      </Button>

      <Button variant="ghost" size="icon-sm" onClick={toggleTheme} aria-label={labels.toggleTheme} title={labels.toggleTheme}>
        {dark ? <Sun size={15} /> : <Moon size={15} />}
      </Button>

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
            {appActions && (
              <>
                <DropdownMenuItem onClick={() => window.dispatchEvent(new Event(STUDY_DESIGNER_EVENTS.backupAll))}>
                  <Download size={14} />
                  {labels.backupAll}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={() => setResetOpen(true)}>
                  <RotateCcw size={14} />
                  {labels.reset}
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <ConfirmDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={() => window.dispatchEvent(new Event(STUDY_DESIGNER_EVENTS.resetAll))}
        title={labels.reset}
        message={labels.resetConfirm}
        confirmLabel={labels.reset}
        cancelLabel={labels.cancel}
        variant="destructive"
      />
    </div>
  );
}
