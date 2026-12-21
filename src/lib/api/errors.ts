import { ApiError } from "./client";

/** A refusal of the server in the page's words: its `code` (`sd.server.error.<code>`), else its own message. */
export function serverErrorMessage(err: unknown, t: (key: string) => string): string {
  if (err instanceof ApiError) {
    const key = `sd.server.error.${err.code}`;
    const said = t(key);
    if (said !== key) {
      return said.replace("{n}", String(err.detail.minLength ?? err.detail.maxBytes ?? ""));
    }
    return err.message;
  }
  return err instanceof Error ? err.message : String(err);
}
