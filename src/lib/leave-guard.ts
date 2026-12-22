/**
 * What a page holds unsaved, asked before another page of the site opens in its place (the
 * site is one application: no `beforeunload` then). A guard returns the question to ask, or
 * `null` when nothing would be lost; the first question is asked with the browser's dialog,
 * as `beforeunload` asks before the window closes.
 */
type LeaveGuard = () => string | null;

const guards = new Set<LeaveGuard>();

/** Adds a guard; returns its removal (an effect's clean-up). */
export function addLeaveGuard(guard: LeaveGuard): () => void {
  guards.add(guard);
  return () => {
    guards.delete(guard);
  };
}

/** Whether the page may be left: nothing unsaved, or the user said so. */
export function mayLeavePage(confirm: (message: string) => boolean = (m) => window.confirm(m)): boolean {
  for (const guard of guards) {
    const message = guard();
    if (message !== null) return confirm(message);
  }
  return true;
}
