import { db } from '@/db/db'
import type { Account, Category, PaymentMethod } from '@/db/schema'
import { round2, uid } from '@/lib/utils'

// ---------- accounts ----------

export type AccountInput = Omit<Account, 'id' | 'archived' | 'createdAt' | 'updatedAt'>

export async function saveAccount(input: AccountInput, existing?: Account): Promise<Account> {
  const now = Date.now()
  const normalized = { ...input, openingBalance: round2(input.openingBalance) }
  if (existing) {
    const next = { ...existing, ...normalized, updatedAt: now }
    await db.accounts.put(next)
    return next
  }
  const acc: Account = { ...normalized, id: uid(), archived: false, createdAt: now, updatedAt: now }
  await db.accounts.add(acc)
  return acc
}

export async function setAccountArchived(id: string, archived: boolean) {
  await db.accounts.update(id, { archived, updatedAt: Date.now() })
}

export async function countAccountUsage(id: string) {
  const [a, b] = await Promise.all([
    db.transactions.where('accountId').equals(id).count(),
    db.transactions.where('toAccountId').equals(id).count(),
  ])
  return a + b
}

/** Deletes an account; its transactions are kept but no longer assigned to an account. */
export async function deleteAccount(id: string) {
  await db.transaction('rw', [db.accounts, db.transactions, db.recurring, db.loans], async () => {
    await db.transactions.where('accountId').equals(id).modify({ accountId: null })
    await db.transactions.where('toAccountId').equals(id).modify({ toAccountId: null })
    await db.recurring.filter((r) => r.accountId === id).modify({ accountId: null })
    await db.loans.filter((l) => l.accountId === id).modify({ accountId: null })
    await db.accounts.filter((a) => a.linkedAccountId === id).modify({ linkedAccountId: null })
    await db.accounts.delete(id)
  })
}

// ---------- categories ----------

export type CategoryInput = Pick<Category, 'name' | 'kind' | 'icon' | 'color'>

export async function saveCategory(input: CategoryInput, existing?: Category): Promise<Category> {
  if (existing) {
    const next = { ...existing, ...input, kind: existing.kind }
    await db.categories.put(next)
    return next
  }
  const last = await db.categories.orderBy('order').last()
  const cat: Category = {
    ...input,
    id: uid(),
    order: (last?.order ?? 0) + 1,
    archived: false,
    systemKey: null,
    createdAt: Date.now(),
  }
  await db.categories.add(cat)
  return cat
}

export async function setCategoryArchived(id: string, archived: boolean) {
  await db.categories.update(id, { archived })
}

export async function countCategoryUsage(id: string) {
  return db.transactions.where('categoryId').equals(id).count()
}

export async function deleteCategory(id: string) {
  await db.transaction('rw', [db.categories, db.transactions, db.budgets, db.recurring], async () => {
    await db.transactions.where('categoryId').equals(id).modify({ categoryId: null })
    await db.budgets.filter((b) => b.categoryId === id).delete()
    await db.recurring.filter((r) => r.categoryId === id).modify({ categoryId: null })
    await db.categories.delete(id)
  })
}

// ---------- payment methods ----------

export type PaymentMethodInput = Pick<PaymentMethod, 'name' | 'kind'>

export async function savePaymentMethod(input: PaymentMethodInput, existing?: PaymentMethod) {
  if (existing) {
    await db.paymentMethods.put({ ...existing, ...input })
    return
  }
  const last = await db.paymentMethods.orderBy('order').last()
  await db.paymentMethods.add({
    ...input,
    id: uid(),
    archived: false,
    builtIn: false,
    order: (last?.order ?? 0) + 1,
    createdAt: Date.now(),
  })
}

export async function setPaymentMethodArchived(id: string, archived: boolean) {
  await db.paymentMethods.update(id, { archived })
}

export async function deletePaymentMethod(id: string) {
  await db.transaction('rw', [db.paymentMethods, db.transactions, db.recurring, db.loans], async () => {
    await db.transactions.where('paymentMethodId').equals(id).modify({ paymentMethodId: null })
    await db.recurring.filter((r) => r.paymentMethodId === id).modify({ paymentMethodId: null })
    await db.loans.filter((l) => l.paymentMethodId === id).modify({ paymentMethodId: null })
    await db.paymentMethods.delete(id)
  })
}
