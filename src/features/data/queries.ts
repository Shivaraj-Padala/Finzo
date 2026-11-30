import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '@/db/db'
import type { Budget, Goal, GoalContribution, Loan, Occurrence, Recurring, Transaction } from '@/db/schema'
import { monthBounds } from '@/lib/dates'

const EMPTY: never[] = []

/** Transactions with from <= date < to (date-time strings), newest first. */
export function useTransactionsBetween(from: string, to: string): Transaction[] | undefined {
  return useLiveQuery(
    () => db.transactions.where('date').between(from, to, true, false).reverse().toArray(),
    [from, to],
  )
}

export function useMonthTransactions(monthKey: string) {
  const { from, to } = monthBounds(monthKey)
  return useTransactionsBetween(from, to)
}

export function useAllTransactions(): Transaction[] | undefined {
  return useLiveQuery(() => db.transactions.orderBy('date').reverse().toArray(), [])
}

export function useRecentTransactions(limit: number): Transaction[] | undefined {
  return useLiveQuery(() => db.transactions.orderBy('date').reverse().limit(limit).toArray(), [limit])
}

export function useTransaction(id: string) {
  return useLiveQuery(async () => (await db.transactions.get(id)) ?? null, [id])
}

export function useRecurring(): Recurring[] | undefined {
  return useLiveQuery(() => db.recurring.toArray(), [])
}

export function useLoans(): Loan[] | undefined {
  return useLiveQuery(() => db.loans.toArray(), [])
}

export function useOccurrences(): Occurrence[] | undefined {
  return useLiveQuery(() => db.occurrences.toArray(), [])
}

export function useBudgets(): Budget[] | undefined {
  return useLiveQuery(() => db.budgets.toArray(), [])
}

export function useGoals(): Goal[] | undefined {
  return useLiveQuery(() => db.goals.toArray(), [])
}

export function useGoalContributions(): GoalContribution[] | undefined {
  return useLiveQuery(() => db.goalContributions.orderBy('date').reverse().toArray(), [])
}

/** Transactions that touch credit-card accounts (for statement / due computations). */
export function useCardTransactions(cardIds: readonly string[]): Transaction[] | undefined {
  const key = cardIds.join(',')
  return useLiveQuery(async () => {
    if (!cardIds.length) return EMPTY
    const [a, b] = await Promise.all([
      db.transactions.where('accountId').anyOf(cardIds).toArray(),
      db.transactions.where('toAccountId').anyOf(cardIds).toArray(),
    ])
    const seen = new Set<string>()
    return [...a, ...b].filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true)))
  }, [key])
}

/** Groups occurrences by sourceId. */
export function occurrencesBySource(occurrences: readonly Occurrence[]): Map<string, Occurrence[]> {
  const map = new Map<string, Occurrence[]>()
  for (const o of occurrences) {
    const list = map.get(o.sourceId)
    if (list) list.push(o)
    else map.set(o.sourceId, [o])
  }
  return map
}
