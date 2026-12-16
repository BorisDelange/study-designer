import { useState, type ReactNode } from "react";
import ConfirmDialog from "./ConfirmDialog";

/**
 * Every delete button of the app asks first. `confirmDelete(name, run)` opens the dialog;
 * `run` happens only on confirm; `message` says more than the name (what goes with it). Render
 * `dialog` once in the component.
 */
export function useConfirmDelete(t: (key: string) => string): {
  confirmDelete: (name: string | undefined, run: () => void, message?: string) => void;
  dialog: ReactNode;
} {
  const [pending, setPending] = useState<{ name?: string; run: () => void; message?: string } | null>(null);
  const name = pending?.name?.trim();
  const dialog = (
    <ConfirmDialog
      open={pending !== null}
      onClose={() => setPending(null)}
      onConfirm={() => {
        pending?.run();
        setPending(null);
      }}
      title={t("sd.confirm.deleteTitle")}
      message={pending?.message ?? (name ? t("sd.confirm.deleteNamed").replace("{name}", name) : t("sd.confirm.deleteUnnamed"))}
      confirmLabel={t("sd.confirm.delete")}
      cancelLabel={t("sd.dialog.cancel")}
      variant="destructive"
    />
  );
  return { confirmDelete: (n, run, message) => setPending({ name: n, run, message }), dialog };
}
