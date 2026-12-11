/**
 * Print the report through the browser's dialog, where "Save as PDF" makes the
 * PDF: Linkr's `printHtml` (lib/cohort-report/export.ts), plus a wait for the
 * report's pagination script, which lays the A4 sheets out after load and marks
 * `body[data-ready]` when done. The frame is A4-sized but off screen, so the
 * script measures real sheets; the app itself stays out of the printout.
 */
export function printHtml(html: string, timeoutMs = 8000): Promise<void> {
  return new Promise((resolve) => {
    const frame = document.createElement("iframe");
    frame.setAttribute("aria-hidden", "true");
    frame.style.cssText = "position:fixed;left:-10000px;top:0;width:210mm;height:297mm;border:0";
    frame.onload = () => {
      const win = frame.contentWindow;
      if (!win) {
        frame.remove();
        resolve();
        return;
      }
      const started = Date.now();
      const go = () => {
        const ready = win.document.body?.dataset.ready === "1";
        if (!ready && Date.now() - started < timeoutMs) {
          setTimeout(go, 50);
          return;
        }
        // Removed after the dialog closes, not before: Safari prints nothing from
        // a frame that is already gone.
        win.addEventListener("afterprint", () => { frame.remove(); resolve(); }, { once: true });
        win.focus();
        win.print();
      };
      go();
    };
    frame.srcdoc = html;
    document.body.appendChild(frame);
  });
}
