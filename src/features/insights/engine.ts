import {
  CalendarCheck,
  CalendarClock,
  ChartPie,
  Gauge,
  PiggyBank,
  Receipt,
  Repeat,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import type { Budget, Category, Recurring, Transaction } from '@/db/schema'
import type { Commitment } from '@/features/plans/commitments'
import { monthlyEquivalent, type RecurringScheduleState } from '@/features/recurring/schedule'
import { daysInMonthKey, formatShortDate, monthEnd } from '@/lib/dates'
import type { MoneyFormatter } from '@/lib/money'
import { change, pluralize, sumBy } from '@/lib/utils'
import { summarize, totalsByCategory, UNCATEGORIZED, untilDayOfMonth, weekdayIndex } from './stats'

export type InsightTone = 'positive' | 'negative' | 'warning' | 'info' | 'neutral'

export interface Insight {
  id: string
  tone: InsightTone
  icon: LucideIcon
  title: string
  detail?: string
  priority: number
}

export interface InsightInput {
  monthKey: string
  today: string
  current: readonly Transaction[]
  previous: readonly Transaction[]
  categoryMap: Map<string, Category>
  budgets: readonly Budget[]
  commitments: readonly Commitment[]
  recurring: readonly Recurring[]
  recurringStates: Map<string, RecurringScheduleState>
  money: MoneyFormatter
}

const fmtPct = (n: number) => `${Math.round(Math.abs(n))}%`

export function generateInsights(input: InsightInput): Insight[] {
  const { monthKey, today, current, previous, categoryMap, budgets, commitments, money } = input
  const out: Insight[] = []
  const isCurrentMonth = today.startsWith(monthKey)
  const dayCut = isCurrentMonth ? Number(today.slice(8, 10)) : daysInMonthKey(monthKey)
  const daysInMonth = daysInMonthKey(monthKey)
  const daysLeft = isCurrentMonth ? daysInMonth - dayCut : 0
  const comparablePrev = isCurrentMonth ? untilDayOfMonth(previous, dayCut) : previous
  const periodLabel = isCurrentMonth && dayCut < daysInMonth ? 'this time last month' : 'last month'

  const cur = summarize(current)
  const prevComparable = summarize(comparablePrev)
  const prevFull = summarize(previous)
  const catName = (id: string) => (id === UNCATEGORIZED ? 'Uncategorized' : (categoryMap.get(id)?.name ?? 'Other'))

  // --- Overdue / missed commitments (most urgent) ---
  const overdue = commitments.filter((c) => c.flow === 'expense' && (c.state === 'overdue' || c.state === 'missed'))
  if (overdue.length) {
    out.push({
      id: 'overdue',
      tone: 'warning',
      icon: TriangleAlert,
      title: `${pluralize(overdue.length, 'payment is', 'payments are')} overdue`,
      detail: `${overdue
        .slice(0, 3)
        .map((c) => c.name)
        .join(', ')}${overdue.length > 3 ? '…' : ''} · ${money.format(sumBy(overdue, (c) => c.amount))} outstanding`,
      priority: 100,
    })
  }

  // --- Budgets ---
  if (budgets.length) {
    const byCat = totalsByCategory(current)
    const alerts: Insight[] = []
    for (const b of budgets) {
      const spent = b.categoryId ? (byCat.get(b.categoryId) ?? 0) : cur.expense
      const pct = (spent / b.amount) * 100
      const name = b.categoryId ? catName(b.categoryId) : 'overall'
      if (pct >= 100) {
        alerts.push({
          id: `budget-over-${b.id}`,
          tone: 'negative',
          icon: Target,
          title: b.categoryId ? `You've exceeded your ${name} budget` : `You've exceeded your monthly budget`,
          detail: `${money.format(spent - b.amount)} over the ${money.format(b.amount)} limit`,
          priority: 90 + Math.min(pct / 100, 5),
        })
      } else if (pct >= 80 && isCurrentMonth) {
        alerts.push({
          id: `budget-near-${b.id}`,
          tone: 'warning',
          icon: Target,
          title: `You've used ${fmtPct(pct)} of your ${b.categoryId ? name : 'monthly'} budget`,
          detail: `${money.format(b.amount - spent)} left for the next ${pluralize(daysLeft + 1, 'day')}`,
          priority: 80 + pct / 100,
        })
      }
    }
    out.push(...alerts.sort((a, b) => b.priority - a.priority).slice(0, 2))
  }

  // --- Upcoming commitments ---
  if (isCurrentMonth) {
    const end = monthEnd(monthKey)
    let upcoming = commitments.filter((c) => c.flow === 'expense' && c.dueDate >= today && c.dueDate <= end)
    let scope = 'this month'
    if (!upcoming.length) {
      upcoming = commitments.filter((c) => c.flow === 'expense' && c.dueDate >= today && c.daysUntil <= 30)
      scope = 'in the next 30 days'
    }
    if (upcoming.length) {
      out.push({
        id: 'upcoming',
        tone: 'info',
        icon: CalendarClock,
        title: `You have ${money.format(sumBy(upcoming, (c) => c.amount))} in upcoming commitments ${scope}`,
        detail: `${pluralize(upcoming.length, 'payment')} due, next: ${upcoming[0].name} on ${formatShortDate(upcoming[0].dueDate)}`,
        priority: 75,
      })
    }
  }

  // --- Overall spending change ---
  const spendChange = change(cur.expense, prevComparable.expense)
  if (spendChange !== null && Math.abs(spendChange) >= 5 && cur.expense > 0) {
    const up = spendChange > 0
    out.push({
      id: 'spend-change',
      tone: up ? 'negative' : 'positive',
      icon: up ? TrendingUp : TrendingDown,
      title: up
        ? `You've spent ${fmtPct(spendChange)} more than ${periodLabel}`
        : `You've spent ${fmtPct(spendChange)} less than ${periodLabel}`,
      detail: `${money.format(cur.expense)} vs ${money.format(prevComparable.expense)}`,
      priority: 70,
    })
  }

  // --- Category changes ---
  const curCats = totalsByCategory(current)
  const prevCats = totalsByCategory(comparablePrev)
  const threshold = Math.max(prevComparable.expense * 0.03, 1)
  const changes: { id: string; diff: number; pct: number; cur: number; prev: number }[] = []
  for (const id of new Set([...curCats.keys(), ...prevCats.keys()])) {
    const c = curCats.get(id) ?? 0
    const p = prevCats.get(id) ?? 0
    const pct = change(c, p)
    if (pct === null || Math.abs(pct) < 15 || Math.abs(c - p) < threshold) continue
    changes.push({ id, diff: c - p, pct, cur: c, prev: p })
  }
  changes.sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))
  for (const ch of changes.slice(0, 2)) {
    const up = ch.diff > 0
    out.push({
      id: `cat-change-${ch.id}`,
      tone: up ? 'negative' : 'positive',
      icon: up ? TrendingUp : TrendingDown,
      title: `You spent ${fmtPct(ch.pct)} ${up ? 'more' : 'less'} on ${catName(ch.id)} ${isCurrentMonth ? 'this month' : 'than the month before'}`,
      detail: `${money.format(ch.cur)} vs ${money.format(ch.prev)} ${periodLabel}`,
      priority: 66 + Math.min(Math.abs(ch.pct) / 100, 3),
    })
  }

  // --- Savings rate ---
  if (cur.savingsRate !== null && prevFull.savingsRate !== null && (!isCurrentMonth || cur.income >= prevFull.income * 0.6)) {
    const delta = cur.savingsRate - prevFull.savingsRate
    if (Math.abs(delta) >= 3) {
      const better = delta > 0
      out.push({
        id: 'savings-rate',
        tone: better ? 'positive' : 'negative',
        icon: PiggyBank,
        title: better
          ? `Your savings rate improved to ${Math.round(cur.savingsRate)}%`
          : `Your savings rate dropped to ${Math.round(cur.savingsRate)}%`,
        detail: `From ${Math.round(prevFull.savingsRate)}% last month`,
        priority: 65,
      })
    }
  }

  // --- Largest category ---
  if (cur.expense > 0) {
    const [topId, topAmount] = [...curCats.entries()].sort((a, b) => b[1] - a[1])[0]
    out.push({
      id: 'top-category',
      tone: 'neutral',
      icon: ChartPie,
      title: `Your largest spending category is ${catName(topId)}`,
      detail: `${money.format(topAmount)} · ${fmtPct((topAmount / cur.expense) * 100)} of spending`,
      priority: 60,
    })
  }

  // --- Month-end projection ---
  if (isCurrentMonth && dayCut >= 5 && dayCut < daysInMonth && cur.expense > 0) {
    const projected = (cur.expense / dayCut) * daysInMonth
    const overall = budgets.find((b) => b.categoryId === null)
    if (overall) {
      const over = projected - overall.amount
      out.push({
        id: 'projection',
        tone: over > 0 ? 'warning' : 'positive',
        icon: Gauge,
        title: over > 0 ? `At this pace you'll overshoot your budget` : `You're on track to stay within budget`,
        detail: `Projected ${money.format(projected)} vs ${money.format(overall.amount)} budget`,
        priority: over > 0 ? 78 : 50,
      })
    } else if (prevFull.expense > 0) {
      out.push({
        id: 'projection',
        tone: 'neutral',
        icon: Gauge,
        title: `At this pace you'll spend about ${money.format(projected)} this month`,
        detail: `Last month you spent ${money.format(prevFull.expense)}`,
        priority: 45,
      })
    }
  }

  // --- Subscriptions ---
  const subsCategoryIds = new Set(
    [...categoryMap.values()].filter((c) => c.systemKey === 'subscriptions').map((c) => c.id),
  )
  const subs = input.recurring.filter(
    (r) =>
      r.kind === 'expense' &&
      r.categoryId &&
      subsCategoryIds.has(r.categoryId) &&
      input.recurringStates.get(r.id)?.lifecycle === 'active',
  )
  if (subs.length) {
    const monthly = sumBy(subs, monthlyEquivalent)
    out.push({
      id: 'subscriptions',
      tone: 'neutral',
      icon: Repeat,
      title: `Your subscriptions account for ${money.format(monthly)} per month`,
      detail: `${money.format(monthly * 12)} a year across ${pluralize(subs.length, 'subscription')}`,
      priority: 42,
    })
  }

  // --- Weekend vs weekday ---
  const expenses = current.filter((t) => t.type === 'expense')
  if (expenses.length >= 8) {
    let weekend = 0
    let weekday = 0
    for (const t of expenses) {
      if (weekdayIndex(t.date) >= 5) weekend += t.amount
      else weekday += t.amount
    }
    const weekendDays = Math.max(1, Math.round((dayCut * 2) / 7))
    const weekdayDays = Math.max(1, dayCut - weekendDays)
    const ratio = weekend / weekendDays / (weekday / weekdayDays || 1)
    if (ratio >= 1.4 && weekend >= cur.expense * 0.1) {
      out.push({
        id: 'weekend',
        tone: 'neutral',
        icon: CalendarCheck,
        title: `You spend ${ratio.toFixed(1)}× more per day on weekends`,
        detail: `${money.format(weekend)} spent on weekends this month`,
        priority: 34,
      })
    }
  }

  // --- Biggest single expense ---
  const biggest = expenses.reduce<Transaction | null>((b, t) => (!b || t.amount > b.amount ? t : b), null)
  if (biggest && cur.expense > 0 && biggest.amount >= cur.expense * 0.15) {
    out.push({
      id: 'biggest',
      tone: 'neutral',
      icon: Receipt,
      title: `Your biggest expense was ${biggest.title}`,
      detail: `${money.format(biggest.amount)} on ${formatShortDate(biggest.date)} · ${fmtPct((biggest.amount / cur.expense) * 100)} of the month`,
      priority: 30,
    })
  }

  // --- No-spend days ---
  if (dayCut >= 7) {
    const spendDays = new Set(expenses.map((t) => t.date.slice(0, 10)))
    const noSpend = dayCut - spendDays.size
    if (noSpend >= 3) {
      out.push({
        id: 'no-spend',
        tone: 'positive',
        icon: Sparkles,
        title: `${pluralize(noSpend, 'no-spend day')} ${isCurrentMonth ? 'so far' : 'this month'}`,
        detail: 'Days without a single expense',
        priority: 22,
      })
    }
  }

  // --- Net position ---
  if (cur.income > 0 && cur.net < 0) {
    out.push({
      id: 'net-negative',
      tone: 'negative',
      icon: Wallet,
      title: `You've spent ${money.format(-cur.net)} more than you earned`,
      detail: `Income ${money.format(cur.income)} · Expenses ${money.format(cur.expense)}`,
      priority: 85,
    })
  }

  return out.sort((a, b) => b.priority - a.priority)
}
