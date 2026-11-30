import * as React from 'react'
import { CircleSlash, CircleX } from 'lucide-react'
import { toast } from 'sonner'
import { z } from 'zod'
import { submitHandler, useAppForm } from '@/components/form/form'
import { amountString, dateString } from '@/components/form/validators'
import { ACCOUNT_TYPE_ICONS, PAYMENT_METHOD_ICONS } from '@/components/shared/icons'
import { Button } from '@/components/ui/button'
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useRefData } from '@/features/data/ref-data'
import { useTransactionSheet } from '@/features/transactions/transaction-sheet'
import { formatDate, formatDueIn, todayISO } from '@/lib/dates'
import { amountToInput, parseAmount } from '@/lib/utils'
import { markCommitmentMissed, revertOccurrence, settleCommitment, skipCommitment } from './api'
import type { Commitment } from './commitments'

interface PaymentSheetContextValue {
  /** Opens the right flow to settle a commitment (card bills open a transfer). */
  settle: (c: Commitment) => void
  skip: (c: Commitment) => Promise<void>
  markMissed: (c: Commitment) => Promise<void>
}

const PaymentSheetContext = React.createContext<PaymentSheetContextValue | null>(null)

export function PaymentSheetProvider({ children }: { children: React.ReactNode }) {
  const { openTransaction } = useTransactionSheet()
  const [state, setState] = React.useState<{ open: boolean; commitment: Commitment | null; key: number }>({
    open: false,
    commitment: null,
    key: 0,
  })

  const skip = React.useCallback(async (c: Commitment) => {
    const id = await skipCommitment(c)
    toast(`Skipped ${c.name} for ${formatDate(c.dueDate, { day: 'numeric', month: 'short' })}`, {
      action: { label: 'Undo', onClick: () => void revertOccurrence(id) },
    })
  }, [])

  const markMissed = React.useCallback(async (c: Commitment) => {
    const id = await markCommitmentMissed(c)
    toast(`Marked as missed — it stays outstanding until paid`, {
      action: { label: 'Undo', onClick: () => void revertOccurrence(id) },
    })
  }, [])

  const settle = React.useCallback(
    (c: Commitment) => {
      if (c.source === 'card') {
        openTransaction({
          type: 'transfer',
          preset: { toAccountId: c.sourceId, amount: c.amount, title: `${c.name.replace(/ bill$/, '')} bill payment` },
        })
        return
      }
      setState((s) => ({ open: true, commitment: c, key: s.key + 1 }))
    },
    [openTransaction],
  )

  return (
    <PaymentSheetContext value={{ settle, skip, markMissed }}>
      {children}
      <Sheet open={state.open} onOpenChange={(open) => setState((s) => ({ ...s, open }))}>
        <SheetContent>
          {state.commitment && (
            <SettleForm
              key={state.key}
              commitment={state.commitment}
              onDone={() => setState((s) => ({ ...s, open: false }))}
              onSkip={skip}
              onMissed={markMissed}
            />
          )}
        </SheetContent>
      </Sheet>
    </PaymentSheetContext>
  )
}

export function usePaymentActions() {
  const ctx = React.use(PaymentSheetContext)
  if (!ctx) throw new Error('usePaymentActions must be used within PaymentSheetProvider')
  return ctx
}

const settleSchema = z.object({
  amount: amountString(),
  paidDate: dateString,
  accountId: z.string(),
  paymentMethodId: z.string(),
  notes: z.string().max(500),
})

