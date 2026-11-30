import { AppError } from '@/lib/errors'
import { ALL_TABLES } from './tables'
import { BACKUP_VERSION, backupSchema, type Backup } from './schema'

/** Backups larger than this are rejected before parsing (far beyond any realistic personal history). */
export const MAX_BACKUP_BYTES = 50 * 1024 * 1024

/**
 * Parses and validates a backup file. Every record is checked against the same Zod schemas the app uses,
 * unknown fields are dropped, and problems are reported as user-facing `AppError`s. Nothing is written here.
 */
export function parseBackup(json: string): Backup['data'] {
  if (json.length > MAX_BACKUP_BYTES) throw new AppError('This file is too large to be a Finzo backup.')
  let raw: unknown
  try {
    raw = JSON.parse(json)
  } catch {
    throw new AppError('This file is not valid JSON.')
  }
  const version = (raw as { version?: unknown } | null)?.version
  if (typeof version === 'number' && version > BACKUP_VERSION) {
    throw new AppError('This backup was made by a newer version of Finzo. Update the app, then try again.')
  }
  const parsed = backupSchema.safeParse(raw)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    throw new AppError(`This doesn't look like a Finzo backup (${issue?.path.join('.') || 'root'}: ${issue?.message}).`)
  }
  const { data } = parsed.data
  for (const table of ALL_TABLES) {
    const ids = new Set<string>()
    for (const row of data[table]) {
      if (ids.has(row.id)) throw new AppError(`This backup is damaged: it contains duplicate ${table} records.`)
      ids.add(row.id)
    }
  }
  return data
}
