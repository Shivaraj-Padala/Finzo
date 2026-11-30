import { db } from '@/db/db'
import type { Budget } from '@/db/schema'
import { round2, uid } from '@/lib/utils'

/** One budget per category (null = overall). Saving for an existing category updates it. */
export async function saveBudget(input: { categoryId: string | null; amount: number }, id?: string): Promise<void> {
  const now = Date.now()
  await db.transaction('rw', db.budgets, async () => {
    const all = await db.budgets.toArray()
    const existing = id ? all.find((b) => b.id === id) : all.find((b) => b.categoryId === input.categoryId)
    // Avoid duplicates if the category was changed to one that already has a budget.
    const clash = all.find((b) => b.categoryId === input.categoryId && b.id !== existing?.id)
    if (clash) await db.budgets.delete(clash.id)
    const budget: Budget = existing
      ? { ...existing, categoryId: input.categoryId, amount: round2(input.amount), updatedAt: now }
      : { id: uid(), categoryId: input.categoryId, amount: round2(input.amount), createdAt: now, updatedAt: now }
    await db.budgets.put(budget)
  })
}

export async function deleteBudget(id: string) {
  await db.budgets.delete(id)
}
