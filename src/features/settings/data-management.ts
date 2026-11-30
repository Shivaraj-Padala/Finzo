import { ALL_TABLES, db, seedDefaults } from '@/db/db'
import { CASH_ACCOUNT_ID } from '@/db/defaults'
import {
  BACKUP_VERSION,
  backupSchema,
  type Account,
  type Backup,
  type Budget,
  type Goal,
  type GoalContribution,
  type Loan,
  type Occurrence,
  type Recurring,
  type Settings,
  type Transaction,
} from '@/db/schema'
import { balanceAfter, calcEmi, installmentDueDate } from '@/features/loans/loan-math'
import { dueDatesBetween } from '@/features/recurring/schedule'
import { addDays, addMonthKey, addMonths, monthEnd, monthsBetween, todayISO } from '@/lib/dates'
import { round2, uid } from '@/lib/utils'

// ---------- settings ----------

export async function updateSettings(patch: Partial<Omit<Settings, 'id'>>) {
  const existing = await db.settings.get('app')
  await db.settings.put({
    id: 'app',
    currency: 'INR',
    name: '',
    remindersEnabled: false,
    createdAt: Date.now(),
    ...existing,
    ...patch,
  })
}

// ---------- backup ----------

export async function exportBackup(): Promise<string> {
  const data = await db.transaction('r', ALL_TABLES.map((t) => db.table(t)), async () => {
    const entries = await Promise.all(ALL_TABLES.map(async (t) => [t, await db.table(t).toArray()] as const))
    return Object.fromEntries(entries)
  })
  const backup = { app: 'finzo', version: BACKUP_VERSION, exportedAt: new Date().toISOString(), data }
  return JSON.stringify(backup, null, 2)
}

export async function importBackup(json: string): Promise<{ transactions: number }> {
  let raw: unknown
  try {
    raw = JSON.parse(json)
  } catch {
    throw new Error('This file is not valid JSON.')
  }
  const parsed = backupSchema.safeParse(raw)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    throw new Error(`This doesn't look like a Finzo backup (${issue?.path.join('.') || 'root'}: ${issue?.message}).`)
  }
  await replaceAll(parsed.data.data)
  return { transactions: parsed.data.data.transactions.length }
}

async function replaceAll(data: Backup['data']) {
  await db.transaction('rw', ALL_TABLES.map((t) => db.table(t)), async () => {
    await Promise.all(ALL_TABLES.map((t) => db.table(t).clear()))
    for (const t of ALL_TABLES) {
      const rows = data[t]
      if (rows.length) await db.table(t).bulkAdd(rows)
    }
  })
}

export async function resetAllData() {
  await db.transaction('rw', ALL_TABLES.map((t) => db.table(t)), async () => {
    await Promise.all(ALL_TABLES.map((t) => db.table(t).clear()))
    await seedDefaults()
  })
}

// ---------- sample data ----------

