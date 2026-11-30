import { db } from '@/db/db'
import type { Recurring } from '@/db/schema'
import { addDays, todayISO } from '@/lib/dates'
import { round2, uid } from '@/lib/utils'

export type RecurringInput = Pick<
  Recurring,
  | 'kind'
  | 'name'
  | 'amount'
  | 'isVariable'
  | 'categoryId'
  | 'frequency'
  | 'customEvery'
  | 'customUnit'
  | 'startDate'
  | 'anchorDate'
  | 'endDate'
  | 'autoRenew'
  | 'paymentMethodId'
  | 'accountId'
  | 'reminderDays'
  | 'notes'
>

export async function saveRecurring(input: RecurringInput, existing?: Recurring): Promise<Recurring> {
  const now = Date.now()
  if (existing) {
    const scheduleChanged =
      existing.anchorDate !== input.anchorDate ||
      existing.frequency !== input.frequency ||
      existing.customEvery !== input.customEvery ||
      existing.customUnit !== input.customUnit
    const next: Recurring = {
      ...existing,
      ...input,
      amount: round2(input.amount),
      // When the schedule changes, start tracking from the new next-due date so old phantom dues don't appear.
      trackFrom: scheduleChanged ? input.anchorDate : existing.trackFrom,
      updatedAt: now,
    }
    await db.recurring.put(next)
    return next
  }
  const item: Recurring = {
    ...input,
    id: uid(),
    amount: round2(input.amount),
    trackFrom: input.anchorDate,
    status: 'active',
    pausedFrom: null,
    cancelledOn: null,
    skippedRanges: [],
    createdAt: now,
    updatedAt: now,
  }
  await db.recurring.add(item)
  return item
}

export async function pauseRecurring(item: Recurring) {
  await db.recurring.update(item.id, { status: 'paused', pausedFrom: todayISO(), updatedAt: Date.now() })
}

/** Resumes; dues that fell while paused are skipped rather than shown as overdue. */
export async function resumeRecurring(item: Recurring) {
  const today = todayISO()
  const from = item.pausedFrom ?? item.cancelledOn
  const yesterday = addDays(today, -1)
  const skippedRanges = from && from <= yesterday ? [...item.skippedRanges, { from, to: yesterday }] : item.skippedRanges
  await db.recurring.update(item.id, {
    status: 'active',
    pausedFrom: null,
    cancelledOn: null,
    skippedRanges,
    updatedAt: Date.now(),
  })
}

export async function cancelRecurring(item: Recurring) {
  await db.recurring.update(item.id, { status: 'cancelled', cancelledOn: todayISO(), pausedFrom: null, updatedAt: Date.now() })
}

/** Deletes the schedule and its occurrence records; past transactions are kept but unlinked. */
export async function deleteRecurring(id: string) {
  await db.transaction('rw', db.recurring, db.occurrences, db.transactions, async () => {
    await db.occurrences.where('sourceId').equals(id).delete()
    await db.transactions.where('recurringId').equals(id).modify({ recurringId: null, occurrenceId: null })
    await db.recurring.delete(id)
  })
}
