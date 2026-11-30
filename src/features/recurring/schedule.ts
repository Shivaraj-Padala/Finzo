import type { Frequency, Occurrence, Recurring } from '@/db/schema'
import { addDays, addMonths, formatDate, ordinal, parseDate } from '@/lib/dates'
import { round2 } from '@/lib/utils'

export const FREQUENCY_LABELS: Record<Frequency, string> = {
  weekly: 'Weekly',
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  half_yearly: 'Half-yearly',
  yearly: 'Yearly',
  custom: 'Custom',
}

// ---------- reminders ----------

/** Reminder lead times offered in forms (days before the due date; -1 = off). */
export const REMINDER_DAYS: readonly number[] = [-1, 0, 1, 2, 3, 7]

export function reminderLabel(days: number): string {
  if (days < 0) return 'No reminder'
  if (days === 0) return 'On the due date'
  if (days === 7) return '1 week before'
  return days === 1 ? '1 day before' : `${days} days before`
}

/** Select options for reminders; always includes `current` so stored values never render blank. */
export function reminderOptions(current?: number): { value: string; label: string }[] {
  const days = current === undefined || REMINDER_DAYS.includes(current) ? REMINDER_DAYS : [...REMINDER_DAYS, current].sort((a, b) => a - b)
  return days.map((d) => ({ value: String(d), label: reminderLabel(d) }))
}

// ---------- schedule ----------

type ScheduleFields = Pick<Recurring, 'frequency' | 'customEvery' | 'customUnit' | 'anchorDate'>

/** The n-th (0-based) due date of a schedule, computed from the anchor so month-end dates never drift. */
export function nthDueDate(item: ScheduleFields, n: number): string {
  const anchor = item.anchorDate
  const day = parseDate(anchor).getDate()
  switch (item.frequency) {
    case 'weekly':
      return addDays(anchor, 7 * n)
    case 'monthly':
      return addMonths(anchor, n, day)
    case 'quarterly':
      return addMonths(anchor, 3 * n, day)
    case 'half_yearly':
      return addMonths(anchor, 6 * n, day)
    case 'yearly':
      return addMonths(anchor, 12 * n, day)
    case 'custom': {
      const every = Math.max(1, item.customEvery)
      if (item.customUnit === 'day') return addDays(anchor, every * n)
      if (item.customUnit === 'week') return addDays(anchor, 7 * every * n)
      return addMonths(anchor, every * n, day)
    }
  }
}

export function describeFrequency(item: ScheduleFields): string {
  const d = parseDate(item.anchorDate)
  switch (item.frequency) {
    case 'weekly':
      return `Every ${formatDate(item.anchorDate, { weekday: 'long' })}`
    case 'monthly':
      return `Monthly on the ${ordinal(d.getDate())}`
    case 'quarterly':
      return `Every 3 months on the ${ordinal(d.getDate())}`
    case 'half_yearly':
      return `Every 6 months on the ${ordinal(d.getDate())}`
    case 'yearly':
      return `Yearly on ${formatDate(item.anchorDate, { day: 'numeric', month: 'short' })}`
    case 'custom': {
      const every = Math.max(1, item.customEvery)
      const unit = item.customUnit
      return every === 1 ? `Every ${unit}` : `Every ${every} ${unit}s`
    }
  }
}

/** Normalises any frequency to an average monthly amount. */
export function monthlyEquivalent(item: Pick<Recurring, 'amount' | 'frequency' | 'customEvery' | 'customUnit'>): number {
  const a = item.amount
  switch (item.frequency) {
    case 'weekly':
      return round2((a * 52) / 12)
    case 'monthly':
      return a
    case 'quarterly':
      return round2(a / 3)
    case 'half_yearly':
      return round2(a / 6)
    case 'yearly':
      return round2(a / 12)
    case 'custom': {
      const every = Math.max(1, item.customEvery)
      if (item.customUnit === 'day') return round2((a * 365) / 12 / every)
      if (item.customUnit === 'week') return round2((a * 52) / 12 / every)
      return round2(a / every)
    }
  }
}

