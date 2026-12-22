import { useRef, useState, type ReactNode } from "react";
import { Copy, Pencil, Trash2 } from "lucide-react";
import { stampAuthored } from "@/lib/user-profile";
import { useStudyDesigner } from "./context/StudyDesignerContext";
import ProjectEditDialog from "./ProjectEditDialog";
import { useServerProtocols } from "@/hooks/use-server-protocols";
import { useCan } from "@/hooks/use-session";
import ConfirmDialog from "./ui/ConfirmDialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
 * duplicate it, delete it (after confirming). Its backup is downloaded from its *Backup & export* page.
 */
export default function ProjectMenu({ project, trigger, align = "end", isOpen = false }: ProjectMenuProps) {
  const { dispatch, t } = useStudyDesigner();
  // Server mode: the account's role in this protocol and on the instance (null client-only: everything).
  const role = useServerProtocols().meta.get(project.id)?.role;
  const can = useCan();
  const writes = !role || role === "owner" || role === "editor";
  const owns = !role || role === "owner";
  const [menuOpen, setMenuOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  // Opened with the mouse: focus does not come back to the trigger on closing, so the chip
  // shows no focus ring after a click (Linkr's chip is not focusable). The keyboard keeps it.
  const byPointer = useRef(false);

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
          {writes && (
            <DropdownMenuItem onClick={() => setEditOpen(true)}>
              <Pencil size={14} />
              {t("sd.project.edit")}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            disabled={!can("protocol:create")}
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
          {owns && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onClick={() => setDeleteOpen(true)}>
                <Trash2 size={14} />
                {t("sd.project.delete")}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <ProjectEditDialog project={project} open={editOpen} onOpenChange={setEditOpen} />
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
