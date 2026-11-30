import { db } from '@/db/db'
import type { Occurrence, Transaction } from '@/db/schema'
import { round2, uid } from '@/lib/utils'

export type TransactionInput = Omit<Transaction, 'id' | 'createdAt' | 'updatedAt' | 'recurringId' | 'loanId' | 'occurrenceId'> &
  Partial<Pick<Transaction, 'recurringId' | 'loanId' | 'occurrenceId'>>

export async function createTransaction(input: TransactionInput): Promise<Transaction> {
  const now = Date.now()
  const tx: Transaction = {
    recurringId: null,
    loanId: null,
    occurrenceId: null,
    ...input,
    amount: round2(input.amount),
    id: uid(),
    createdAt: now,
    updatedAt: now,
  }
  await db.transactions.add(tx)
  return tx
}

export async function updateTransaction(id: string, input: TransactionInput): Promise<void> {
  await db.transaction('rw', db.transactions, db.occurrences, async () => {
    const existing = await db.transactions.get(id)
    if (!existing) return
    const next: Transaction = { ...existing, ...input, amount: round2(input.amount), updatedAt: Date.now() }
    await db.transactions.put(next)
    // Keep a linked schedule payment in sync with its transaction.
    if (existing.occurrenceId) {
      await db.occurrences.update(existing.occurrenceId, {
        amount: next.amount,
        paidDate: next.date.slice(0, 10),
      })
    }
  })
}

export interface DeletedTransaction {
  transaction: Transaction
  occurrence: Occurrence | null
}

/** Deletes a transaction. If it settled a scheduled payment, that payment becomes unpaid again. */
export async function deleteTransaction(id: string): Promise<DeletedTransaction | null> {
  return db.transaction('rw', db.transactions, db.occurrences, async () => {
    const transaction = await db.transactions.get(id)
    if (!transaction) return null
    let occurrence: Occurrence | null = null
    if (transaction.occurrenceId) {
      occurrence = (await db.occurrences.get(transaction.occurrenceId)) ?? null
      await db.occurrences.delete(transaction.occurrenceId)
    }
    await db.transactions.delete(id)
    return { transaction, occurrence }
  })
}

export async function restoreTransaction(deleted: DeletedTransaction): Promise<void> {
  await db.transaction('rw', db.transactions, db.occurrences, async () => {
    await db.transactions.put(deleted.transaction)
    if (deleted.occurrence) await db.occurrences.put(deleted.occurrence)
  })
}
