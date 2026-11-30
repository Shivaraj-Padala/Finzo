import * as React from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '@/db/db'
import { DEFAULT_SETTINGS, type Account, type Category, type PaymentMethod, type Settings } from '@/db/schema'
import { createMoneyFormatter, type MoneyFormatter } from '@/lib/money'
import { AppSplash } from '@/app/splash'

/** Small, frequently-read reference data, loaded once and kept live. */
export interface RefData {
  categories: Category[]
  categoryMap: Map<string, Category>
  accounts: Account[]
  accountMap: Map<string, Account>
  paymentMethods: PaymentMethod[]
  paymentMethodMap: Map<string, PaymentMethod>
  settings: Settings
  money: MoneyFormatter
}

const RefDataContext = React.createContext<RefData | null>(null)

export function RefDataProvider({ children }: { children: React.ReactNode }) {
  const raw = useLiveQuery(async () => {
    const [categories, accounts, paymentMethods, settings] = await Promise.all([
      db.categories.orderBy('order').toArray(),
      db.accounts.toArray(),
      db.paymentMethods.orderBy('order').toArray(),
      db.settings.get('app'),
    ])
    return { categories, accounts, paymentMethods, settings: settings ?? DEFAULT_SETTINGS }
  }, [])

  const value = React.useMemo<RefData | null>(() => {
    if (!raw) return null
    return {
      ...raw,
      accounts: [...raw.accounts].sort((a, b) => a.createdAt - b.createdAt),
      categoryMap: new Map(raw.categories.map((c) => [c.id, c])),
      accountMap: new Map(raw.accounts.map((a) => [a.id, a])),
      paymentMethodMap: new Map(raw.paymentMethods.map((p) => [p.id, p])),
      money: createMoneyFormatter(raw.settings.currency),
    }
  }, [raw])

  if (!value) return <AppSplash />
  return <RefDataContext value={value}>{children}</RefDataContext>
}

export function useRefData(): RefData {
  const ctx = React.use(RefDataContext)
  if (!ctx) throw new Error('useRefData must be used within RefDataProvider')
  return ctx
}

export const useMoney = () => useRefData().money
