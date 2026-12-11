/**
 * Window events the footer sends to the protocol app. The footer is rendered by
 * the page layout, outside the React island that owns the protocols, so it
 * cannot reach the app's reducer directly.
 */
export const STUDY_DESIGNER_EVENTS = {
  /** Download one file holding every protocol in this browser. */
  backupAll: "study-designer:backup-all",
  /** Delete every protocol and start again from the example study. */
  resetAll: "study-designer:reset-all",
} as const;
