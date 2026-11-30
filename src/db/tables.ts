/** Every Dexie table, in backup order. Kept free of Dexie imports so pure modules (and tests) can use it. */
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
