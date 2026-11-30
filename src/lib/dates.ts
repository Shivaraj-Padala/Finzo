/**
 * Date helpers that work on local calendar strings:
 *  - ISO date:      'YYYY-MM-DD'
 *  - ISO date-time: 'YYYY-MM-DDTHH:mm'
 *  - Month key:     'YYYY-MM'
 * Strings sort lexicographically in chronological order, which keeps IndexedDB range queries simple.
 */

const pad = (n: number) => String(n).padStart(2, '0')

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function toISODateTime(d: Date): string {
  return `${toISODate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function parseDate(s: string): Date {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number)
  const date = new Date(y, (m || 1) - 1, d || 1)
  if (s.length >= 16) {
    const [hh, mm] = s.slice(11, 16).split(':').map(Number)
    date.setHours(hh || 0, mm || 0, 0, 0)
  }
  return date
}

export const todayISO = () => toISODate(new Date())
export const nowISODateTime = () => toISODateTime(new Date())
export const currentMonthKey = () => todayISO().slice(0, 7)

export const daysInMonth = (year: number, month0: number) => new Date(year, month0 + 1, 0).getDate()

export function addDays(s: string, n: number): string {
  const d = parseDate(s)
  d.setDate(d.getDate() + n)
  return toISODate(d)
}

/**
 * Adds months, clamping to the end of shorter months. Pass `anchorDay` to avoid drift when stepping
 * repeatedly (e.g. a schedule on the 31st yields Jan 31 → Feb 28 → Mar 31).
 */
export function addMonths(s: string, n: number, anchorDay?: number): string {
  const d = parseDate(s)
  const day = anchorDay ?? d.getDate()
  const total = d.getFullYear() * 12 + d.getMonth() + n
  const y = Math.floor(total / 12)
  const m = total - y * 12
  return toISODate(new Date(y, m, Math.min(day, daysInMonth(y, m))))
}

/** Whole days from b to a (a - b). Uses UTC to stay immune to DST shifts. */
export function diffDays(a: string, b: string): number {
  const [ay, am, ad] = a.slice(0, 10).split('-').map(Number)
  const [by, bm, bd] = b.slice(0, 10).split('-').map(Number)
  return Math.round((Date.UTC(ay, am - 1, ad) - Date.UTC(by, bm - 1, bd)) / 86_400_000)
}

export function monthsBetween(a: string, b: string): number {
  const [ay, am] = a.split('-').map(Number)
  const [by, bm] = b.split('-').map(Number)
  return (ay - by) * 12 + (am - bm)
}

export const monthKeyOf = (s: string) => s.slice(0, 7)

export function addMonthKey(key: string, n: number): string {
  const [y, m] = key.split('-').map(Number)
  const total = y * 12 + (m - 1) + n
  const ny = Math.floor(total / 12)
  return `${ny}-${pad(total - ny * 12 + 1)}`
}

export function monthStart(key: string): string {
  return `${key}-01`
}

export function monthEnd(key: string): string {
  const [y, m] = key.split('-').map(Number)
  return `${key}-${pad(daysInMonth(y, m - 1))}`
}

export function daysInMonthKey(key: string): number {
  const [y, m] = key.split('-').map(Number)
  return daysInMonth(y, m - 1)
}

/** Inclusive lower / exclusive upper bounds suitable for comparing against date or date-time strings. */
export function monthBounds(key: string): { from: string; to: string } {
  return { from: monthStart(key), to: monthStart(addMonthKey(key, 1)) }
}

/** Upper bound (exclusive) for a date-time comparison that should include the whole of `isoDate`. */
export const endOfDayBound = (isoDate: string) => addDays(isoDate, 1)

/** Monday-based week start. */
export function startOfWeek(s: string): string {
  const d = parseDate(s)
  const dow = (d.getDay() + 6) % 7
  return addDays(toISODate(d), -dow)
}

export function lastDayWithDom(dom: number, onOrBefore: string): string {
  // Most recent date (<= onOrBefore) whose day-of-month equals `dom` (clamped for short months).
  const d = parseDate(onOrBefore)
  const y = d.getFullYear()
  const m = d.getMonth()
  const thisMonth = toISODate(new Date(y, m, Math.min(dom, daysInMonth(y, m))))
  if (thisMonth <= onOrBefore) return thisMonth
  const py = m === 0 ? y - 1 : y
  const pm = m === 0 ? 11 : m - 1
  return toISODate(new Date(py, pm, Math.min(dom, daysInMonth(py, pm))))
}

export function nextDayWithDom(dom: number, after: string): string {
  // First date strictly after `after` whose day-of-month equals `dom` (clamped).
  const d = parseDate(after)
  for (let i = 0; i < 2; i++) {
    const y = d.getFullYear()
    const m = d.getMonth() + i
    const yy = y + Math.floor(m / 12)
    const mm = ((m % 12) + 12) % 12
    const candidate = toISODate(new Date(yy, mm, Math.min(dom, daysInMonth(yy, mm))))
    if (candidate > after) return candidate
  }
  return addMonths(after, 1, dom)
}

// ---------- formatting ----------

const fmtCache = new Map<string, Intl.DateTimeFormat>()
function dtf(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = JSON.stringify(options)
  let f = fmtCache.get(key)
  if (!f) {
    f = new Intl.DateTimeFormat(undefined, options)
    fmtCache.set(key, f)
  }
  return f
}

export function formatDate(s: string, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) {
  return dtf(options).format(parseDate(s))
}

export function formatShortDate(s: string) {
  const sameYear = s.slice(0, 4) === todayISO().slice(0, 4)
  return formatDate(s, sameYear ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' })
}

export function formatTime(s: string) {
  if (s.length < 16) return ''
  return dtf({ hour: 'numeric', minute: '2-digit' }).format(parseDate(s))
}

export function formatMonth(key: string, style: 'long' | 'short' = 'long', withYear = true) {
  return dtf(withYear ? { month: style, year: 'numeric' } : { month: style }).format(parseDate(`${key}-01`))
}

export function formatWeekday(s: string, style: 'long' | 'short' = 'short') {
  return dtf({ weekday: style }).format(parseDate(s))
}

/** "Today", "Yesterday", "Tomorrow", or a short date. */
export function formatRelativeDay(s: string, today = todayISO()): string {
  const d = diffDays(s.slice(0, 10), today)
  if (d === 0) return 'Today'
  if (d === -1) return 'Yesterday'
  if (d === 1) return 'Tomorrow'
  if (d > 1 && d < 7) return formatWeekday(s, 'long')
  return formatShortDate(s)
}

/** Human description of how far a due date is: "in 3 days", "due today", "5 days overdue". */
export function formatDueIn(dueDate: string, today = todayISO()): string {
  const d = diffDays(dueDate, today)
  if (d === 0) return 'Due today'
  if (d === 1) return 'Due tomorrow'
  if (d > 1) return `In ${d} days`
  if (d === -1) return '1 day overdue'
  return `${-d} days overdue`
}

export function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd']
  const v = n % 100
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`
}

export function greeting(date = new Date()): string {
  const h = date.getHours()
  if (h < 5) return 'Good night'
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}
