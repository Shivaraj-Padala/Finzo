import type { Account, Loan, Occurrence, Recurring } from '@/db/schema'
import { addDays, diffDays } from '@/lib/dates'
import type { CardState } from '@/features/accounts/balances'
import { computeLoanState, upcomingInstallments, type LoanState } from '@/features/loans/loan-math'
import { recurringScheduleState, type DueState, type RecurringScheduleState } from '@/features/recurring/schedule'

export interface Commitment {
  key: string
  source: 'recurring' | 'loan' | 'card'
  sourceId: string
  flow: 'expense' | 'income'
  name: string
  detail: string
  amount: number
  isVariable: boolean
  dueDate: string
  state: DueState
  daysUntil: number
  /** Loan installment number (0 for others). */
  installmentNo: number
  installmentsTotal: number
  categoryId: string | null
  accountId: string | null
  paymentMethodId: string | null
  reminderDays: number
}

export interface PlansSnapshot {
  recurringStates: Map<string, RecurringScheduleState>
  loanStates: Map<string, LoanState>
  commitments: Commitment[]
}

const EMI_CATEGORY_ID = 'cat-emi'

export function buildPlansSnapshot({
  recurring,
  loans,
  occurrencesBySource,
  cardStates,
  today,
  horizonDays,
}: {
  recurring: readonly Recurring[]
  loans: readonly Loan[]
  occurrencesBySource: Map<string, Occurrence[]>
  cardStates: readonly CardState[]
  today: string
  horizonDays: number
}): PlansSnapshot {
  const horizon = addDays(today, horizonDays)
  const commitments: Commitment[] = []
  const recurringStates = new Map<string, RecurringScheduleState>()
  const loanStates = new Map<string, LoanState>()

  for (const item of recurring) {
    const state = recurringScheduleState(item, occurrencesBySource.get(item.id) ?? [], today, horizonDays)
    recurringStates.set(item.id, state)
    for (const due of [...state.pending, ...state.upcoming]) {
      commitments.push({
        key: `recurring:${item.id}:${due.dueDate}`,
        source: 'recurring',
        sourceId: item.id,
        flow: item.kind,
        name: item.name,
        detail: item.kind === 'income' ? 'Expected income' : 'Recurring payment',
        amount: item.amount,
        isVariable: item.isVariable,
        dueDate: due.dueDate,
        state: due.state,
        daysUntil: diffDays(due.dueDate, today),
        installmentNo: 0,
        installmentsTotal: 0,
        categoryId: item.categoryId,
        accountId: item.accountId,
        paymentMethodId: item.paymentMethodId,
        reminderDays: item.reminderDays,
      })
    }
  }

  for (const loan of loans) {
    const state = computeLoanState(loan, occurrencesBySource.get(loan.id) ?? [], today)
    loanStates.set(loan.id, state)
    if (state.status === 'closed' || state.status === 'repaid') continue
    const dues = [
      ...state.overdue.map((i) => ({ ...i, state: (i.missed ? 'missed' : i.dueDate === today ? 'due_today' : 'overdue') as DueState })),
      ...upcomingInstallments(loan, state, horizon).map((i) => ({ ...i, state: 'upcoming' as DueState })),
    ]
    for (const due of dues) {
      commitments.push({
        key: `loan:${loan.id}:${due.no}`,
        source: 'loan',
        sourceId: loan.id,
        flow: 'expense',
        name: loan.name,
        detail: `EMI ${due.no} of ${loan.tenureMonths}`,
        amount: loan.emiAmount,
        isVariable: false,
        dueDate: due.dueDate,
        state: due.state,
        daysUntil: diffDays(due.dueDate, today),
        installmentNo: due.no,
        installmentsTotal: loan.tenureMonths,
        categoryId: EMI_CATEGORY_ID,
        accountId: loan.accountId,
        paymentMethodId: loan.paymentMethodId,
        reminderDays: loan.reminderDays,
      })
    }
  }

  for (const card of cardStates) {
    if (card.amountDue <= 0 || !card.dueDate) continue
    if (card.dueDate > horizon) continue
    commitments.push({
      key: `card:${card.account.id}:${card.dueDate}`,
      source: 'card',
      sourceId: card.account.id,
      flow: 'expense',
      name: `${card.account.name} bill`,
      detail: 'Credit card bill',
      amount: card.amountDue,
      isVariable: false,
      dueDate: card.dueDate,
      state: card.dueDate === today ? 'due_today' : card.dueDate < today ? 'overdue' : 'upcoming',
      daysUntil: diffDays(card.dueDate, today),
      installmentNo: 0,
      installmentsTotal: 0,
      categoryId: null,
      accountId: card.account.id,
      paymentMethodId: null,
      reminderDays: 3,
    })
  }

  commitments.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.name.localeCompare(b.name))
  return { recurringStates, loanStates, commitments }
}

export const isAttention = (c: Commitment) => c.state === 'overdue' || c.state === 'missed' || c.state === 'due_today'

/** Commitments whose reminder window has opened (for banners/notifications). */
export function remindersDue(commitments: readonly Commitment[]): Commitment[] {
  return commitments.filter((c) => c.reminderDays >= 0 && c.daysUntil >= 0 && c.daysUntil <= c.reminderDays)
}

export function cardAccounts(accounts: readonly Account[]) {
  return accounts.filter((a) => a.type === 'credit_card' && !a.archived)
}
