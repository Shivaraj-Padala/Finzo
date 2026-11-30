import { useRefData } from '@/features/data/ref-data'
import { occurrencesBySource, useCardTransactions, useLoans, useOccurrences, useRecurring } from '@/features/data/queries'
import { useToday } from '@/features/data/use-today'
import { computeCardState } from '@/features/accounts/balances'
import { monthlyEquivalent } from '@/features/recurring/schedule'
import { sumBy } from '@/lib/utils'
import { buildPlansSnapshot, cardAccounts } from './commitments'

/**
 * Everything schedule-related in one live snapshot: recurring items, loans, credit-card bills and the
 * merged list of commitments (overdue, due and upcoming) across them.
 */
export function usePlans(horizonDays = 45) {
  const { accounts } = useRefData()
  const today = useToday()
  const recurring = useRecurring()
  const loans = useLoans()
  const occurrences = useOccurrences()
  const cards = cardAccounts(accounts)
  const cardTxs = useCardTransactions(cards.map((c) => c.id))

  if (!recurring || !loans || !occurrences || !cardTxs) return undefined

  const bySource = occurrencesBySource(occurrences)
  const cardStates = cards.map((card) =>
    computeCardState(
      card,
      cardTxs.filter((t) => t.accountId === card.id || t.toAccountId === card.id),
      today,
    ),
  )
  const snapshot = buildPlansSnapshot({
    recurring,
    loans,
    occurrencesBySource: bySource,
    cardStates,
    today,
    horizonDays,
  })

  const activeRecurring = recurring.filter((r) => snapshot.recurringStates.get(r.id)?.lifecycle === 'active')
  const activeLoans = loans.filter((l) => !snapshot.loanStates.get(l.id)?.isCompleted)

  return {
    today,
    recurring,
    loans,
    occurrences,
    occurrencesBySource: bySource,
    cardStates,
    ...snapshot,
    totals: {
      recurringExpenseMonthly: sumBy(
        activeRecurring.filter((r) => r.kind === 'expense'),
        monthlyEquivalent,
      ),
      recurringIncomeMonthly: sumBy(
        activeRecurring.filter((r) => r.kind === 'income'),
        monthlyEquivalent,
      ),
      emiMonthly: sumBy(activeLoans, (l) => l.emiAmount),
      loanOutstanding: sumBy(activeLoans, (l) => snapshot.loanStates.get(l.id)?.outstanding ?? 0),
      activeLoanCount: activeLoans.length,
    },
  }
}

export type PlansData = NonNullable<ReturnType<typeof usePlans>>