/** Small deterministic PRNG so sample data is stable for a given day. */
function mulberry32(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Replaces all data with a realistic, generated household: accounts, ~4 months of transactions,
 * recurring income and bills, two loans, budgets and goals. Everything is real stored data.
 */
export async function loadSampleData() {
  const today = todayISO()
  const rand = mulberry32(Number(today.replaceAll('-', '')))
  const between = (min: number, max: number) => Math.round((min + rand() * (max - min)) / 10) * 10
  const pick = <T,>(arr: readonly T[]) => arr[Math.floor(rand() * arr.length)]
  const now = Date.now()

  await resetAllData()
  const settings = await db.settings.get('app')

  // --- accounts ---
  const salaryAcc = 'acc-sample-salary'
  const cardAcc = 'acc-sample-card'
  const upiAcc = 'acc-sample-upi'
  const baseAccount = {
    institution: '',
    lastFour: '',
    openingBalance: 0,
    creditLimit: null,
    statementDay: null,
    dueDay: null,
    linkedAccountId: null,
    archived: false,
    notes: '',
    createdAt: now,
    updatedAt: now,
  }
  const accounts: Account[] = [
    { ...baseAccount, id: salaryAcc, name: 'Salary Account', type: 'savings', institution: 'Sample Bank', lastFour: '4821', openingBalance: 92000, color: 'indigo', createdAt: now - 3 },
    { ...baseAccount, id: cardAcc, name: 'Everyday Card', type: 'credit_card', institution: 'Sample Bank', lastFour: '9012', creditLimit: 200000, statementDay: 15, dueDay: 5, color: 'violet', createdAt: now - 2 },
    { ...baseAccount, id: upiAcc, name: 'UPI', type: 'upi', linkedAccountId: salaryAcc, color: 'teal', createdAt: now - 1 },
  ]
  const cash = await db.accounts.get(CASH_ACCOUNT_ID)
  if (cash) accounts.push({ ...cash, openingBalance: 4000 })

  const startMonth = addMonthKey(today.slice(0, 7), -3)
  const start = `${startMonth}-01`
  const transactions: Transaction[] = []
  const occurrences: Occurrence[] = []
  const tx = (t: Partial<Transaction> & Pick<Transaction, 'type' | 'amount' | 'title' | 'date'>): Transaction => {
    const row: Transaction = {
      id: uid(),
      categoryId: null,
      paymentMethodId: null,
      accountId: null,
      toAccountId: null,
      notes: '',
      tags: [],
      recurringId: null,
      loanId: null,
      occurrenceId: null,
      createdAt: now,
      updatedAt: now,
      ...t,
      amount: round2(t.amount),
    }
    transactions.push(row)
    return row
  }

  // --- recurring income & bills ---
  const rec = (r: Partial<Recurring> & Pick<Recurring, 'kind' | 'name' | 'amount' | 'anchorDate' | 'categoryId'>): Recurring => ({
    id: uid(),
    isVariable: false,
    frequency: 'monthly',
    customEvery: 1,
    customUnit: 'month',
    startDate: r.anchorDate,
    trackFrom: r.anchorDate,
    endDate: null,
    autoRenew: true,
    paymentMethodId: null,
    accountId: null,
    reminderDays: 2,
    status: 'active',
    pausedFrom: null,
    cancelledOn: null,
    skippedRanges: [],
    notes: '',
    createdAt: now,
    updatedAt: now,
    ...r,
  })
  const dom = (day: number) => `${startMonth}-${String(day).padStart(2, '0')}`
  const recurring: Recurring[] = [
    rec({ kind: 'income', name: 'Salary', amount: 145000, anchorDate: dom(1), categoryId: 'cat-salary', accountId: salaryAcc, paymentMethodId: 'pm-bank', reminderDays: -1 }),
    rec({ kind: 'income', name: 'Freelance projects', amount: 18000, isVariable: true, anchorDate: dom(20), categoryId: 'cat-freelance', accountId: salaryAcc, paymentMethodId: 'pm-bank', reminderDays: -1 }),
    rec({ kind: 'expense', name: 'House rent', amount: 22000, anchorDate: dom(5), categoryId: 'cat-housing', accountId: salaryAcc, paymentMethodId: 'pm-bank', reminderDays: 3 }),
    rec({ kind: 'expense', name: 'Electricity', amount: 1800, isVariable: true, anchorDate: dom(12), categoryId: 'cat-bills', accountId: upiAcc, paymentMethodId: 'pm-upi' }),
    rec({ kind: 'expense', name: 'Home internet', amount: 999, anchorDate: dom(8), categoryId: 'cat-bills', accountId: cardAcc, paymentMethodId: 'pm-credit' }),
    rec({ kind: 'expense', name: 'Mobile plan', amount: 399, anchorDate: dom(18), categoryId: 'cat-bills', accountId: upiAcc, paymentMethodId: 'pm-upi' }),
    rec({ kind: 'expense', name: 'Video streaming', amount: 649, anchorDate: dom(22), categoryId: 'cat-subscriptions', accountId: cardAcc, paymentMethodId: 'pm-credit', reminderDays: 1 }),
    rec({ kind: 'expense', name: 'Music streaming', amount: 119, anchorDate: dom(3), categoryId: 'cat-subscriptions', accountId: cardAcc, paymentMethodId: 'pm-credit', reminderDays: 1 }),
    rec({ kind: 'expense', name: 'Gym membership', amount: 2500, anchorDate: dom(1), categoryId: 'cat-health', accountId: upiAcc, paymentMethodId: 'pm-upi' }),
    rec({ kind: 'expense', name: 'Health insurance', amount: 18500, frequency: 'yearly', anchorDate: addMonths(today, 2), startDate: addMonths(today, -10), categoryId: 'cat-insurance', accountId: salaryAcc, paymentMethodId: 'pm-netbanking', reminderDays: 7 }),
    rec({ kind: 'expense', name: 'Cloud storage', amount: 1950, frequency: 'yearly', anchorDate: addDays(today, 9), startDate: addMonths(today, -24), categoryId: 'cat-subscriptions', accountId: cardAcc, paymentMethodId: 'pm-credit', reminderDays: 3 }),
  ]

  // Settle past dues — leave the most recent electricity bill and freelance payment unconfirmed
  // so the app shows real overdue / expected states.
  for (const r of recurring) {
    const dues = dueDatesBetween(r, r.trackFrom, today)
    dues.forEach((due, i) => {
      const last = i === dues.length - 1
      if (last && (r.name === 'Electricity' || r.name === 'Freelance projects') && due >= addDays(today, -20)) return
      const amount = r.isVariable ? Math.round((r.amount * (0.75 + rand() * 0.5)) / 10) * 10 : r.amount
      const occId = uid()
      const t = tx({
        type: r.kind,
        amount,
        title: r.name,
        date: `${due}T${r.kind === 'income' ? '09:30' : '10:15'}`,
        categoryId: r.categoryId,
        accountId: r.accountId,
        paymentMethodId: r.paymentMethodId,
        recurringId: r.id,
        occurrenceId: occId,
      })
      occurrences.push({
        id: occId,
        sourceType: 'recurring',
        sourceId: r.id,
        dueDate: due,
        installmentNo: 0,
        kind: 'scheduled',
        status: 'paid',
        amount,
        paidDate: due,
        transactionId: t.id,
        createdAt: now,
      })
    })
  }

  // --- loans ---
  const mkLoan = (name: string, lender: string, type: Loan['type'], principal: number, rate: number, tenure: number, monthsAgo: number, emiDay: number): Loan => {
    const firstEmiDate = addMonths(`${addMonthKey(today.slice(0, 7), -monthsAgo)}-${String(emiDay).padStart(2, '0')}`, 0)
    const emi = calcEmi(principal, rate, tenure)
    const trackStartMonth = startMonth
    // Installments due before the sample tracking window were "paid before tracking".
    let paidBefore = 0
    while (paidBefore < tenure && installmentDueDate({ firstEmiDate }, paidBefore + 1) < `${trackStartMonth}-01`) paidBefore++
    return {
      id: uid(),
      name,
      lender,
      type,
      principal,
      interestRate: rate,
      emiAmount: emi,
      startDate: addDays(firstEmiDate, -30),
      tenureMonths: tenure,
      firstEmiDate,
      paidBeforeTracking: paidBefore,
      outstandingAtStart: balanceAfter(principal, rate, emi, paidBefore),
      accountId: salaryAcc,
      paymentMethodId: 'pm-bank',
      reminderDays: 3,
      status: 'active',
      closedOn: null,
      notes: '',
      createdAt: now,
      updatedAt: now,
    }
  }
  const loans: Loan[] = [
    mkLoan('Home loan', 'Sample Housing Finance', 'home', 3000000, 8.5, 240, 38, 10),
    mkLoan('Car loan', 'Sample Bank', 'car', 650000, 9.2, 60, 20, 15),
    mkLoan('Phone EMI', 'Everyday Card', 'credit_card_emi', 36000, 14, 6, 5, 18),
  ]
  for (const loan of loans) {
    for (let no = loan.paidBeforeTracking + 1; no <= loan.tenureMonths; no++) {
      const due = installmentDueDate(loan, no)
      if (due > today) break
      const occId = uid()
      const t = tx({
        type: 'expense',
        amount: loan.emiAmount,
        title: `${loan.name} EMI`,
        date: `${due}T08:00`,
        categoryId: 'cat-emi',
        accountId: loan.accountId,
        paymentMethodId: loan.paymentMethodId,
        loanId: loan.id,
        occurrenceId: occId,
      })
      occurrences.push({
        id: occId,
        sourceType: 'loan',
        sourceId: loan.id,
        dueDate: due,
        installmentNo: no,
        kind: 'scheduled',
        status: 'paid',
        amount: loan.emiAmount,
        paidDate: due,
        transactionId: t.id,
        createdAt: now,
      })
    }
  }

  // --- everyday spending ---
  const spend = (cat: string, titles: readonly string[], min: number, max: number, method: 'upi' | 'card' | 'cash', date: string) => {
    const acc = method === 'upi' ? upiAcc : method === 'card' ? cardAcc : CASH_ACCOUNT_ID
    const pm = method === 'upi' ? 'pm-upi' : method === 'card' ? 'pm-credit' : 'pm-cash'
    const hh = String(8 + Math.floor(rand() * 14)).padStart(2, '0')
    const mm = String(Math.floor(rand() * 60)).padStart(2, '0')
    tx({ type: 'expense', amount: between(min, max), title: pick(titles), date: `${date}T${hh}:${mm}`, categoryId: cat, accountId: acc, paymentMethodId: pm })
  }
  const monthsSpan = monthsBetween(today.slice(0, 7), startMonth)
  for (let d = start; d <= today; d = addDays(d, 1)) {
    const dow = new Date(`${d}T12:00`).getDay()
    const weekend = dow === 0 || dow === 6
    const monthIdx = monthsBetween(d.slice(0, 7), startMonth)
    const intensity = 0.92 + (monthIdx / Math.max(1, monthsSpan)) * 0.14
    if (rand() < (weekend ? 0.75 : 0.4) * intensity) spend('cat-food', ['Swiggy order', 'Zomato order', 'Café Coffee', 'Lunch with team', 'Dinner out', 'Bakery'], 180, weekend ? 1800 : 700, pick(['upi', 'upi', 'card']), d)
    if (rand() < 0.28) spend('cat-groceries', ['BigBasket', 'Local supermarket', 'Vegetables & fruits', 'Milk & dairy', 'Blinkit'], 200, 1800, pick(['upi', 'upi', 'card', 'cash']), d)
    if (!weekend && rand() < 0.6) spend('cat-transport', ['Metro card recharge', 'Auto ride', 'Cab to office', 'Bus pass'], 40, 420, pick(['upi', 'upi', 'cash']), d)
    if (rand() < 0.06) spend('cat-fuel', ['Fuel refill', 'Petrol'], 1800, 3200, 'card', d)
    if (rand() < (weekend ? 0.16 : 0.06) * intensity) spend('cat-shopping', ['Online order', 'Clothes', 'Home decor', 'Shoes', 'Electronics accessory'], 600, 4800, 'card', d)
    if (weekend && rand() < 0.22) spend('cat-entertainment', ['Movie tickets', 'Concert', 'Bowling', 'Board game café'], 350, 1800, pick(['card', 'upi']), d)
    if (rand() < 0.035) spend('cat-health', ['Pharmacy', 'Doctor consultation', 'Lab test'], 250, 2200, 'upi', d)
    if (rand() < 0.03) spend('cat-personal', ['Haircut', 'Salon', 'Skincare'], 300, 1500, pick(['upi', 'cash']), d)
    if (rand() < 0.02) spend('cat-gifts', ['Birthday gift', 'Donation'], 500, 3000, 'upi', d)
  }
  // A memorable one-off.
  tx({ type: 'expense', amount: 14600, title: 'Flight tickets', date: `${addDays(today, -Math.min(12, Number(today.slice(8, 10)) - 1))}T21:10`, categoryId: 'cat-travel', accountId: cardAcc, paymentMethodId: 'pm-credit', tags: ['trip'] })
  tx({ type: 'income', amount: 1250, title: 'Card cashback', date: `${addDays(today, -6)}T11:00`, categoryId: 'cat-refunds', accountId: cardAcc, paymentMethodId: 'pm-credit' })
  tx({ type: 'income', amount: 2140, title: 'Savings interest', date: `${monthEnd(addMonthKey(today.slice(0, 7), -1))}T07:00`, categoryId: 'cat-interest', accountId: salaryAcc, paymentMethodId: 'pm-bank' })
  tx({ type: 'transfer', amount: 6000, title: 'Cash withdrawal', date: `${start.slice(0, 8)}06T18:00`, accountId: salaryAcc, toAccountId: CASH_ACCOUNT_ID, paymentMethodId: 'pm-other' })

  // --- credit card bill payments (pay each statement in full on the 3rd) ---
  for (let m = addMonthKey(startMonth, 1); m <= today.slice(0, 7); m = addMonthKey(m, 1)) {
    const payDate = `${m}-03`
    if (payDate > today) break
    const stmt = `${addMonthKey(m, -1)}-15`
    const prevStmt = `${addMonthKey(m, -2)}-15`
    const owed = transactions
      .filter((t) => t.accountId === cardAcc && t.date.slice(0, 10) > prevStmt && t.date.slice(0, 10) <= stmt)
      .reduce((s, t) => s + (t.type === 'expense' ? t.amount : t.type === 'income' ? -t.amount : 0), 0)
    if (owed > 0) {
      tx({ type: 'transfer', amount: owed, title: 'Everyday Card bill payment', date: `${payDate}T19:30`, accountId: salaryAcc, toAccountId: cardAcc, paymentMethodId: 'pm-netbanking' })
    }
  }

  // --- budgets ---
  const budget = (categoryId: string | null, amount: number): Budget => ({ id: uid(), categoryId, amount, createdAt: now, updatedAt: now })
  const budgets: Budget[] = [
    budget(null, 135000),
    budget('cat-food', 11000),
    budget('cat-groceries', 10000),
    budget('cat-shopping', 9000),
    budget('cat-transport', 4000),
    budget('cat-entertainment', 3000),
  ]

  // --- goals ---
  const goal = (name: string, target: number, monthsAhead: number | null, icon: string, color: Goal['color']): Goal => ({
    id: uid(),
    name,
    targetAmount: target,
    targetDate: monthsAhead === null ? null : addMonths(today, monthsAhead),
    icon,
    color,
    status: 'active',
    achievedOn: null,
    notes: '',
    createdAt: now,
    updatedAt: now,
  })
  const goals = [
    goal('Emergency fund', 300000, 10, 'umbrella', 'emerald'),
    goal('Goa trip', 45000, 3, 'plane', 'sky'),
    goal('New laptop', 120000, 7, 'laptop', 'violet'),
  ]
  const contributions: GoalContribution[] = []
  const contrib = (goalId: string, amount: number, date: string, note = '') =>
    contributions.push({ id: uid(), goalId, amount, date, note, createdAt: now })
  contrib(goals[0].id, 120000, addMonths(today, -6), 'Opening balance')
  for (let i = 3; i >= 0; i--) {
    const m = addMonths(today, -i)
    if (m <= today) {
      contrib(goals[0].id, 8000, m)
      contrib(goals[1].id, 5000, m)
      contrib(goals[2].id, 6000, m)
    }
  }

  await db.transaction('rw', ALL_TABLES.map((t) => db.table(t)), async () => {
    await db.accounts.bulkPut(accounts)
    await db.recurring.bulkAdd(recurring)
    await db.loans.bulkAdd(loans)
    await db.transactions.bulkAdd(transactions)
    await db.occurrences.bulkAdd(occurrences)
    await db.budgets.bulkAdd(budgets)
    await db.goals.bulkAdd(goals)
    await db.goalContributions.bulkAdd(contributions)
    if (settings) await db.settings.put({ ...settings, createdAt: now })
  })
}
