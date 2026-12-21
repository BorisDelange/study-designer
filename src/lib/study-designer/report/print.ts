/**
 * Print the report through the browser's dialog, where "Save as PDF" makes the
 * PDF: Linkr's `printHtml` (lib/cohort-report/export.ts), plus a wait for the
 * report's pagination script, which lays the A4 sheets out after load and marks
 * `body[data-ready]` when done. The frame is A4-sized but off screen, so the
 * script measures real sheets; the app itself stays out of the printout.
 *
 * The page comes from an export template, someone else's maybe: it is printed in a
 * sandboxed frame of no origin (`allow-scripts` for the app's own scripts, which its
 * Content-Security-Policy alone runs; `allow-modals` for the print dialog; never
 * `allow-same-origin`), so nothing in it reaches the app or its storage. The app and
 * the page talk by messages (`PRINT_SCRIPT`, which the page carries when rendered
 * with `print`): "ready", then "print", then "afterprint".
 *
 * `fileName` (no extension) is the name "Save as PDF" suggests: browsers take it
 * from the document's title, the frame's or the page's, so both carry it until the
 * dialog closes. Landscape pages come from the report's CSS (named page
 * `landscape`), which Chromium honours page by page.
 */
export function printHtml(html: string, opts: { fileName?: string; timeoutMs?: number; closeTimeoutMs?: number } = {}): Promise<void> {
  const readyTimeout = opts.timeoutMs ?? 8000;
  // Some browsers never say the dialog closed: the frame goes anyway, long after.
  const closeTimeout = opts.closeTimeoutMs ?? 120_000;
  // A frame a previous print left behind.
  document.querySelectorAll("iframe[data-sd-print]").forEach((f) => f.remove());
  return new Promise((resolve) => {
    const frame = document.createElement("iframe");
    frame.setAttribute("aria-hidden", "true");
    frame.setAttribute("data-sd-print", "");
    frame.setAttribute("sandbox", "allow-scripts allow-modals");
    frame.style.cssText = "position:fixed;left:-10000px;top:0;width:210mm;height:297mm;border:0";
    const pageTitle = document.title;
    let asked = false;
    let done = false;
    let timer: ReturnType<typeof setTimeout>;
    // Removed after the dialog closes, not before: Safari prints nothing from a frame that is already gone.
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      document.title = pageTitle;
      frame.remove();
      resolve();
    };
    // Laid out, or not in time: printed as it is, rather than never.
    const print = () => {
      if (asked) return;
      asked = true;
      clearTimeout(timer);
      if (opts.fileName) document.title = opts.fileName;
      frame.contentWindow?.focus();
      frame.contentWindow?.postMessage({ sd: "print", title: opts.fileName ?? "" }, "*");
      timer = setTimeout(finish, closeTimeout);
    };
    function onMessage(e: MessageEvent) {
      if (e.source !== frame.contentWindow) return;
      const type = (e.data as { sd?: unknown } | null)?.sd;
      if (type === "ready") print();
      else if (type === "afterprint") finish();
    }
    window.addEventListener("message", onMessage);
    timer = setTimeout(print, readyTimeout);
    frame.srcdoc = html;
    document.body.appendChild(frame);
  });
}
