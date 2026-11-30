import Dexie, { type EntityTable } from 'dexie'
import { defaultAccounts, defaultCategories, defaultPaymentMethods } from './defaults'
import {
  DEFAULT_SETTINGS,
  type Account,
  type Budget,
  type Category,
  type Goal,
  type GoalContribution,
  type Loan,
  type Occurrence,
  type PaymentMethod,
  type Recurring,
  type Settings,
  type Transaction,
} from './schema'

export type FinzoDB = Dexie & {
  transactions: EntityTable<Transaction, 'id'>
  categories: EntityTable<Category, 'id'>
  paymentMethods: EntityTable<PaymentMethod, 'id'>
  accounts: EntityTable<Account, 'id'>
  recurring: EntityTable<Recurring, 'id'>
  loans: EntityTable<Loan, 'id'>
  occurrences: EntityTable<Occurrence, 'id'>
  budgets: EntityTable<Budget, 'id'>
  goals: EntityTable<Goal, 'id'>
  goalContributions: EntityTable<GoalContribution, 'id'>
  settings: EntityTable<Settings, 'id'>
}

export const db = new Dexie('finzo') as FinzoDB

db.version(1).stores({
  transactions: 'id, date, type, categoryId, accountId, toAccountId, paymentMethodId, recurringId, loanId',
  categories: 'id, kind, order',
  paymentMethods: 'id, order',
  accounts: 'id, type',
  recurring: 'id, kind, status',
  loans: 'id, status',
  occurrences: 'id, sourceId, dueDate, transactionId',
  budgets: 'id',
  goals: 'id, status',
  goalContributions: 'id, goalId, date',
  settings: 'id',
})

export async function seedDefaults(target: FinzoDB = db) {
  const now = Date.now()
  await target.categories.bulkPut(defaultCategories(now))
  await target.paymentMethods.bulkPut(defaultPaymentMethods(now))
  await target.accounts.bulkPut(defaultAccounts(now))
  await target.settings.put({ ...DEFAULT_SETTINGS, createdAt: now })
}

db.on('populate', (tx) => {
  // Runs once, inside the upgrade transaction, when the database is first created.
  const now = Date.now()
  void tx.table('categories').bulkAdd(defaultCategories(now))
  void tx.table('paymentMethods').bulkAdd(defaultPaymentMethods(now))
  void tx.table('accounts').bulkAdd(defaultAccounts(now))
  void tx.table('settings').add({ ...DEFAULT_SETTINGS, createdAt: now })
})

export const ALL_TABLES = [
  'transactions',
  'categories',
  'paymentMethods',
  'accounts',
  'recurring',
  'loans',
  'occurrences',
  'budgets',
  'goals',
  'goalContributions',
  'settings',
] as const