function SettleForm({
  commitment: c,
  onDone,
  onSkip,
  onMissed,
}: {
  commitment: Commitment
  onDone: () => void
  onSkip: (c: Commitment) => Promise<void>
  onMissed: (c: Commitment) => Promise<void>
}) {
  const { accounts, paymentMethods, money } = useRefData()
  const isIncome = c.flow === 'income'
  const today = todayISO()

  const form = useAppForm({
    defaultValues: {
      amount: c.isVariable && isIncome ? '' : amountToInput(c.amount),
      paidDate: c.dueDate > today ? today : c.state === 'overdue' || c.state === 'missed' ? today : c.dueDate,
      accountId: c.accountId ?? '',
      paymentMethodId: c.paymentMethodId ?? (isIncome ? 'pm-bank' : ''),
      notes: '',
    },
    validators: { onChange: settleSchema },
    onSubmit: async ({ value }) => {
      await settleCommitment(c, {
        amount: parseAmount(value.amount),
        paidDate: value.paidDate,
        accountId: value.accountId || null,
        paymentMethodId: value.paymentMethodId || null,
        notes: value.notes.trim(),
      })
      toast.success(isIncome ? `Recorded ${c.name} as received` : `Recorded ${c.name} as paid`)
      onDone()
    },
  })

  const accountOptions = accounts
    .filter((a) => !a.archived)
    .map((a) => {
      const Icon = ACCOUNT_TYPE_ICONS[a.type]
      return { value: a.id, label: a.lastFour ? `${a.name} ••${a.lastFour}` : a.name, icon: <Icon className="size-4 text-muted-foreground" /> }
    })
  const methodOptions = paymentMethods
    .filter((m) => !m.archived)
    .map((m) => {
      const Icon = PAYMENT_METHOD_ICONS[m.kind]
      return { value: m.id, label: m.name, icon: <Icon className="size-4 text-muted-foreground" /> }
    })

  return (
    <form onSubmit={submitHandler(form)} className="flex min-h-0 flex-1 flex-col" noValidate>
      <SheetHeader>
        <SheetTitle>{isIncome ? 'Confirm income received' : 'Confirm payment'}</SheetTitle>
        <SheetDescription>
          {c.name} · {c.detail} · due {formatDate(c.dueDate)} ({formatDueIn(c.dueDate).toLowerCase()})
        </SheetDescription>
      </SheetHeader>
      <SheetBody className="grid gap-4 pt-1">
        <div className="rounded-2xl bg-surface/70 p-4 text-center">
          <p className="text-[13px] text-muted-foreground">{c.isVariable ? 'Estimated amount' : 'Scheduled amount'}</p>
          <p className="mt-0.5 text-2xl font-semibold tabular-nums">{money.format(c.amount)}</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <form.AppField name="amount">
            {(field) => <field.AmountField label={isIncome ? 'Amount received' : 'Amount paid'} autoFocus={c.isVariable} />}
          </form.AppField>
          <form.AppField name="paidDate">
            {(field) => <field.DateField label={isIncome ? 'Received on' : 'Paid on'} max={today} />}
          </form.AppField>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <form.AppField name="accountId">
            {(field) => <field.SelectField label="Account" options={accountOptions} noneLabel="No account" />}
          </form.AppField>
          <form.AppField name="paymentMethodId">
            {(field) => <field.SelectField label="Method" options={methodOptions} noneLabel="Not set" />}
          </form.AppField>
        </div>
        <form.AppField name="notes">
          {(field) => <field.TextField label="Note" placeholder="Optional" />}
        </form.AppField>
        {!isIncome && (
          <div className="grid grid-cols-2 gap-2">
            {c.source === 'recurring' && (
              <Button
                variant="outline"
                onClick={() => {
                  void onSkip(c)
                  onDone()
                }}
              >
                <CircleSlash /> Skip this one
              </Button>
            )}
            {c.state !== 'missed' && c.state !== 'upcoming' && (
              <Button
                variant="destructive-soft"
                className={c.source === 'recurring' ? '' : 'col-span-2'}
                onClick={() => {
                  void onMissed(c)
                  onDone()
                }}
              >
                <CircleX /> Mark as missed
              </Button>
            )}
          </div>
        )}
        {isIncome && (
          <Button
            variant="outline"
            onClick={() => {
              void onSkip(c)
              onDone()
            }}
          >
            <CircleSlash /> Didn't receive this one
          </Button>
        )}
      </SheetBody>
      <SheetFooter>
        <form.AppForm>
          <form.SubmitButton size="lg" variant={isIncome ? 'income' : 'default'}>
            {isIncome ? 'Mark as received' : 'Mark as paid'}
          </form.SubmitButton>
        </form.AppForm>
      </SheetFooter>
    </form>
  )
}
