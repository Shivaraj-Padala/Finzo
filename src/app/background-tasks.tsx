import * as React from 'react'
import { useRefData } from '@/features/data/ref-data'
import { remindersDue, isAttention } from '@/features/plans/commitments'
import { usePlans } from '@/features/plans/use-plans'
import { useTransactionSheet } from '@/features/transactions/transaction-sheet'
import { formatDueIn } from '@/lib/dates'

/** Opens the add sheet when launched from a manifest shortcut (/?add=expense). */
export function LaunchActions() {
  const { openTransaction } = useTransactionSheet()
  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const add = params.get('add')
    if (add === 'expense' || add === 'income' || add === 'transfer') {
      openTransaction({ type: add })
      params.delete('add')
      const qs = params.toString()
      window.history.replaceState(window.history.state, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`)
    }
  }, [openTransaction])
  return null
}

const NOTIFIED_KEY = 'finzo-last-reminder'
const ICON_BASE = import.meta.env.BASE_URL

/**
 * Local (on-device) reminders: when enabled and permitted, shows one summary notification per day
 * for payments in their reminder window or overdue. No server, no push.
 */
export function ReminderNotifier() {
  const { settings } = useRefData()
  if (!settings.remindersEnabled) return null
  return <ReminderNotifierInner />
}

function ReminderNotifierInner() {
  const plans = usePlans(14)
  const { money } = useRefData()

  React.useEffect(() => {
    if (!plans || !('Notification' in window) || Notification.permission !== 'granted') return
    if (localStorage.getItem(NOTIFIED_KEY) === plans.today) return
    const due = [
      ...plans.commitments.filter(isAttention),
      ...remindersDue(plans.commitments).filter((c) => !isAttention(c)),
    ].filter((c) => c.flow === 'expense')
    if (!due.length) return
    localStorage.setItem(NOTIFIED_KEY, plans.today)
    const body = due
      .slice(0, 4)
      .map((c) => `${c.name} · ${money.format(c.amount)} · ${formatDueIn(c.dueDate, plans.today)}`)
      .join('\n')
    const title = due.length === 1 ? '1 payment needs attention' : `${due.length} payments need attention`
    void navigator.serviceWorker?.ready
      .then((reg) => reg.showNotification(title, { body, icon: `${ICON_BASE}pwa-192x192.png`, badge: `${ICON_BASE}pwa-64x64.png`, tag: 'finzo-reminders' }))
      .catch(() => {
        new Notification(title, { body, icon: `${ICON_BASE}pwa-192x192.png` })
      })
  }, [plans, money])

  return null
}
