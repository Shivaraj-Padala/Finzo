import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** RFC4122 v4 id. Falls back to getRandomValues on insecure origins (e.g. LAN testing over http). */
export function uid(): string {
  if (typeof crypto.randomUUID === 'function') {
    try {
      return crypto.randomUUID()
    } catch {
      // fall through
    }
  }
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

export function sumBy<T>(items: readonly T[], fn: (item: T) => number): number {
  let total = 0
  for (const item of items) total += fn(item)
  return round2(total)
}

export function groupBy<T, K extends string>(items: readonly T[], key: (item: T) => K): Map<K, T[]> {
  const map = new Map<K, T[]>()
  for (const item of items) {
    const k = key(item)
    const list = map.get(k)
    if (list) list.push(item)
    else map.set(k, [item])
  }
  return map
}

export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

/** Percentage of part over whole, 0 when whole is not positive. */
export const percent = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : 0)

/** Relative change from previous to current, null when there's no baseline. */
export function change(current: number, previous: number): number | null {
  if (previous <= 0) return null
  return ((current - previous) / previous) * 100
}

/** Parses user-entered amounts like "1,250.50" → 1250.5; returns NaN if invalid. */
export function parseAmount(input: string): number {
  const cleaned = input.replace(/[,\s]/g, '')
  if (!/^\d*\.?\d*$/.test(cleaned) || cleaned === '' || cleaned === '.') return Number.NaN
  return round2(Number.parseFloat(cleaned))
}

/** Formats a number for an editable amount input (no grouping). */
export function amountToInput(n: number | null | undefined): string {
  if (n == null || Number.isNaN(n)) return ''
  return String(round2(n))
}

export function pluralize(count: number, singular: string, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`
}

export function downloadFile(filename: string, content: string, type = 'application/json') {
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
