import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { computeBalances, computeCardState } from '@/features/accounts/balances'
import { budgetTotals, categoryBudgetRows } from '@/features/budgets/progress'
import { foldSlices } from '@/features/insights/stats'
import { balanceAfter, calcEmi, computeLoanState, installmentDueDate } from '@/features/loans/loan-math'
import { addMonths, diffDays } from '@/lib/dates'
import { createMoneyFormatter } from '@/lib/money'
import { account, loan, occurrence, tx } from './helpers'

describe('dates', () => {
  test('addMonths clamps to month end but keeps the anchor day', () => {
    assert.equal(addMonths('2026-01-31', 1), '2026-02-28')
    assert.equal(addMonths('2026-02-28', 1, 31), '2026-03-31')
  })
  test('diffDays is DST-safe', () => {
    assert.equal(diffDays('2026-11-02', '2026-10-31'), 2)
    assert.equal(diffDays('2026-03-30', '2026-03-28'), 2)
  })
})

describe('money formatting', () => {
  test('uses a true minus sign and only shows decimals when present', () => {
    const m = createMoneyFormatter('USD')
    assert.equal(m.format(-1250), '−$1,250')
    assert.equal(m.format(10.5), '$10.50')
  })
  test('an invalid stored currency falls back instead of crashing every render', () => {
    assert.equal(createMoneyFormatter('1@#').currency, 'INR')
  })
})

describe('loans', () => {
  test('standard EMI', () => {
    assert.equal(calcEmi(1_000_000, 10, 120), 13215.07)
    assert.equal(calcEmi(12_000, 0, 12), 1000)
  })

  test('replays confirmed EMIs, flags overdue ones, and prepayments bring closure forward', () => {
    const emi = calcEmi(100_000, 12, 12)
    const l = loan({ principal: 100_000, interestRate: 12, tenureMonths: 12, emiAmount: emi, firstEmiDate: '2026-01-10' })
    const paid = [1, 2, 3].map((no) =>
      occurrence({ sourceType: 'loan', sourceId: l.id, installmentNo: no, dueDate: installmentDueDate(l, no), amount: emi }),
    )
    const state = computeLoanState(l, paid, '2026-04-15')
    assert.equal(state.paidCount, 3)
    assert.deepEqual(state.overdue.map((o) => o.no), [4])
    assert.equal(state.next?.no, 5)
    assert.ok(Math.abs(state.outstanding - balanceAfter(100_000, 12, emi, 3)) < 1)

    const prepay = occurrence({ sourceType: 'loan', sourceId: l.id, kind: 'prepayment', dueDate: '2026-03-20', amount: 30_000 })
    const after = computeLoanState(l, [...paid, prepay], '2026-04-15')
    assert.ok(after.outstanding < state.outstanding - 29_000)
    assert.ok(after.estimatedClosureDate! < state.estimatedClosureDate!)
  })
})

describe('accounts', () => {
  test('UPI handles linked to a bank account move that account', () => {
    const bank = account({ type: 'savings', openingBalance: 1000 })
    const upi = account({ type: 'upi', linkedAccountId: bank.id })
    const balances = computeBalances([bank, upi], [tx({ type: 'expense', amount: 300, date: '2026-11-01T10:00', accountId: upi.id })])
    assert.equal(balances.get(bank.id), 700)
  })

  test('credit card statement, payments and due status', () => {
    const card = account({ type: 'credit_card', statementDay: 15, dueDay: 5 })
    const txs = [
      tx({ type: 'expense', amount: 1000, date: '2026-11-10T10:00', accountId: card.id }),
      tx({ type: 'transfer', amount: 400, date: '2026-11-17T10:00', toAccountId: card.id }),
      tx({ type: 'expense', amount: 500, date: '2026-11-18T10:00', accountId: card.id }),
    ]
    const s = computeCardState(card, txs, '2026-11-20')
    assert.equal(s.statementBalance, 1000)
    assert.equal(s.amountDue, 600)
    assert.equal(s.dueDate, '2026-12-05')
    assert.equal(s.status, 'due')
    assert.equal(s.outstanding, 1100)
    assert.equal(computeCardState(card, txs, '2026-12-06').status, 'overdue')
  })
})

describe('budgets', () => {
  const month = [
    tx({ type: 'expense', amount: 300, date: '2026-11-02T10:00', categoryId: 'food' }),
    tx({ type: 'expense', amount: 200, date: '2026-11-03T10:00', categoryId: 'fun' }),
    tx({ type: 'income', amount: 5000, date: '2026-11-01T10:00', categoryId: 'salary' }),
  ]
  const b = (categoryId: string | null, amount: number) => ({ id: `b-${categoryId}`, categoryId, amount, createdAt: 0, updatedAt: 0 })

  test('an overall budget counts all spending', () => {
    assert.deepEqual(budgetTotals([b(null, 400), b('food', 250)], month), { hasOverall: true, limit: 400, spent: 500, remaining: -100, pct: 125 })
  })
  test('without one, the total is the sum of category budgets', () => {
    const totals = budgetTotals([b('food', 250), b('fun', 250)], month)!
    assert.equal(totals.limit, 500)
    assert.equal(totals.spent, 500)
    assert.equal(budgetTotals([], month), null)
  })
  test('category rows are ordered by how much of the budget is used', () => {
    const rows = categoryBudgetRows([b('fun', 1000), b('food', 250)], month, new Map())
    assert.deepEqual(rows.map((r) => r.budget.categoryId), ['food', 'fun'])
  })
})

test('foldSlices keeps the top N and groups the rest as Other', () => {
  const slices = [10, 9, 8, 7, 6, 5, 4].map((value, i) => ({ key: `c${i}`, name: `C${i}`, value, color: 'slate' as const }))
  const folded = foldSlices(slices, 5)
  assert.equal(folded.length, 6)
  assert.deepEqual(folded.at(-1), { key: '__other__', name: 'Other', value: 9, color: 'slate' })
})
