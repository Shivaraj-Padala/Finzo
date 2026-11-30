import { z } from 'zod'

// ---------- enums ----------

export const TRANSACTION_TYPES = ['expense', 'income', 'transfer'] as const
export const CATEGORY_KINDS = ['expense', 'income'] as const
export const PAYMENT_METHOD_KINDS = [
  'cash',
  'upi',
  'credit_card',
  'debit_card',
  'bank_transfer',
  'net_banking',
  'other',
] as const
export const ACCOUNT_TYPES = ['savings', 'current', 'cash', 'credit_card', 'debit_card', 'upi'] as const
export const FREQUENCIES = ['weekly', 'monthly', 'quarterly', 'half_yearly', 'yearly', 'custom'] as const
export const CUSTOM_UNITS = ['day', 'week', 'month'] as const
export const LOAN_TYPES = [
  'home',
  'personal',
  'car',
  'education',
  'two_wheeler',
  'credit_card_emi',
  'other',
] as const
export const COLOR_KEYS = [
  'indigo',
  'blue',
  'sky',
  'cyan',
  'teal',
  'emerald',
  'lime',
  'amber',
  'orange',
  'red',
  'rose',
  'pink',
  'violet',
  'slate',
] as const

export type TransactionType = (typeof TRANSACTION_TYPES)[number]
export type CategoryKind = (typeof CATEGORY_KINDS)[number]
export type PaymentMethodKind = (typeof PAYMENT_METHOD_KINDS)[number]
export type AccountType = (typeof ACCOUNT_TYPES)[number]
export type Frequency = (typeof FREQUENCIES)[number]
export type CustomUnit = (typeof CUSTOM_UNITS)[number]
export type LoanType = (typeof LOAN_TYPES)[number]
export type ColorKey = (typeof COLOR_KEYS)[number]

// ---------- primitives ----------

const id = z.string().min(1)
export const MAX_TAG_LENGTH = 30
export const MAX_TAGS = 10
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date')
export const isoDateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, 'Invalid date')
const timestamp = z.number().int().nonnegative()
const money = z.number().finite()
const colorKey = z.enum(COLOR_KEYS)

// ---------- records ----------

export const categorySchema = z.object({
  id,
  name: z.string().trim().min(1).max(40),
  kind: z.enum(CATEGORY_KINDS),
  icon: z.string(),
  color: colorKey,
  order: z.number(),
  archived: z.boolean(),
  /** Stable key for built-in categories the app reasons about (e.g. 'emi', 'subscriptions'). */
  systemKey: z.string().nullable(),
  createdAt: timestamp,
})
export type Category = z.infer<typeof categorySchema>

export const paymentMethodSchema = z.object({
  id,
  name: z.string().trim().min(1).max(40),
  kind: z.enum(PAYMENT_METHOD_KINDS),
  archived: z.boolean(),
  builtIn: z.boolean(),
  order: z.number(),
  createdAt: timestamp,
})
export type PaymentMethod = z.infer<typeof paymentMethodSchema>

export const accountSchema = z.object({
  id,
  name: z.string().trim().min(1).max(40),
  type: z.enum(ACCOUNT_TYPES),
  institution: z.string().max(60),
  lastFour: z.string().max(4),
  /**
   * Signed opening balance. For credit cards this is negative when money is owed
   * (the form asks for "current outstanding" and stores its negation).
   */
  openingBalance: money,
  creditLimit: money.nullable(),
  /** Statement (billing) day of month, 1-31. */
  statementDay: z.number().int().min(1).max(31).nullable(),
  /** Payment due day of month, 1-31. */
  dueDay: z.number().int().min(1).max(31).nullable(),
  /** Debit cards / UPI handles draw from a bank account. */
  linkedAccountId: z.string().nullable(),
  color: colorKey,
  archived: z.boolean(),
  notes: z.string().max(300),
  createdAt: timestamp,
  updatedAt: timestamp,
})
export type Account = z.infer<typeof accountSchema>

export const transactionSchema = z.object({
  id,
  type: z.enum(TRANSACTION_TYPES),
  amount: money.positive(),
  title: z.string().max(80),
  categoryId: z.string().nullable(),
  date: isoDateTime,
  paymentMethodId: z.string().nullable(),
  accountId: z.string().nullable(),
  /** Destination account for transfers (e.g. credit card bill payment). */
  toAccountId: z.string().nullable(),
  notes: z.string().max(500),
  /** Up to MAX_TAG_LENGTH chars each. Older versions didn't enforce it, so longer tags are trimmed on restore. */
  tags: z.array(z.string().transform((t) => t.slice(0, MAX_TAG_LENGTH))),
  /** Links to the schedule this transaction settles, if any. */
  recurringId: z.string().nullable(),
  loanId: z.string().nullable(),
  occurrenceId: z.string().nullable(),
  createdAt: timestamp,
  updatedAt: timestamp,
})
export type Transaction = z.infer<typeof transactionSchema>

