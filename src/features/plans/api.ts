import { db } from '@/db/db'
import type { Loan, Occurrence, Transaction } from '@/db/schema'
import { nowISODateTime } from '@/lib/dates'
import { AppError } from '@/lib/errors'
import { round2, uid } from '@/lib/utils'
import type { Commitment } from './commitments'

type DueRef = Pick<Commitment, 'source' | 'sourceId' | 'dueDate' | 'installmentNo'>

/** "Car loan" → "Car loan EMI", but "Phone EMI" stays as is. */
export const emiTitle = (loanName: string) => (/\bEMIs?$/i.test(loanName.trim()) ? loanName.trim() : `${loanName.trim()} EMI`)

function scheduledFor(c: DueRef) {
  return db.occurrences
    .where('sourceId')
    .equals(c.sourceId)
    .filter((o) => o.kind === 'scheduled' && (c.source === 'loan' ? o.installmentNo === c.installmentNo : o.dueDate === c.dueDate))
    .toArray()
}

/**
 * Clears a skipped/missed flag before re-flagging or settling a due. A due that's already paid is left alone:
 * replacing it would orphan its transaction and count the payment twice (e.g. a stale second tab).
 */
async function removeScheduledOccurrence(c: DueRef) {
  const existing = await scheduledFor(c)
  if (existing.some((o) => o.status === 'paid')) throw new AppError('This payment is already recorded.')
  await db.occurrences.bulkDelete(existing.map((o) => o.id))
}

export interface SettleInput {
  amount: number
  paidDate: string
  accountId: string | null
  paymentMethodId: string | null
  notes: string
}

/**
 * Confirms a scheduled payment (or receipt of expected income): records a real transaction and marks the
 * occurrence as paid. Nothing is ever marked paid without this explicit confirmation.
 */
export async function settleCommitment(c: Commitment, input: SettleInput): Promise<void> {
  const sourceType = c.source
  if (sourceType === 'card') throw new Error('Card bills are paid with a transfer')
  await db.transaction('rw', db.transactions, db.occurrences, async () => {
    await removeScheduledOccurrence(c)
    const now = Date.now()
    const occId = uid()
    const txId = uid()
    const time = nowISODateTime().slice(11)
    const tx: Transaction = {
      id: txId,
      type: c.flow,
      amount: round2(input.amount),
      title: c.source === 'loan' ? emiTitle(c.name) : c.name,
      categoryId: c.categoryId,
      date: `${input.paidDate}T${time}`,
      paymentMethodId: input.paymentMethodId,
      accountId: input.accountId,
      toAccountId: null,
      notes: input.notes,
      tags: [],
      recurringId: c.source === 'recurring' ? c.sourceId : null,
      loanId: c.source === 'loan' ? c.sourceId : null,
      occurrenceId: occId,
      createdAt: now,
      updatedAt: now,
    }
    const occ: Occurrence = {
      id: occId,
      sourceType,
      sourceId: c.sourceId,
      dueDate: c.dueDate,
      installmentNo: c.installmentNo,
      kind: 'scheduled',
      status: 'paid',
      amount: tx.amount,
      paidDate: input.paidDate,
      transactionId: txId,
      createdAt: now,
    }
    await db.transactions.add(tx)
    await db.occurrences.add(occ)
  })
}

/** Skip (recurring only): this occurrence won't happen; settled without a transaction. */
export async function skipCommitment(c: Commitment): Promise<string> {
  return flagCommitment(c, 'skipped')
}

/** Missed: acknowledged as not paid — stays outstanding and visible until paid. */
export async function markCommitmentMissed(c: Commitment): Promise<string> {
  return flagCommitment(c, 'missed')
}

async function flagCommitment(c: Commitment, status: 'skipped' | 'missed'): Promise<string> {
  if (c.source === 'card') throw new Error('Not supported for card bills')
  const id = uid()
  await db.transaction('rw', db.occurrences, async () => {
    await removeScheduledOccurrence(c)
    await db.occurrences.add({
      id,
      sourceType: c.source as 'recurring' | 'loan',
      sourceId: c.sourceId,
      dueDate: c.dueDate,
      installmentNo: c.installmentNo,
      kind: 'scheduled',
      status,
      amount: 0,
      paidDate: null,
      transactionId: null,
      createdAt: Date.now(),
    })
  })
  return id
}

export interface RevertedOccurrence {
  occurrence: Occurrence
  transaction: Transaction | null
}

/** Reverts an occurrence (and its transaction, if any) — used for undo and "mark unpaid". Returns what was removed. */
export async function revertOccurrence(occurrenceId: string): Promise<RevertedOccurrence | null> {
  return db.transaction('rw', db.transactions, db.occurrences, async () => {
    const occurrence = await db.occurrences.get(occurrenceId)
    if (!occurrence) return null
    const transaction = occurrence.transactionId ? ((await db.transactions.get(occurrence.transactionId)) ?? null) : null
    if (transaction) await db.transactions.delete(transaction.id)
    await db.occurrences.delete(occurrenceId)
    return { occurrence, transaction }
  })
}

/** Puts back what `revertOccurrence` removed, unless the due has been settled again in the meantime. */
export async function restoreOccurrence({ occurrence, transaction }: RevertedOccurrence): Promise<void> {
  await db.transaction('rw', db.transactions, db.occurrences, async () => {
    if (occurrence.kind === 'scheduled') {
      const due: DueRef = { source: occurrence.sourceType, sourceId: occurrence.sourceId, dueDate: occurrence.dueDate, installmentNo: occurrence.installmentNo }
      if ((await scheduledFor(due)).length) throw new AppError('This payment has been updated since — nothing to undo.')
    }
    await db.occurrences.put(occurrence)
    if (transaction) await db.transactions.put(transaction)
  })
}

export async function recordPrepayment(
  loan: Loan,
  input: { amount: number; date: string; accountId: string | null; paymentMethodId: string | null; notes: string },
): Promise<void> {
  await db.transaction('rw', db.transactions, db.occurrences, async () => {
    const now = Date.now()
    const occId = uid()
    const txId = uid()
    await db.transactions.add({
      id: txId,
      type: 'expense',
      amount: round2(input.amount),
      title: `${loan.name} prepayment`,
      categoryId: 'cat-emi',
      date: `${input.date}T${nowISODateTime().slice(11)}`,
      paymentMethodId: input.paymentMethodId,
      accountId: input.accountId,
      toAccountId: null,
      notes: input.notes,
      tags: ['prepayment'],
      recurringId: null,
      loanId: loan.id,
      occurrenceId: occId,
      createdAt: now,
      updatedAt: now,
    })
    await db.occurrences.add({
      id: occId,
      sourceType: 'loan',
      sourceId: loan.id,
      dueDate: input.date,
      installmentNo: 0,
      kind: 'prepayment',
      status: 'paid',
      amount: round2(input.amount),
      paidDate: input.date,
      transactionId: txId,
      createdAt: now,
    })
  })
}
