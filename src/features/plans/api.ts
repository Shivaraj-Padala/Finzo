import { db } from '@/db/db'
import type { Loan, Occurrence, Transaction } from '@/db/schema'
import { nowISODateTime } from '@/lib/dates'
import { round2, uid } from '@/lib/utils'
import type { Commitment } from './commitments'

async function removeScheduledOccurrence(c: Pick<Commitment, 'source' | 'sourceId' | 'dueDate' | 'installmentNo'>) {
  const existing = await db.occurrences
    .where('sourceId')
    .equals(c.sourceId)
    .filter((o) => o.kind === 'scheduled' && (c.source === 'loan' ? o.installmentNo === c.installmentNo : o.dueDate === c.dueDate))
    .toArray()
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
      title: c.source === 'loan' ? `${c.name} EMI` : c.name,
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

/** Reverts an occurrence (and its transaction, if any) — used for undo and "mark unpaid". */
export async function revertOccurrence(occurrenceId: string): Promise<void> {
  await db.transaction('rw', db.transactions, db.occurrences, async () => {
    const occ = await db.occurrences.get(occurrenceId)
    if (!occ) return
    if (occ.transactionId) await db.transactions.delete(occ.transactionId)
    await db.occurrences.delete(occurrenceId)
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
