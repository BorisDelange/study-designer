// Adapted from Linkr: apps/web/src/components/ui/import-conflict-dialog.tsx. Labels come
// as props (this app has no react-i18next), and the description can say the protocol
// goes by another name here.
import { Button } from '@/components/ui/button'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'

interface ImportConflictDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  cancelLabel: string
  duplicateLabel: string
  overwriteLabel: string
  onDuplicate: () => void
  onOverwrite: () => void
}

export function ImportConflictDialog({
  open,
  onOpenChange,
  title,
  description,
  cancelLabel,
  duplicateLabel,
  overwriteLabel,
  onDuplicate,
  onOverwrite,
}: ImportConflictDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{cancelLabel}</AlertDialogCancel>
          <Button onClick={() => { onOpenChange(false); onDuplicate() }}>
            {duplicateLabel}
          </Button>
          <Button variant="destructive" onClick={() => { onOpenChange(false); onOverwrite() }}>
            {overwriteLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
