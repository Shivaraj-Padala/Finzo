import * as React from 'react'
import { useSelector } from '@tanstack/react-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { submitHandler, useAppForm } from '@/components/form/form'
import { emptyToNull, optionalAmountString } from '@/components/form/validators'
import { ACCOUNT_TYPE_ICONS, ACCOUNT_TYPE_LABELS } from '@/components/shared/icons'
import { Sheet, SheetBody, SheetContent, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { ACCOUNT_TYPES, COLOR_KEYS, type Account, type AccountType, type ColorKey } from '@/db/schema'
import { useRefData } from '@/features/data/ref-data'
import { ColorPicker } from '@/components/shared/color-picker'
import { amountToInput, parseAmount } from '@/lib/utils'
import { saveAccount } from './api'

const dayString = z.string().refine((v) => v === '' || (Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= 31), 'Day 1–31')

const schema = z
  .object({
    type: z.enum(ACCOUNT_TYPES),
    name: z.string().trim().min(1, 'Name this account').max(40),
    institution: z.string().max(60),
    lastFour: z.string().refine((v) => v === '' || /^\d{4}$/.test(v), 'Enter exactly 4 digits'),
    balance: optionalAmountString,
    creditLimit: optionalAmountString,
    statementDay: dayString,
    dueDay: dayString,
    linkedAccountId: z.string(),
    color: z.enum(COLOR_KEYS),
    notes: z.string().max(300),
  })
  .superRefine((v, ctx) => {
    if (v.type === 'credit_card' && (v.statementDay === '') !== (v.dueDay === '')) {
      ctx.addIssue({ code: 'custom', path: [v.statementDay === '' ? 'statementDay' : 'dueDay'], message: 'Set both days to track bills' })
    }
  })

type Values = z.input<typeof schema>

const DEFAULT_COLOR: Record<AccountType, ColorKey> = {
  savings: 'indigo',
  current: 'blue',
  cash: 'emerald',
  credit_card: 'violet',
  debit_card: 'sky',
  upi: 'teal',
}

export function useAccountEditor() {
  const [state, setState] = React.useState<{ open: boolean; account?: Account; type?: AccountType; key: number }>({ open: false, key: 0 })
  const open = (account?: Account, type?: AccountType) => setState((s) => ({ open: true, account, type, key: s.key + 1 }))
  const element = (
    <Sheet open={state.open} onOpenChange={(o) => setState((s) => ({ ...s, open: o }))}>
      <SheetContent aria-describedby={undefined}>
        <AccountForm key={state.key} account={state.account} initialType={state.type} onDone={() => setState((s) => ({ ...s, open: false }))} />
      </SheetContent>
    </Sheet>
  )
  return { open, element }
}

function AccountForm({ account, initialType, onDone }: { account?: Account; initialType?: AccountType; onDone: () => void }) {
  const { accounts } = useRefData()
  const type0 = account?.type ?? initialType ?? 'savings'
  const form = useAppForm({
    defaultValues: {
      type: type0,
      name: account?.name ?? '',
      institution: account?.institution ?? '',
      lastFour: account?.lastFour ?? '',
      balance: account ? amountToInput(account.type === 'credit_card' ? -account.openingBalance : account.openingBalance) : '',
      creditLimit: amountToInput(account?.creditLimit),
      statementDay: account?.statementDay ? String(account.statementDay) : '',
      dueDay: account?.dueDay ? String(account.dueDay) : '',
      linkedAccountId: account?.linkedAccountId ?? '',
      color: account?.color ?? DEFAULT_COLOR[type0],
      notes: account?.notes ?? '',
    } satisfies Values as Values,
    validators: { onChange: schema },
    onSubmit: async ({ value }) => {
      const isCard = value.type === 'credit_card'
      const linkable = value.type === 'debit_card' || value.type === 'upi'
      const balance = value.balance.trim() ? parseAmount(value.balance) : 0
      await saveAccount(
        {
          type: value.type,
          name: value.name.trim(),
          institution: value.institution.trim(),
          lastFour: value.lastFour,
          openingBalance: isCard ? -balance : linkable && value.linkedAccountId ? 0 : balance,
          creditLimit: isCard && value.creditLimit.trim() ? parseAmount(value.creditLimit) : null,
          statementDay: isCard && value.statementDay ? Number(value.statementDay) : null,
          dueDay: isCard && value.dueDay ? Number(value.dueDay) : null,
          linkedAccountId: linkable ? emptyToNull(value.linkedAccountId) : null,
          color: value.color,
          notes: value.notes.trim(),
        },
        account,
      )
      toast.success(account ? 'Account updated' : 'Account added')
      onDone()
    },
  })

  const type = useSelector(form.store, (s) => s.values.type)
  const linked = useSelector(form.store, (s) => s.values.linkedAccountId)
  const isCard = type === 'credit_card'
  const linkable = type === 'debit_card' || type === 'upi'
  const bankAccounts = accounts.filter((a) => (a.type === 'savings' || a.type === 'current') && !a.archived && a.id !== account?.id)

  return (
    <form onSubmit={submitHandler(form)} className="flex min-h-0 flex-1 flex-col" noValidate>
      <SheetHeader>
        <SheetTitle>{account ? 'Edit account' : 'Add account or card'}</SheetTitle>
      </SheetHeader>
      <SheetBody className="grid gap-4">
        <form.AppField
          name="type"
          listeners={{
            onChange: ({ value }) => {
              if (!account) form.setFieldValue('color', DEFAULT_COLOR[value])
            },
          }}
        >
          {(field) => (
            <field.SelectField
              label="Type"
              options={ACCOUNT_TYPES.map((t) => {
                const Icon = ACCOUNT_TYPE_ICONS[t]
                return { value: t, label: ACCOUNT_TYPE_LABELS[t], icon: <Icon className="size-4 text-muted-foreground" /> }
              })}
            />
          )}
        </form.AppField>
        <form.AppField name="name">
          {(field) => (
            <field.TextField
              label="Name"
              autoFocus={!account}
              placeholder={isCard ? 'e.g. Travel Rewards Card' : type === 'upi' ? 'e.g. GPay / PhonePe' : type === 'cash' ? 'e.g. Wallet' : 'e.g. Salary Account'}
            />
          )}
        </form.AppField>
        {type !== 'cash' && (
          <div className="grid grid-cols-[1fr_8rem] gap-3">
            <form.AppField name="institution">{(field) => <field.TextField label="Bank / provider" placeholder="Optional" />}</form.AppField>
            {type !== 'upi' && (
              <form.AppField name="lastFour">
                {(field) => <field.TextField label="Last 4 digits" inputMode="numeric" maxLength={4} placeholder="1234" />}
              </form.AppField>
            )}
          </div>
        )}
        {linkable && (
          <form.AppField name="linkedAccountId">
            {(field) => (
              <field.SelectField
                label="Linked bank account"
                description="Spending on this card/handle reduces the linked account's balance"
                options={bankAccounts.map((a) => ({ value: a.id, label: a.name }))}
                noneLabel="Not linked (track separately)"
              />
            )}
          </form.AppField>
        )}
        {(!linkable || !linked) && (
          <form.AppField name="balance">
            {(field) => (
              <field.AmountField
                label={isCard ? 'Current outstanding' : account ? 'Opening balance' : 'Current balance'}
                description={
                  isCard
                    ? 'What you owe on the card right now (0 if fully paid)'
                    : account
                      ? 'Balance before your first recorded transaction'
                      : 'Transactions you add from now on will update it'
                }
              />
            )}
          </form.AppField>
        )}
        {isCard && (
          <>
            <form.AppField name="creditLimit">{(field) => <field.AmountField label="Credit limit" placeholder="Optional" />}</form.AppField>
            <div className="grid grid-cols-2 gap-3">
              <form.AppField name="statementDay">
                {(field) => <field.IntegerField label="Statement day" placeholder="e.g. 15" description="Billing cycle closes" />}
              </form.AppField>
              <form.AppField name="dueDay">{(field) => <field.IntegerField label="Payment due day" placeholder="e.g. 5" description="Bill due each month" />}</form.AppField>
            </div>
          </>
        )}
        <form.Field name="color">{(field) => <ColorPicker value={field.state.value} onChange={(c) => field.handleChange(c)} />}</form.Field>
        <form.AppField name="notes">{(field) => <field.TextareaField label="Notes" rows={2} placeholder="Optional" />}</form.AppField>
      </SheetBody>
      <SheetFooter>
        <form.AppForm>
          <form.SubmitButton size="lg">{account ? 'Save changes' : 'Add'}</form.SubmitButton>
        </form.AppForm>
      </SheetFooter>
    </form>
  )
}
