import * as React from 'react'
import { toast } from 'sonner'
import { z } from 'zod'
import { submitHandler, useAppForm } from '@/components/form/form'
import { amountString, dateString } from '@/components/form/validators'
import { accountOptions, methodOptions } from '@/components/shared/picker-options'
import { Button } from '@/components/ui/button'
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useRefData } from '@/features/data/ref-data'
import { useTransactionSheet } from '@/features/transactions/transaction-sheet'
import { formatDate, formatDueIn, todayISO } from '@/lib/dates'
import { runAction } from '@/lib/report-error'
import { amountToInput, parseAmount } from '@/lib/utils'
import { markCommitmentMissed, revertOccurrence, settleCommitment, skipCommitment } from './api'
import type { Commitment } from './commitments'

interface PaymentSheetContextValue {
  /** Opens the right flow to settle a commitment (card bills open a transfer). */
  settle: (c: Commitment) => void
  skip: (c: Commitment) => void
  markMissed: (c: Commitment) => void
}

const PaymentSheetContext = React.createContext<PaymentSheetContextValue | null>(null)

export function PaymentSheetProvider({ children }: { children: React.ReactNode }) {
  const { openTransaction } = useTransactionSheet()
  const [state, setState] = React.useState<{ open: boolean; commitment: Commitment | null; key: number }>({
    open: false,
    commitment: null,
    key: 0,
  })

  const skip = React.useCallback((c: Commitment) => {
    runAction(async () => {
      const id = await skipCommitment(c)
      toast(`Skipped ${c.name} for ${formatDate(c.dueDate, { day: 'numeric', month: 'short' })}`, {
        action: { label: 'Undo', onClick: () => runAction(() => revertOccurrence(id)) },
      })
    })
  }, [])

  const markMissed = React.useCallback((c: Commitment) => {
    runAction(async () => {
      const id = await markCommitmentMissed(c)
      toast(`Marked as missed — it stays outstanding until paid`, {
        action: { label: 'Undo', onClick: () => runAction(() => revertOccurrence(id)) },
      })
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
  onSkip: (c: Commitment) => void
  onMissed: (c: Commitment) => void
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

  const canSkip = c.source === 'recurring'
  const canMiss = !isIncome && c.state !== 'missed' && c.state !== 'upcoming'
  const scheduled = `${c.isVariable ? 'Estimated' : 'Scheduled'}: ${money.format(c.amount)}`

  return (
    <form onSubmit={submitHandler(form)} className="flex min-h-0 flex-1 flex-col" noValidate>
      <SheetHeader>
        <SheetTitle className="truncate">{c.name}</SheetTitle>
        <SheetDescription>
          {c.detail} · {isIncome ? 'expected' : 'due'} {formatDate(c.dueDate, { day: 'numeric', month: 'short' })} ({formatDueIn(c.dueDate).toLowerCase()})
        </SheetDescription>
      </SheetHeader>
      <SheetBody className="grid gap-4 pt-1">
        <div className="grid grid-cols-2 gap-3">
          <form.AppField name="amount">
            {(field) => (
              <field.AmountField label={isIncome ? 'Amount received' : 'Amount paid'} description={scheduled} autoFocus={c.isVariable} />
            )}
          </form.AppField>
          <form.AppField name="paidDate">
            {(field) => <field.DateField label={isIncome ? 'Received on' : 'Paid on'} max={today} />}
          </form.AppField>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <form.AppField name="accountId">
            {(field) => <field.SelectField label="Account" options={accountOptions(accounts, [c.accountId])} noneLabel="No account" />}
          </form.AppField>
          <form.AppField name="paymentMethodId">
            {(field) => <field.SelectField label="Method" options={methodOptions(paymentMethods, [c.paymentMethodId])} noneLabel="Not set" />}
          </form.AppField>
        </div>
        <form.AppField name="notes">
          {(field) => <field.TextField label="Note" placeholder="Optional" />}
        </form.AppField>
        {(canSkip || canMiss) && (
          <div className="flex flex-wrap items-center gap-x-1 gap-y-2 border-t pt-3">
            <span className="mr-auto text-[13px] text-muted-foreground">{isIncome ? 'Not received?' : 'Not paying this one?'}</span>
            {canSkip && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  onSkip(c)
                  onDone()
                }}
              >
                {isIncome ? "Didn't receive" : 'Skip'}
              </Button>
            )}
            {canMiss && (
              <Button
                size="sm"
                variant="ghost"
                className="text-destructive hover:text-destructive"
                onClick={() => {
                  onMissed(c)
                  onDone()
                }}
              >
                Mark as missed
              </Button>
            )}
          </div>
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
