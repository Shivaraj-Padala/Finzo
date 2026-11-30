import type { Budget, Category, Transaction } from '@/db/schema'
import { totalsByCategory } from '@/features/insights/stats'
import { percent, round2, sumBy } from '@/lib/utils'

export interface BudgetTotals {
  /** True when an overall monthly budget exists; otherwise totals are the sum of category budgets. */
  hasOverall: boolean
  limit: number
  spent: number
  /** Negative when over budget. */
  remaining: number
  pct: number
}

/** Month-level budget position: the overall budget if set, else the sum of category budgets. Null without budgets. */
export function budgetTotals(budgets: readonly Budget[], monthTransactions: readonly Transaction[]): BudgetTotals | null {
  if (!budgets.length) return null
  const overall = budgets.find((b) => b.categoryId === null)
  const categoryBudgets = budgets.filter((b) => b.categoryId !== null)
  const byCat = totalsByCategory(monthTransactions)
  const limit = overall?.amount ?? sumBy(categoryBudgets, (b) => b.amount)
  const spent = overall
    ? sumBy(monthTransactions.filter((t) => t.type === 'expense'), (t) => t.amount)
    : sumBy(categoryBudgets, (b) => byCat.get(b.categoryId!) ?? 0)
  return { hasOverall: !!overall, limit, spent, remaining: round2(limit - spent), pct: percent(spent, limit) }
}

export interface CategoryBudgetRow {
  budget: Budget
  category: Category | undefined
  spent: number
  pct: number
}

/** Category budgets with this month's spending, most-used first. */
export function categoryBudgetRows(
  budgets: readonly Budget[],
  monthTransactions: readonly Transaction[],
  categoryMap: ReadonlyMap<string, Category>,
): CategoryBudgetRow[] {
  const byCat = totalsByCategory(monthTransactions)
  return budgets
    .filter((b) => b.categoryId !== null)
    .map((budget) => {
      const spent = byCat.get(budget.categoryId!) ?? 0
      return { budget, category: categoryMap.get(budget.categoryId!), spent, pct: percent(spent, budget.amount) }
    })
    .sort((a, b) => b.pct - a.pct)
}
