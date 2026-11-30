/** An error whose message is written for the user and is safe to show as-is. */
export class AppError extends Error {
  override name = 'AppError'
}

const STORAGE_FULL = 'Your device is out of storage space. Free some up and try again.'

/** A short, user-facing message. Technical details (storage internals, stack traces) are never shown. */
export function errorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (err instanceof AppError) return err.message
  const e = err as { name?: unknown; inner?: { name?: unknown } } | null
  if (e?.name === 'QuotaExceededError' || e?.inner?.name === 'QuotaExceededError') return STORAGE_FULL
  return fallback
}
