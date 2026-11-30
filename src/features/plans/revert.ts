import { toast } from 'sonner'
import { runAction } from '@/lib/report-error'
import { restoreOccurrence, revertOccurrence } from './api'

/** Reverts a confirmed/skipped/missed due from history and offers an Undo that restores it exactly. */
export function revertWithUndo(occurrenceId: string, message: string) {
  runAction(async () => {
    const reverted = await revertOccurrence(occurrenceId)
    if (!reverted) return
    toast(message, { action: { label: 'Undo', onClick: () => runAction(() => restoreOccurrence(reverted)) } })
  })
}
