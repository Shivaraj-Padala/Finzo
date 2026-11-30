import type { SelectOption } from '@/components/form/form'
import type { Account, PaymentMethod } from '@/db/schema'
import { ACCOUNT_TYPE_ICONS, PAYMENT_METHOD_ICONS } from './icons'

export const accountLabel = (a: Account) => (a.lastFour ? `${a.name} ••${a.lastFour}` : a.name)

type KeepIds = ReadonlyArray<string | null | undefined>

/** Active accounts for pickers. `keep` retains archived ones that are already selected, so they don't render blank. */
export function accountOptions(accounts: readonly Account[], keep: KeepIds = []): SelectOption[] {
  return accounts
    .filter((a) => !a.archived || keep.includes(a.id))
    .map((a) => {
      const Icon = ACCOUNT_TYPE_ICONS[a.type]
      return { value: a.id, label: accountLabel(a), icon: <Icon className="size-4 text-muted-foreground" /> }
    })
}

/** Active payment methods for pickers (see `accountOptions` for `keep`). */
export function methodOptions(methods: readonly PaymentMethod[], keep: KeepIds = []): SelectOption[] {
  return methods
    .filter((m) => !m.archived || keep.includes(m.id))
    .map((m) => {
      const Icon = PAYMENT_METHOD_ICONS[m.kind]
      return { value: m.id, label: m.name, icon: <Icon className="size-4 text-muted-foreground" /> }
    })
}
