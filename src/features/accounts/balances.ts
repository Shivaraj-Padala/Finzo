import type { Account, Transaction } from '@/db/schema'
import { addDays, lastDayWithDom, nextDayWithDom } from '@/lib/dates'
import { round2 } from '@/lib/utils'

/** Debit cards and UPI handles linked to a bank account move that account's balance. */
export function resolveAccountId(id: string | null, accountMap: Map<string, Account>): string | null {
  if (!id) return null
  const acc = accountMap.get(id)
  if (acc && (acc.type === 'debit_card' || acc.type === 'upi') && acc.linkedAccountId && accountMap.has(acc.linkedAccountId)) {
    return acc.linkedAccountId
  }
  return id
}

export const tracksOwnBalance = (a: Account) => !((a.type === 'debit_card' || a.type === 'upi') && a.linkedAccountId)

export function computeBalances(accounts: readonly Account[], transactions: readonly Transaction[]): Map<string, number> {
  const accountMap = new Map(accounts.map((a) => [a.id, a]))
  const bal = new Map<string, number>(accounts.map((a) => [a.id, a.openingBalance]))
  const add = (id: string | null, delta: number) => {
    const target = resolveAccountId(id, accountMap)
    if (target && bal.has(target)) bal.set(target, (bal.get(target) ?? 0) + delta)
  }
  for (const tx of transactions) {
    if (tx.type === 'expense') add(tx.accountId, -tx.amount)
    else if (tx.type === 'income') add(tx.accountId, tx.amount)
    else {
      add(tx.accountId, -tx.amount)
      add(tx.toAccountId, tx.amount)
    }
  }
  for (const [k, v] of bal) bal.set(k, round2(v))
  return bal
}

export type CardBillStatus = 'paid' | 'due' | 'overdue' | 'no_cycle'

export interface CardState {
  account: Account
  outstanding: number
  available: number | null
  utilizationPct: number | null
  lastStatementDate: string | null
  dueDate: string | null
  statementBalance: number
  paidSinceStatement: number
  amountDue: number
  currentCycleSpend: number
  status: CardBillStatus
}

/** Credit card position from its transactions. Pass every transaction touching the card. */
export function computeCardState(card: Account, txs: readonly Transaction[], today: string): CardState {
  // Signed effect on the card's balance (negative = owed).
  const effect = (tx: Transaction): number => {
    if (tx.type === 'expense' && tx.accountId === card.id) return -tx.amount
    if (tx.type === 'income' && tx.accountId === card.id) return tx.amount
    if (tx.type === 'transfer') {
      if (tx.toAccountId === card.id) return tx.amount
      if (tx.accountId === card.id) return -tx.amount
    }
    return 0
  }

  let balance = card.openingBalance
  for (const tx of txs) balance += effect(tx)
  const outstanding = round2(Math.max(0, -balance))
  const limit = card.creditLimit
  const available = limit != null ? round2(limit - outstanding) : null
  const utilizationPct = limit ? (outstanding / limit) * 100 : null

  if (!card.statementDay || !card.dueDay) {
    return {
      account: card,
      outstanding,
      available,
      utilizationPct,
      lastStatementDate: null,
      dueDate: null,
      statementBalance: 0,
      paidSinceStatement: 0,
      amountDue: 0,
      currentCycleSpend: 0,
      status: 'no_cycle',
    }
  }

  const lastStatementDate = lastDayWithDom(card.statementDay, today)
  const afterStatement = addDays(lastStatementDate, 1)
  let stmtBalance = card.openingBalance
  let paidSince = 0
  let cycleSpend = 0
  for (const tx of txs) {
    const e = effect(tx)
    if (tx.date < afterStatement) stmtBalance += e
    else if (e > 0) paidSince += e
    else cycleSpend += -e
  }
  const statementBalance = round2(Math.max(0, -stmtBalance))
  const dueDate = nextDayWithDom(card.dueDay, lastStatementDate)
  const amountDue = round2(Math.max(0, statementBalance - paidSince))
  const status: CardBillStatus = amountDue <= 0 ? 'paid' : today > dueDate ? 'overdue' : 'due'

  return {
    account: card,
    outstanding,
    available,
    utilizationPct,
    lastStatementDate,
    dueDate,
    statementBalance,
    paidSinceStatement: round2(paidSince),
    amountDue,
    currentCycleSpend: round2(cycleSpend),
    status,
  }
}
