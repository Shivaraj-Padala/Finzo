import * as React from 'react'
import { useSelector } from '@tanstack/react-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { submitHandler, useAppForm } from '@/components/form/form'
import { amountString, dateString, emptyToNull, optionalAmountString } from '@/components/form/validators'
import { ACCOUNT_TYPE_ICONS, LOAN_TYPE_LABELS, PAYMENT_METHOD_ICONS } from '@/components/shared/icons'
import { Button } from '@/components/ui/button'
import { Sheet, SheetBody, SheetContent, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { LOAN_TYPES, type Loan } from '@/db/schema'
import { useRefData } from '@/features/data/ref-data'
import { REMINDER_OPTIONS } from '@/features/recurring/recurring-form'
import { addMonths, monthsBetween, todayISO } from '@/lib/dates'
import { amountToInput, parseAmount } from '@/lib/utils'
import { saveLoan } from './api'
import { balanceAfter, calcEmi } from './loan-math'

const schema = z
  .object({
    name: z.string().trim().min(1, 'Give the loan a name').max(60),
    lender: z.string().max(60),
    type: z.enum(LOAN_TYPES),
    principal: amountString('Enter the loan amount'),
    interestRate: z.string().refine((v) => {
      const n = Number(v)
      return v !== '' && Number.isFinite(n) && n >= 0 && n <= 60
    }, 'Enter a rate between 0 and 60'),
    tenureMonths: z.string().refine((v) => Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= 600, 'Enter 1–600 months'),
    emiAmount: amountString('Enter the EMI amount'),
    startDate: dateString,
    firstEmiDate: dateString,
    remaining: z.string(),
    outstanding: optionalAmountString,
    accountId: z.string(),
    paymentMethodId: z.string(),
    reminderDays: z.string(),
    notes: z.string().max(500),
  })
  .superRefine((v, ctx) => {
    const tenure = Number(v.tenureMonths)
    const rem = Number(v.remaining)
    if (!Number.isInteger(rem) || rem < 0 || (Number.isFinite(tenure) && rem > tenure)) {
      ctx.addIssue({ code: 'custom', path: ['remaining'], message: `Between 0 and ${tenure || 'tenure'}` })
    }
    if (v.firstEmiDate < v.startDate) ctx.addIssue({ code: 'custom', path: ['firstEmiDate'], message: 'Must be on or after the start date' })
  })

type Values = z.input<typeof schema>

export function useLoanEditor() {
  const [state, setState] = React.useState<{ open: boolean; loan?: Loan; key: number }>({ open: false, key: 0 })
  const open = (loan?: Loan) => setState((s) => ({ open: true, loan, key: s.key + 1 }))
  const element = (
    <Sheet open={state.open} onOpenChange={(o) => setState((s) => ({ ...s, open: o }))}>
      <SheetContent aria-describedby={undefined} size="lg">
        <LoanForm key={state.key} loan={state.loan} onDone={() => setState((s) => ({ ...s, open: false }))} />
      </SheetContent>
    </Sheet>
  )
  return { open, element }
}

function LoanForm({ loan, onDone }: { loan?: Loan; onDone: () => void }) {
  const { accounts, paymentMethods, money } = useRefData()
  const today = todayISO()

  const form = useAppForm({
    defaultValues: {
      name: loan?.name ?? '',
      lender: loan?.lender ?? '',
      type: loan?.type ?? 'personal',
      principal: amountToInput(loan?.principal),
      interestRate: loan ? String(loan.interestRate) : '',
      tenureMonths: loan ? String(loan.tenureMonths) : '',
      emiAmount: amountToInput(loan?.emiAmount),
      startDate: loan?.startDate ?? today,
      firstEmiDate: loan?.firstEmiDate ?? addMonths(today, 1),
      remaining: loan ? String(loan.tenureMonths - loan.paidBeforeTracking) : '',
      outstanding: loan ? amountToInput(loan.outstandingAtStart) : '',
      accountId: loan?.accountId ?? '',
      paymentMethodId: loan?.paymentMethodId ?? 'pm-bank',
      reminderDays: String(loan?.reminderDays ?? 3),
      notes: loan?.notes ?? '',
    } satisfies Values as Values,
    validators: { onChange: schema },
    onSubmit: async ({ value }) => {
      const principal = parseAmount(value.principal)
      const rate = Number(value.interestRate)
      const tenure = Number(value.tenureMonths)
      const emi = parseAmount(value.emiAmount)
      const remaining = value.remaining === '' ? tenure : Number(value.remaining)
      const paidBefore = tenure - remaining
      const outstandingInput = value.outstanding.trim() ? parseAmount(value.outstanding) : null
      await saveLoan(
        {
          name: value.name.trim(),
          lender: value.lender.trim(),
          type: value.type,
          principal,
          interestRate: rate,
          emiAmount: emi,
          startDate: value.startDate,
          tenureMonths: tenure,
          firstEmiDate: value.firstEmiDate,
          paidBeforeTracking: paidBefore,
          outstandingAtStart: outstandingInput ?? balanceAfter(principal, rate, emi, paidBefore),
          accountId: emptyToNull(value.accountId),
          paymentMethodId: emptyToNull(value.paymentMethodId),
          reminderDays: Number(value.reminderDays),
          notes: value.notes.trim(),
        },
        loan,
      )
      toast.success(loan ? 'Loan updated' : 'Loan added')
      onDone()
    },
  })

  const v = useSelector(form.store, (s) => s.values)
  const principal = parseAmount(v.principal)
  const rate = Number(v.interestRate)
  const tenure = Number(v.tenureMonths)
  const calculated = Number.isFinite(principal) && principal > 0 && tenure > 0 && v.interestRate !== '' && Number.isFinite(rate) ? calcEmi(principal, rate, tenure) : null
  const emi = parseAmount(v.emiAmount)
  const remaining = v.remaining === '' ? tenure : Number(v.remaining)
  const paidBefore = Number.isFinite(remaining) && tenure > 0 ? tenure - remaining : 0
  const computedOutstanding =
    Number.isFinite(principal) && Number.isFinite(emi) && emi > 0 && paidBefore >= 0 ? balanceAfter(principal, rate || 0, emi, paidBefore) : null
  const elapsedDue = v.firstEmiDate <= today ? Math.min(tenure || 0, monthsBetween(today.slice(0, 7), v.firstEmiDate.slice(0, 7)) + (today.slice(8) >= v.firstEmiDate.slice(8) ? 1 : 0)) : 0

  // Keep EMI in sync with the calculation until the user overrides it.
  const [emiTouched, setEmiTouched] = React.useState(!!loan)
  React.useEffect(() => {
    if (!emiTouched && calculated) form.setFieldValue('emiAmount', amountToInput(calculated))
  }, [calculated, emiTouched, form])

  const accountOptions = accounts
    .filter((a) => !a.archived)
    .map((a) => {
      const Icon = ACCOUNT_TYPE_ICONS[a.type]
      return { value: a.id, label: a.name, icon: <Icon className="size-4 text-muted-foreground" /> }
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
        <SheetTitle>{loan ? 'Edit loan' : 'Add a loan'}</SheetTitle>
      </SheetHeader>
      <SheetBody className="grid gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <form.AppField name="name">{(field) => <field.TextField label="Loan name" placeholder="e.g. Home loan" autoFocus={!loan} />}</form.AppField>
          <form.AppField name="lender">{(field) => <field.TextField label="Lender" placeholder="Bank or NBFC" />}</form.AppField>
        </div>
        <form.AppField name="type">
          {(field) => <field.SelectField label="Type" options={LOAN_TYPES.map((t) => ({ value: t, label: LOAN_TYPE_LABELS[t] }))} />}
        </form.AppField>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <form.AppField name="principal">{(field) => <field.AmountField label="Principal" className="col-span-2 sm:col-span-1" />}</form.AppField>
          <form.AppField name="interestRate">{(field) => <field.DecimalField label="Interest rate" suffix="% p.a." placeholder="9.5" />}</form.AppField>
          <form.AppField name="tenureMonths">{(field) => <field.IntegerField label="Tenure" suffix="months" placeholder="60" />}</form.AppField>
        </div>
        <form.AppField name="emiAmount">
          {(field) => (
            <div onChangeCapture={() => setEmiTouched(true)}>
              <field.AmountField
                label="EMI amount"
                description={
                  calculated ? (
                    <span>
                      Calculated EMI: <b className="font-semibold text-foreground">{money.format(calculated)}</b>
                      {emiTouched && Math.abs(calculated - (emi || 0)) > 1 && (
                        <Button
                          variant="link"
                          size="sm"
                          className="ml-2 h-auto text-[12.5px]"
                          onClick={() => {
                            setEmiTouched(false)
                            form.setFieldValue('emiAmount', amountToInput(calculated))
                          }}
                        >
                          Use this
                        </Button>
                      )}
                    </span>
                  ) : (
                    'Enter principal, rate and tenure to calculate'
                  )
                }
              />
            </div>
          )}
        </form.AppField>
        <div className="grid grid-cols-2 gap-3">
          <form.AppField name="startDate">{(field) => <field.DateField label="Loan start date" />}</form.AppField>
          <form.AppField name="firstEmiDate">{(field) => <field.DateField label="First EMI date" description="Sets the monthly due day" />}</form.AppField>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <form.AppField name="remaining">
            {(field) => (
              <field.IntegerField
                label="Remaining EMIs"
                placeholder={tenure ? String(tenure) : '—'}
                description={elapsedDue > 0 ? `${elapsedDue} EMI${elapsedDue === 1 ? ' was' : 's were'} due by today — enter how many are left` : 'Leave blank for a new loan'}
              />
            )}
          </form.AppField>
          <form.AppField name="outstanding">
            {(field) => (
              <field.AmountField
                label="Outstanding balance"
                placeholder={computedOutstanding != null ? String(Math.round(computedOutstanding)) : '0'}
                description={computedOutstanding != null ? `Leave blank to use ${money.format(computedOutstanding)}` : 'Optional'}
              />
            )}
          </form.AppField>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <form.AppField name="accountId">{(field) => <field.SelectField label="Paid from" options={accountOptions} noneLabel="Not set" />}</form.AppField>
          <form.AppField name="paymentMethodId">{(field) => <field.SelectField label="Method" options={methodOptions} noneLabel="Not set" />}</form.AppField>
        </div>
        <form.AppField name="reminderDays">{(field) => <field.SelectField label="EMI reminder" options={REMINDER_OPTIONS} />}</form.AppField>
        <form.AppField name="notes">{(field) => <field.TextareaField label="Notes" placeholder="Loan account number, terms…" rows={2} />}</form.AppField>
      </SheetBody>
      <SheetFooter>
        <form.AppForm>
          <form.SubmitButton size="lg">{loan ? 'Save changes' : 'Add loan'}</form.SubmitButton>
        </form.AppForm>
      </SheetFooter>
    </form>
  )
}
