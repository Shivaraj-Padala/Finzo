import type { Account, Category, ColorKey, PaymentMethod, PaymentMethodKind } from './schema'

/** Deterministic ids for built-ins so backups, sample data and seeds line up. */
type CategorySeed = [id: string, name: string, icon: string, color: ColorKey, systemKey?: string]

const EXPENSE_CATEGORIES: CategorySeed[] = [
  ['cat-food', 'Food & Dining', 'utensils', 'orange', 'food'],
  ['cat-groceries', 'Groceries', 'shopping-basket', 'lime', 'groceries'],
  ['cat-transport', 'Transport', 'car', 'sky', 'transport'],
  ['cat-fuel', 'Fuel', 'fuel', 'amber'],
  ['cat-shopping', 'Shopping', 'shopping-bag', 'pink', 'shopping'],
  ['cat-housing', 'Rent & Housing', 'house', 'indigo', 'rent'],
  ['cat-bills', 'Bills & Utilities', 'zap', 'cyan', 'utilities'],
  ['cat-subscriptions', 'Subscriptions', 'repeat', 'violet', 'subscriptions'],
  ['cat-entertainment', 'Entertainment', 'clapperboard', 'rose'],
  ['cat-health', 'Health & Fitness', 'heart-pulse', 'red'],
  ['cat-education', 'Education', 'graduation-cap', 'blue'],
  ['cat-travel', 'Travel', 'plane', 'teal'],
  ['cat-personal', 'Personal Care', 'sparkles', 'pink'],
  ['cat-insurance', 'Insurance', 'shield-check', 'slate', 'insurance'],
  ['cat-emi', 'EMI & Loans', 'landmark', 'indigo', 'emi'],
  ['cat-family', 'Family & Kids', 'baby', 'amber'],
  ['cat-gifts', 'Gifts & Donations', 'gift', 'rose'],
  ['cat-fees', 'Fees & Charges', 'receipt', 'slate', 'fees'],
  ['cat-other', 'Other', 'circle-dashed', 'slate', 'other_expense'],
]

const INCOME_CATEGORIES: CategorySeed[] = [
  ['cat-salary', 'Salary', 'briefcase', 'emerald', 'salary'],
  ['cat-freelance', 'Freelance', 'laptop', 'sky', 'freelance'],
  ['cat-business', 'Business', 'store', 'indigo', 'business'],
  ['cat-rental', 'Rental Income', 'building', 'teal', 'rental'],
  ['cat-interest', 'Interest', 'percent', 'cyan', 'interest'],
  ['cat-bonus', 'Bonus', 'award', 'amber', 'bonus'],
  ['cat-refunds', 'Refunds & Cashback', 'rotate-ccw', 'lime', 'refunds'],
  ['cat-gift-income', 'Gifts Received', 'gift', 'pink'],
  ['cat-other-income', 'Other Income', 'circle-plus', 'slate', 'other_income'],
]

export function defaultCategories(now = Date.now()): Category[] {
  const toCategory = (kind: Category['kind']) => ([id, name, icon, color, systemKey]: CategorySeed, i: number): Category => ({
    id,
    name,
    kind,
    icon,
    color,
    order: i,
    archived: false,
    systemKey: systemKey ?? null,
    createdAt: now,
  })
  return [...EXPENSE_CATEGORIES.map(toCategory('expense')), ...INCOME_CATEGORIES.map(toCategory('income'))]
}

const PAYMENT_METHODS: [string, string, PaymentMethodKind][] = [
  ['pm-upi', 'UPI', 'upi'],
  ['pm-cash', 'Cash', 'cash'],
  ['pm-credit', 'Credit card', 'credit_card'],
  ['pm-debit', 'Debit card', 'debit_card'],
  ['pm-bank', 'Bank transfer', 'bank_transfer'],
  ['pm-netbanking', 'Net banking', 'net_banking'],
  ['pm-other', 'Other', 'other'],
]

export function defaultPaymentMethods(now = Date.now()): PaymentMethod[] {
  return PAYMENT_METHODS.map(([id, name, kind], i) => ({
    id,
    name,
    kind,
    archived: false,
    builtIn: true,
    order: i,
    createdAt: now,
  }))
}

export const CASH_ACCOUNT_ID = 'acc-cash'

export function defaultAccounts(now = Date.now()): Account[] {
  return [
    {
      id: CASH_ACCOUNT_ID,
      name: 'Cash',
      type: 'cash',
      institution: '',
      lastFour: '',
      openingBalance: 0,
      creditLimit: null,
      statementDay: null,
      dueDay: null,
      linkedAccountId: null,
      color: 'emerald',
      archived: false,
      notes: '',
      createdAt: now,
      updatedAt: now,
    },
  ]
}
