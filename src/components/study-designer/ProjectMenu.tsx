import { useRef, useState, type ReactNode } from "react";
import { Copy, Download, Pencil, Trash2 } from "lucide-react";
import { stampAuthored } from "@/lib/user-profile";
import { useStudyDesigner } from "./context/StudyDesignerContext";
import ProjectEditDialog from "./ProjectEditDialog";
import ConfirmDialog from "./ui/ConfirmDialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ErrorDialog } from "@/components/ui/error-dialog";
import { downloadProtocolBackup } from "@/lib/study-designer/backup-download";
import type { StudyProtocol } from "@/lib/study-designer/types";

interface ProjectMenuProps {
  project: StudyProtocol;
  /** What opens the menu: a dashboard card's "…" button, or the header's chip. */
  trigger: ReactNode;
  align?: "start" | "end";
  /**
   * The protocol is the one open: its copy opens in its place, and once deleted
   * the app returns to the dashboard.
   */
  isOpen?: boolean;
}

/**
 * What can be done to a protocol as a whole, from its dashboard card or, once it
 * is open, from its chip in the header: edit its name, description and badges,
 * duplicate it, download its backup, delete it (after confirming).
 */
export default function ProjectMenu({ project, trigger, align = "end", isOpen = false }: ProjectMenuProps) {
  const { dispatch, t } = useStudyDesigner();
  const [menuOpen, setMenuOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [backupError, setBackupError] = useState<{ message: string; detail: string } | null>(null);
  // Opened with the mouse: focus does not come back to the trigger on closing, so the chip
  // shows no focus ring after a click (Linkr's chip is not focusable). The keyboard keeps it.
  const byPointer = useRef(false);

  function handleBackup() {
    downloadProtocolBackup(project)
      .then((missing) => {
        if (missing.length) setBackupError({ message: t("sd.backup.missingAttachments"), detail: missing.join(", ") });
      })
      .catch((err) => setBackupError({ message: t("sd.export.error"), detail: err instanceof Error ? err.message : String(err) }));
  }

  return (
    <>
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <DropdownMenuTrigger
          asChild
          // Linkr's header chips also open on a right click.
          onPointerDown={() => (byPointer.current = true)}
          onKeyDown={() => (byPointer.current = false)}
          onContextMenu={(e) => {
            e.preventDefault();
            byPointer.current = true;
            setMenuOpen((o) => !o);
          }}
        >
          {trigger}
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align={align}
          className="min-w-52"
          onClick={(e) => e.stopPropagation()}
          onCloseAutoFocus={(e) => {
            if (byPointer.current) e.preventDefault();
          }}
        >
          <DropdownMenuItem onClick={() => setEditOpen(true)}>
            <Pencil size={14} />
            {t("sd.project.edit")}
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() =>
              dispatch({
                type: "DUPLICATE_PROJECT",
                projectId: project.id,
                copyLabel: t("sd.project.copyLabel"),
                authored: stampAuthored(),
                open: isOpen,
              })
            }
          >
            <Copy size={14} />
            {t("sd.project.duplicate")}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={handleBackup}>
            <Download size={14} />
            {t("sd.backup.download")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={() => setDeleteOpen(true)}>
            <Trash2 size={14} />
            {t("sd.project.delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ProjectEditDialog project={project} open={editOpen} onOpenChange={setEditOpen} />
      <ErrorDialog
        open={backupError !== null}
        onClose={() => setBackupError(null)}
        title={t("sd.backup.missingTitle")}
        message={backupError?.message}
        detail={backupError?.detail}
      />
      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={() => {
          dispatch({ type: "DELETE_PROJECT", projectId: project.id });
          if (isOpen) dispatch({ type: "SET_VIEW", view: "dashboard" });
        }}
        title={t("sd.project.delete")}
        message={t("sd.dashboard.deleteConfirm")}
        confirmLabel={t("sd.project.delete")}
        cancelLabel={t("sd.dialog.cancel")}
        variant="destructive"
      />
    </>
  );
}
