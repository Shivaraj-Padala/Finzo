import type { Loan, Occurrence } from '@/db/schema'
import { addMonths, parseDate } from '@/lib/dates'
import { round2 } from '@/lib/utils'

/** Standard reducing-balance EMI. */
export function calcEmi(principal: number, annualRatePct: number, months: number): number {
  if (principal <= 0 || months <= 0) return 0
  const r = annualRatePct / 12 / 100
  if (r === 0) return round2(principal / months)
  const f = Math.pow(1 + r, months)
  return round2((principal * r * f) / (f - 1))
}

/** Outstanding principal after k regular payments. */
export function balanceAfter(principal: number, annualRatePct: number, emi: number, k: number): number {
  const r = annualRatePct / 12 / 100
  if (k <= 0) return principal
  if (r === 0) return Math.max(0, round2(principal - emi * k))
  const f = Math.pow(1 + r, k)
  return Math.max(0, round2(principal * f - (emi * (f - 1)) / r))
}

export function installmentDueDate(loan: Pick<Loan, 'firstEmiDate'>, no: number): string {
  const day = parseDate(loan.firstEmiDate).getDate()
  return addMonths(loan.firstEmiDate, no - 1, day)
}

export type LoanStatus = 'active' | 'repaid' | 'closed' | 'ended'

export interface InstallmentRef {
  no: number
  dueDate: string
  missed: boolean
}

export interface LoanState {
  status: LoanStatus
  isCompleted: boolean
  paidCount: number
  remainingCount: number
  /** Unpaid installments due on or before today. */
  overdue: InstallmentRef[]
  next: InstallmentRef | null
  outstanding: number
  principalRepaid: number
  principalRepaidPct: number
  interestPaid: number
  totalPaid: number
  endDate: string
  estimatedClosureDate: string | null
  installmentProgressPct: number
  /** For loans past their end date: installments never confirmed. */
  unconfirmedCount: number
  nextInterest: number
  nextPrincipal: number
}

export function computeLoanState(loan: Loan, occurrences: readonly Occurrence[], today: string): LoanState {
  const r = loan.interestRate / 12 / 100
  const paidByNo = new Map<number, Occurrence>()
  const missedNos = new Set<number>()
  const prepayments: Occurrence[] = []
  for (const o of occurrences) {
    if (o.kind === 'prepayment') {
      if (o.status === 'paid') prepayments.push(o)
    } else if (o.status === 'paid') paidByNo.set(o.installmentNo, o)
    else if (o.status === 'missed') missedNos.add(o.installmentNo)
  }

  // Replay payments in order to derive the outstanding principal.
  const events = [
    ...[...paidByNo.values()].map((o) => ({ o, prepay: false })),
    ...prepayments.map((o) => ({ o, prepay: true })),
  ].sort((a, b) => (a.o.paidDate ?? a.o.dueDate).localeCompare(b.o.paidDate ?? b.o.dueDate) || a.o.createdAt - b.o.createdAt)

  let bal = loan.outstandingAtStart
  let interestPaid = 0
  let totalPaid = 0
  for (const { o, prepay } of events) {
    totalPaid += o.amount
    if (prepay) {
      bal = Math.max(0, bal - o.amount)
      continue
    }
    const interest = bal * r
    const principalPart = Math.min(bal, Math.max(0, o.amount - interest))
    interestPaid += Math.min(o.amount, interest)
    bal -= principalPart
  }
  bal = round2(Math.max(0, bal))

  const tracked = [...paidByNo.keys()].filter((no) => no > loan.paidBeforeTracking && no <= loan.tenureMonths).length
  const paidCount = Math.min(loan.tenureMonths, loan.paidBeforeTracking + tracked)
  const remainingCount = Math.max(0, loan.tenureMonths - paidCount)

  const overdue: InstallmentRef[] = []
  let next: InstallmentRef | null = null
  if (bal > 0.5) {
    for (let no = loan.paidBeforeTracking + 1; no <= loan.tenureMonths; no++) {
      if (paidByNo.has(no)) continue
      const dueDate = installmentDueDate(loan, no)
      if (dueDate <= today) overdue.push({ no, dueDate, missed: missedNos.has(no) })
      else {
        next = { no, dueDate, missed: false }
        break
      }
    }
  }

  const endDate = installmentDueDate(loan, loan.tenureMonths)

  // Months needed to clear the current balance at the EMI amount (accounts for prepayments).
  let estimatedClosureDate: string | null = null
  const firstUnpaid = overdue[0] ?? next
  if (firstUnpaid && bal > 0.5) {
    let n: number
    if (r === 0) n = Math.ceil(bal / loan.emiAmount)
    else {
      const x = 1 - (bal * r) / loan.emiAmount
      n = x > 0 ? Math.ceil(-Math.log(x) / Math.log(1 + r)) : remainingCount
    }
    n = Math.max(1, Math.min(n, loan.tenureMonths - firstUnpaid.no + 1))
    estimatedClosureDate = installmentDueDate(loan, firstUnpaid.no + n - 1)
  }

  let status: LoanStatus = 'active'
  if (loan.status === 'closed') status = 'closed'
  else if (remainingCount === 0 || bal <= 0.5) status = 'repaid'
  else if (endDate < today) status = 'ended'

  const nextInterest = round2(bal * r)
  const nextPrincipal = round2(Math.max(0, Math.min(bal, loan.emiAmount - nextInterest)))
  const principalRepaid = round2(Math.max(0, loan.principal - bal))

  return {
    status,
    isCompleted: status !== 'active',
    paidCount,
    remainingCount,
    overdue,
    next,
    outstanding: status === 'repaid' ? 0 : bal,
    principalRepaid: status === 'repaid' ? loan.principal : principalRepaid,
    principalRepaidPct: status === 'repaid' ? 100 : loan.principal > 0 ? (principalRepaid / loan.principal) * 100 : 0,
    interestPaid: round2(interestPaid),
    totalPaid: round2(totalPaid),
    endDate,
    estimatedClosureDate,
    installmentProgressPct: (paidCount / loan.tenureMonths) * 100,
    unconfirmedCount: status === 'ended' ? overdue.length : 0,
    nextInterest,
    nextPrincipal,
  }
}

/** Unpaid installments due between (today, until]. */
export function upcomingInstallments(loan: Loan, state: LoanState, until: string): InstallmentRef[] {
  if (state.isCompleted || !state.next) return []
  const out: InstallmentRef[] = []
  for (let no = state.next.no; no <= loan.tenureMonths; no++) {
    const dueDate = installmentDueDate(loan, no)
    if (dueDate > until) break
    out.push({ no, dueDate, missed: false })
  }
  return out
}
