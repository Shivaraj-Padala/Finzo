import { z } from 'zod'
import { parseAmount } from '@/lib/utils'

/** Amount typed as a string in a form; must parse to a positive number. */
export const amountString = (message = 'Enter an amount greater than zero') =>
  z.string().refine((v) => {
    const n = parseAmount(v)
    return Number.isFinite(n) && n > 0
  }, message)

/** Optional amount (empty allowed) that must be ≥ 0 when present. */
export const optionalAmountString = z.string().refine((v) => {
  if (v.trim() === '') return true
  const n = parseAmount(v)
  return Number.isFinite(n) && n >= 0
}, 'Enter a valid amount')

export const intString = (min: number, max: number, label = 'Value') =>
  z.string().refine((v) => {
    const n = Number(v)
    return v !== '' && Number.isInteger(n) && n >= min && n <= max
  }, `${label} must be between ${min} and ${max}`)

export const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date')
export const optionalDateString = z.string().refine((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Pick a valid date')

export const emptyToNull = (v: string) => (v.trim() === '' ? null : v)

/** First human-readable message from a field's validation errors (strings or Zod issues). */
export function firstError(errors: readonly unknown[]): string | undefined {
  for (const e of errors) {
    if (!e) continue
    if (typeof e === 'string') return e
    if (typeof e === 'object' && 'message' in e && typeof (e as { message: unknown }).message === 'string') {
      return (e as { message: string }).message
    }
  }
  return undefined
}