export const recurringSchema = z.object({
  id,
  kind: z.enum(CATEGORY_KINDS),
  name: z.string().trim().min(1).max(60),
  amount: money.nonnegative(),
  /** Amount is an estimate (e.g. freelance income, electricity). Confirmation asks for the actual. */
  isVariable: z.boolean(),
  categoryId: z.string().nullable(),
  frequency: z.enum(FREQUENCIES),
  /** 1–365. Older versions could store an out-of-range value for non-custom schedules; restore clamps it. */
  customEvery: z.number().int().transform((n) => Math.min(365, Math.max(1, n))),
  customUnit: z.enum(CUSTOM_UNITS),
  startDate: isoDate,
  /** First due date the schedule is generated from (the "next due date" when created). */
  anchorDate: isoDate,
  /** Occurrences before this date are not tracked (moves forward on resume). */
  trackFrom: isoDate,
  endDate: isoDate.nullable(),
  autoRenew: z.boolean(),
  paymentMethodId: z.string().nullable(),
  accountId: z.string().nullable(),
  /** Days before due date to remind; -1 disables reminders. */
  reminderDays: z.number().int().min(-1).max(30),
  status: z.enum(['active', 'paused', 'cancelled']),
  pausedFrom: isoDate.nullable(),
  cancelledOn: isoDate.nullable(),
  skippedRanges: z.array(z.object({ from: isoDate, to: isoDate })),
  notes: z.string().max(500),
  createdAt: timestamp,
  updatedAt: timestamp,
})
export type Recurring = z.infer<typeof recurringSchema>

export const loanSchema = z.object({
  id,
  name: z.string().trim().min(1).max(60),
  lender: z.string().max(60),
  type: z.enum(LOAN_TYPES),
  principal: money.positive(),
  /** Annual interest rate in percent. */
  interestRate: z.number().min(0).max(100),
  emiAmount: money.positive(),
  startDate: isoDate,
  tenureMonths: z.number().int().min(1).max(600),
  firstEmiDate: isoDate,
  /** Installments already paid before the loan was added to the app. */
  paidBeforeTracking: z.number().int().min(0),
  /** Outstanding principal at the point tracking began. */
  outstandingAtStart: money.nonnegative(),
  accountId: z.string().nullable(),
  paymentMethodId: z.string().nullable(),
  reminderDays: z.number().int().min(-1).max(30),
  status: z.enum(['active', 'closed']),
  closedOn: isoDate.nullable(),
  notes: z.string().max(500),
  createdAt: timestamp,
  updatedAt: timestamp,
})
export type Loan = z.infer<typeof loanSchema>

/** A settled (or explicitly flagged) instance of a recurring schedule or loan installment. */
export const occurrenceSchema = z.object({
  id,
  sourceType: z.enum(['recurring', 'loan']),
  sourceId: id,
  dueDate: isoDate,
  /** For loans: installment number (1-based); 0 for prepayments and recurring items. */
  installmentNo: z.number().int().min(0),
  kind: z.enum(['scheduled', 'prepayment']),
  status: z.enum(['paid', 'skipped', 'missed']),
  amount: money.nonnegative(),
  paidDate: isoDate.nullable(),
  transactionId: z.string().nullable(),
  createdAt: timestamp,
})
export type Occurrence = z.infer<typeof occurrenceSchema>

export const budgetSchema = z.object({
  id,
  /** null = overall monthly budget across all expense categories. */
  categoryId: z.string().nullable(),
  amount: money.positive(),
  createdAt: timestamp,
  updatedAt: timestamp,
})
export type Budget = z.infer<typeof budgetSchema>

export const goalSchema = z.object({
  id,
  name: z.string().trim().min(1).max(50),
  targetAmount: money.positive(),
  targetDate: isoDate.nullable(),
  icon: z.string(),
  color: colorKey,
  status: z.enum(['active', 'achieved', 'archived']),
  achievedOn: isoDate.nullable(),
  notes: z.string().max(300),
  createdAt: timestamp,
  updatedAt: timestamp,
})
export type Goal = z.infer<typeof goalSchema>

export const goalContributionSchema = z.object({
  id,
  goalId: id,
  /** Positive = saved, negative = withdrawn. */
  amount: money,
  date: isoDate,
  note: z.string().max(120),
  createdAt: timestamp,
})
export type GoalContribution = z.infer<typeof goalContributionSchema>

export const settingsSchema = z.object({
  id: z.literal('app'),
  /** ISO 4217 code; anything else would break number formatting app-wide. */
  currency: z.string().regex(/^[A-Z]{3}$/),
  name: z.string().max(40),
  remindersEnabled: z.boolean(),
  createdAt: timestamp,
})
export type Settings = z.infer<typeof settingsSchema>

export const DEFAULT_SETTINGS: Settings = {
  id: 'app',
  currency: 'INR',
  name: '',
  remindersEnabled: false,
  createdAt: 0,
}

// ---------- backup ----------

export const BACKUP_VERSION = 1

export const backupSchema = z.object({
  app: z.literal('finzo'),
  version: z.number().int().min(1),
  exportedAt: z.string(),
  data: z.object({
    categories: z.array(categorySchema),
    paymentMethods: z.array(paymentMethodSchema),
    accounts: z.array(accountSchema),
    transactions: z.array(transactionSchema),
    recurring: z.array(recurringSchema),
    loans: z.array(loanSchema),
    occurrences: z.array(occurrenceSchema),
    budgets: z.array(budgetSchema),
    goals: z.array(goalSchema),
    goalContributions: z.array(goalContributionSchema),
    settings: z.array(settingsSchema),
  }),
})
export type Backup = z.infer<typeof backupSchema>
