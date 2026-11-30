import { toast } from 'sonner'
import { AppError, errorMessage } from './errors'

/** Tells the user what went wrong; unexpected errors are also logged for debugging. */
export function reportError(err: unknown, fallback?: string) {
  if (!(err instanceof AppError)) console.error(err)
  toast.error(errorMessage(err, fallback))
}

/** Runs a (possibly async) UI action, surfacing failures as a toast instead of an unhandled rejection. */
export function runAction(action: () => unknown, fallback?: string): void {
  Promise.resolve()
    .then(action)
    .catch((err: unknown) => reportError(err, fallback))
}
