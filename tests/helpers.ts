import type { Account, Loan, Occurrence, Recurring, Transaction } from '@/db/schema'

let seq = 0
const nextId = (prefix: string) => `${prefix}-${++seq}`

export function tx(t: Partial<Transaction> & Pick<Transaction, 'type' | 'amount' | 'date'>): Transaction {
  return {
    id: nextId('tx'),
    title: '',
    categoryId: null,
    paymentMethodId: null,
    accountId: null,
    toAccountId: null,
    notes: '',
    tags: [],
    recurringId: null,
    loanId: null,
    occurrenceId: null,
    createdAt: 0,
    updatedAt: 0,
    ...t,
  }
}

export function account(a: Partial<Account> & Pick<Account, 'type'>): Account {
  return {
    id: nextId('acc'),
    name: 'Account',
    institution: '',
    lastFour: '',
    openingBalance: 0,
    creditLimit: null,
    statementDay: null,
    dueDay: null,
    linkedAccountId: null,
    color: 'indigo',
    archived: false,
    notes: '',
    createdAt: 0,
    updatedAt: 0,
    ...a,
  }
}

export function recurring(r: Partial<Recurring> & Pick<Recurring, 'anchorDate'>): Recurring {
  return {
    id: nextId('rec'),
    kind: 'expense',
    name: 'Rent',
    amount: 1000,
    isVariable: false,
    categoryId: null,
    frequency: 'monthly',
    customEvery: 1,
    customUnit: 'month',
    startDate: r.anchorDate,
    trackFrom: r.anchorDate,
    endDate: null,
    autoRenew: true,
    paymentMethodId: null,
    accountId: null,
    reminderDays: 2,
    status: 'active',
    pausedFrom: null,
    cancelledOn: null,
    skippedRanges: [],
    notes: '',
    createdAt: 0,
    updatedAt: 0,
    ...r,
  }
}

export function loan(l: Partial<Loan> & Pick<Loan, 'principal' | 'interestRate' | 'tenureMonths' | 'emiAmount' | 'firstEmiDate'>): Loan {
  return {
    id: nextId('loan'),
    name: 'Loan',
    lender: '',
    type: 'personal',
    startDate: l.firstEmiDate,
    paidBeforeTracking: 0,
    outstandingAtStart: l.principal,
    accountId: null,
    paymentMethodId: null,
    reminderDays: 3,
    status: 'active',
    closedOn: null,
    notes: '',
    createdAt: 0,
    updatedAt: 0,
    ...l,
  }
}

export function occurrence(o: Partial<Occurrence> & Pick<Occurrence, 'sourceId' | 'dueDate'>): Occurrence {
  return {
    id: nextId('occ'),
    sourceType: 'recurring',
    installmentNo: 0,
    kind: 'scheduled',
    status: 'paid',
    amount: 0,
    paidDate: o.dueDate,
    transactionId: null,
    createdAt: 0,
    ...o,
  }
}
