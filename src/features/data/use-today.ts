import * as React from 'react'
import { todayISO } from '@/lib/dates'

/**
 * Today's ISO date that stays correct for a long-lived PWA session:
 * refreshes when the app regains focus and at local midnight.
 */
export function useToday(): string {
  const [today, setToday] = React.useState(todayISO)

  React.useEffect(() => {
    const refresh = () => setToday(todayISO())
    const now = new Date()
    const msToMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime() + 500
    const timer = window.setTimeout(refresh, msToMidnight)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [today])

  return today
}
