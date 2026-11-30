import { round2 } from './utils'

export const CURRENCIES = [
  { code: 'INR', locale: 'en-IN', label: 'Indian Rupee' },
  { code: 'USD', locale: 'en-US', label: 'US Dollar' },
  { code: 'EUR', locale: 'en-IE', label: 'Euro' },
  { code: 'GBP', locale: 'en-GB', label: 'British Pound' },
  { code: 'AED', locale: 'en-AE', label: 'UAE Dirham' },
  { code: 'SGD', locale: 'en-SG', label: 'Singapore Dollar' },
  { code: 'AUD', locale: 'en-AU', label: 'Australian Dollar' },
  { code: 'CAD', locale: 'en-CA', label: 'Canadian Dollar' },
  { code: 'JPY', locale: 'ja-JP', label: 'Japanese Yen' },
] as const

export type CurrencyCode = (typeof CURRENCIES)[number]['code']

export interface MoneyFormatter {
  currency: string
  locale: string
  symbol: string
  /** ₹1,250 or ₹1,250.50 — decimals only when present. */
  format: (n: number) => string
  /** +₹1,250 / −₹1,250 */
  signed: (n: number) => string
  /** ₹1.2L, $12K */
  compact: (n: number) => string
  /** Plain grouped number without symbol: 1,25,000 */
  number: (n: number) => string
}

const FALLBACK_CURRENCY = 'INR'

export function createMoneyFormatter(currency: string): MoneyFormatter {
  // A malformed code would make Intl throw on every render; never let stored settings take the app down.
  try {
    new Intl.NumberFormat('en', { style: 'currency', currency })
  } catch {
    if (currency !== FALLBACK_CURRENCY) return createMoneyFormatter(FALLBACK_CURRENCY)
  }
  const locale = CURRENCIES.find((c) => c.code === currency)?.locale ?? 'en-IN'
  const whole = new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: 0 })
  const fractional = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  const compactFmt = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    notation: 'compact',
    maximumFractionDigits: 1,
  })
  const plain = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
  const symbol = whole.formatToParts(0).find((p) => p.type === 'currency')?.value ?? currency

  const format = (n: number) => {
    const v = round2(n)
    const abs = Math.abs(v)
    const out = Number.isInteger(abs) ? whole.format(abs) : fractional.format(abs)
    return v < 0 ? `−${out}` : out
  }

  return {
    currency,
    locale,
    symbol,
    format,
    signed: (n) => (n > 0 ? `+${format(n)}` : n < 0 ? format(n) : format(0)),
    compact: (n) => {
      const abs = Math.abs(n)
      const out = abs < 1000 ? whole.format(Math.round(abs)) : compactFmt.format(abs)
      return n < 0 ? `−${out}` : out
    },
    number: (n) => plain.format(n),
  }
}
