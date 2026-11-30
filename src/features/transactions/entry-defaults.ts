import { MAX_TAG_LENGTH, MAX_TAGS, TRANSACTION_TYPES, type TransactionType } from '@/db/schema'

/** "trip-goa, #work, work" → ['trip-goa', 'work']; each tag is trimmed to the stored maximum length. */
export function parseTags(text: string): string[] {
  const tags = text
    .split(',')
    .map((t) => t.trim().replace(/^#+/, '').trim().slice(0, MAX_TAG_LENGTH).trim())
    .filter(Boolean)
  return Array.from(new Set(tags)).slice(0, MAX_TAGS)
}

/** `HH:mm` from a time input (some browsers add seconds); falls back to noon. */
export function normalizeTime(time: string): string {
  const hhmm = time.slice(0, 5)
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(hhmm) ? hhmm : '12:00'
}

export interface EntryDefaults {
  paymentMethodId: string
  accountId: string
}

export type RememberedDefaults = Partial<Record<TransactionType, EntryDefaults>>

/** Parses the stored "last used" account/method per type, dropping anything malformed. */
export function parseRememberedDefaults(raw: string | null): RememberedDefaults {
  let data: unknown
  try {
    data = JSON.parse(raw ?? '{}')
  } catch {
    return {}
  }
  if (!data || typeof data !== 'object') return {}
  const out: RememberedDefaults = {}
  for (const type of TRANSACTION_TYPES) {
    const entry = (data as Record<string, unknown>)[type] as Record<string, unknown> | undefined
    if (entry && typeof entry.paymentMethodId === 'string' && typeof entry.accountId === 'string') {
      out[type] = { paymentMethodId: entry.paymentMethodId, accountId: entry.accountId }
    }
  }
  return out
}

/**
 * The account and method to preselect for a new entry. Remembered ids are only used while they still
 * exist and aren't archived — otherwise a deleted account would silently be attached to new transactions.
 */
export function resolveEntryDefaults(
  type: TransactionType,
  remembered: RememberedDefaults,
  usable: { accountIds: ReadonlySet<string>; methodIds: ReadonlySet<string> },
): EntryDefaults {
  const r = remembered[type]
  const fallbackMethod = type === 'income' || type === 'transfer' ? 'pm-bank' : 'pm-upi'
  const method = r && usable.methodIds.has(r.paymentMethodId) ? r.paymentMethodId : fallbackMethod
  return {
    paymentMethodId: usable.methodIds.has(method) ? method : '',
    accountId: r && usable.accountIds.has(r.accountId) ? r.accountId : '',
  }
}