export type Lifecycle = 'active' | 'paused' | 'cancelled' | 'expired'

export function lifecycle(item: Recurring, today: string): Lifecycle {
  if (item.status === 'cancelled') return 'cancelled'
  if (item.endDate && item.endDate < today) return 'expired'
  if (item.status === 'paused') return 'paused'
  return 'active'
}

/** True when a due date should not be tracked (before tracking began, after end/cancel, while paused, skipped range). */
export function isSuppressed(item: Recurring, date: string): boolean {
  if (date < item.trackFrom) return true
  if (item.endDate && date > item.endDate) return true
  if (item.cancelledOn && date >= item.cancelledOn) return true
  if (item.status === 'paused' && item.pausedFrom && date >= item.pausedFrom) return true
  for (const r of item.skippedRanges) if (date >= r.from && date <= r.to) return true
  return false
}

const MAX_ITERATIONS = 5000

/** Tracked due dates within [from, to]. */
export function dueDatesBetween(item: Recurring, from: string, to: string): string[] {
  const out: string[] = []
  for (let n = 0; n < MAX_ITERATIONS; n++) {
    const d = nthDueDate(item, n)
    if (d > to) break
    if (item.endDate && d > item.endDate) break
    if (d >= from && !isSuppressed(item, d)) out.push(d)
  }
  return out
}

export type DueState = 'overdue' | 'due_today' | 'upcoming' | 'missed'

export interface PendingDue {
  dueDate: string
  state: DueState
}

export interface RecurringScheduleState {
  lifecycle: Lifecycle
  /** Unsettled due dates up to today (overdue, due today, or explicitly missed). */
  pending: PendingDue[]
  /** Unsettled due dates after today within the horizon. */
  upcoming: PendingDue[]
  /** Next unsettled due date (may be overdue), searching well beyond the horizon. */
  nextDue: string | null
  paidCount: number
  lastPaid: Occurrence | null
}

export function recurringScheduleState(
  item: Recurring,
  occurrences: readonly Occurrence[],
  today: string,
  horizonDays = 45,
): RecurringScheduleState {
  const scheduled = occurrences.filter((o) => o.kind === 'scheduled')
  const settled = new Set(scheduled.filter((o) => o.status !== 'missed').map((o) => o.dueDate))
  const missed = new Set(scheduled.filter((o) => o.status === 'missed').map((o) => o.dueDate))
  const life = lifecycle(item, today)
  const paid = scheduled.filter((o) => o.status === 'paid').sort((a, b) => b.dueDate.localeCompare(a.dueDate))

  const pending: PendingDue[] = []
  const upcoming: PendingDue[] = []
  let nextDue: string | null = null

  // Past and today's dues. Paused/cancelled/expired items still surface dues that fell before the
  // pause/cancel/end date — we never assume those were paid.
  for (const d of dueDatesBetween(item, item.trackFrom, today)) {
    if (settled.has(d)) continue
    pending.push({ dueDate: d, state: missed.has(d) ? 'missed' : d === today ? 'due_today' : 'overdue' })
  }

  if (life === 'active') {
    const horizon = addDays(today, horizonDays)
    for (const d of dueDatesBetween(item, addDays(today, 1), horizon)) {
      if (!settled.has(d)) upcoming.push({ dueDate: d, state: 'upcoming' })
    }
  }

  nextDue = pending[0]?.dueDate ?? upcoming[0]?.dueDate ?? null
  if (!nextDue && life === 'active') {
    // Look further ahead (e.g. yearly renewals).
    for (let n = 0; n < MAX_ITERATIONS; n++) {
      const d = nthDueDate(item, n)
      if (item.endDate && d > item.endDate) break
      if (d > today && !isSuppressed(item, d) && !settled.has(d)) {
        nextDue = d
        break
      }
    }
  }

  return { lifecycle: life, pending, upcoming, nextDue, paidCount: paid.length, lastPaid: paid[0] ?? null }
}
