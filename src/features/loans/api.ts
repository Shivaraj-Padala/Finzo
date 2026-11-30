import { db } from '@/db/db'
import type { Loan } from '@/db/schema'
import { todayISO } from '@/lib/dates'
import { round2, uid } from '@/lib/utils'

export type LoanInput = Omit<Loan, 'id' | 'status' | 'closedOn' | 'createdAt' | 'updatedAt'>

export async function saveLoan(input: LoanInput, existing?: Loan): Promise<Loan> {
  const now = Date.now()
  const normalized = {
    ...input,
    principal: round2(input.principal),
    emiAmount: round2(input.emiAmount),
    outstandingAtStart: round2(input.outstandingAtStart),
  }
  if (existing) {
    const next: Loan = { ...existing, ...normalized, updatedAt: now }
    await db.loans.put(next)
    return next
  }
  const loan: Loan = { ...normalized, id: uid(), status: 'active', closedOn: null, createdAt: now, updatedAt: now }
  await db.loans.add(loan)
  return loan
}

/** Manually close (e.g. foreclosed / settled). History is preserved. */
export async function closeLoan(id: string) {
  await db.loans.update(id, { status: 'closed', closedOn: todayISO(), updatedAt: Date.now() })
}

export async function reopenLoan(id: string) {
  await db.loans.update(id, { status: 'active', closedOn: null, updatedAt: Date.now() })
}

export async function deleteLoan(id: string) {
  await db.transaction('rw', db.loans, db.occurrences, db.transactions, async () => {
    await db.occurrences.where('sourceId').equals(id).delete()
    await db.transactions.where('loanId').equals(id).modify({ loanId: null, occurrenceId: null })
    await db.loans.delete(id)
  })
}
