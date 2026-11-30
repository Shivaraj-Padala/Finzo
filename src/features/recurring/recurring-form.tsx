import * as React from 'react'
import { useSelector } from '@tanstack/react-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { submitHandler, useAppForm } from '@/components/form/form'
import { amountString, dateString, emptyToNull, optionalDateString } from '@/components/form/validators'
import { IconBadge } from '@/components/shared/icon-badge'
import { ACCOUNT_TYPE_ICONS, PAYMENT_METHOD_ICONS, getIcon } from '@/components/shared/icons'
import { Sheet, SheetBody, SheetContent, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { CUSTOM_UNITS, FREQUENCIES, type CategoryKind, type Recurring } from '@/db/schema'
import { useRefData } from '@/features/data/ref-data'
import { todayISO } from '@/lib/dates'
import { amountToInput, parseAmount } from '@/lib/utils'
import { saveRecurring } from './api'
import { FREQUENCY_LABELS } from './schedule'

const schema = z
  .object({
    name: z.string().trim().min(1, 'Give it a name').max(60),
    amount: amountString(),
    isVariable: z.boolean(),
    categoryId: z.string().min(1, 'Choose a category'),
    frequency: z.enum(FREQUENCIES),
    customEvery: z.string(),
    customUnit: z.enum(CUSTOM_UNITS),
    startDate: dateString,
    anchorDate: dateString,
    autoRenew: z.boolean(),
    endDate: optionalDateString,
    paymentMethodId: z.string(),
    accountId: z.string(),
    reminderDays: z.string(),
    notes: z.string().max(500),
  })
  .superRefine((v, ctx) => {
    if (v.frequency === 'custom') {
      const n = Number(v.customEvery)
      if (!Number.isInteger(n) || n < 1 || n > 365) ctx.addIssue({ code: 'custom', path: ['customEvery'], message: 'Enter 1–365' })
    }
    if (!v.autoRenew && !v.endDate) ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'Set when it ends' })
    if (v.endDate && v.endDate < v.anchorDate) ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'End date must be after the next due date' })
  })

type Values = z.input<typeof schema>

export const REMINDER_OPTIONS = [
  { value: '-1', label: 'No reminder' },
  { value: '0', label: 'On the due date' },
  { value: '1', label: '1 day before' },
  { value: '3', label: '3 days before' },
  { value: '7', label: '1 week before' },
]

interface RecurringSheetState {
  open: boolean
  kind: CategoryKind
  item?: Recurring
  key: number
}

/** Hook + element pair for opening the recurring editor from anywhere on a page. */
export function useRecurringEditor() {
  const [state, setState] = React.useState<RecurringSheetState>({ open: false, kind: 'expense', key: 0 })
  const open = (kind: CategoryKind, item?: Recurring) => setState((s) => ({ open: true, kind, item, key: s.key + 1 }))
  const element = (
    <Sheet open={state.open} onOpenChange={(o) => setState((s) => ({ ...s, open: o }))}>
      <SheetContent aria-describedby={undefined}>
        <RecurringForm key={state.key} kind={state.item?.kind ?? state.kind} item={state.item} onDone={() => setState((s) => ({ ...s, open: false }))} />
      </SheetContent>
    </Sheet>
  )
  return { open, element }
}

function RecurringForm({ kind, item, onDone }: { kind: CategoryKind; item?: Recurring; onDone: () => void }) {
  const { categories, accounts, paymentMethods } = useRefData()
  const today = todayISO()
  const isIncome = kind === 'income'

  const form = useAppForm({
    defaultValues: {
      name: item?.name ?? '',
      amount: amountToInput(item?.amount),
      isVariable: item?.isVariable ?? false,
      categoryId: item?.categoryId ?? (isIncome ? 'cat-salary' : ''),
      frequency: item?.frequency ?? 'monthly',
      customEvery: String(item?.customEvery ?? 2),
      customUnit: item?.customUnit ?? 'week',
      startDate: item?.startDate ?? today,
      anchorDate: item?.anchorDate ?? today,
      autoRenew: item?.autoRenew ?? true,
      endDate: item?.endDate ?? '',
      paymentMethodId: item?.paymentMethodId ?? (isIncome ? 'pm-bank' : ''),
      accountId: item?.accountId ?? '',
      reminderDays: String(item?.reminderDays ?? (isIncome ? -1 : 2)),
      notes: item?.notes ?? '',
    } satisfies Values as Values,
    validators: { onChange: schema },
    onSubmit: async ({ value }) => {
      await saveRecurring(
        {
          kind,
          name: value.name.trim(),
          amount: parseAmount(value.amount),
          isVariable: value.isVariable,
          categoryId: value.categoryId || null,
          frequency: value.frequency,
          customEvery: Number(value.customEvery) || 1,
          customUnit: value.customUnit,
          startDate: value.startDate,
          anchorDate: value.anchorDate,
          endDate: value.autoRenew && !isIncome ? null : emptyToNull(value.endDate),
          autoRenew: isIncome ? !value.endDate : value.autoRenew,
          paymentMethodId: emptyToNull(value.paymentMethodId),
          accountId: emptyToNull(value.accountId),
          reminderDays: Number(value.reminderDays),
          notes: value.notes.trim(),
        },
        item,
      )
      toast.success(item ? 'Changes saved' : isIncome ? 'Recurring income added' : 'Recurring payment added')
      onDone()
    },
  })

  const frequency = useSelector(form.store, (s) => s.values.frequency)
  const autoRenew = useSelector(form.store, (s) => s.values.autoRenew)

  const categoryOptions = categories
    .filter((c) => c.kind === kind && (!c.archived || c.id === item?.categoryId))
    .map((c) => ({ value: c.id, label: c.name, icon: <IconBadge icon={getIcon(c.icon)} color={c.color} size="xs" className="size-5 rounded-md [&_svg]:size-3" /> }))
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
        <SheetTitle>
          {item ? 'Edit' : 'New'} {isIncome ? 'recurring income' : 'recurring payment'}
        </SheetTitle>
      </SheetHeader>
      <SheetBody className="grid gap-4">
        <form.AppField name="name">
          {(field) => <field.TextField label="Name" placeholder={isIncome ? 'e.g. Salary, Rent from flat' : 'e.g. House rent, Netflix'} autoFocus={!item} />}
        </form.AppField>
        <div className="grid grid-cols-2 gap-3">
          <form.AppField name="amount">
            {(field) => <field.AmountField label={isIncome ? 'Amount' : 'Amount'} />}
          </form.AppField>
          <form.AppField name="categoryId">
            {(field) => <field.SelectField label="Category" options={categoryOptions} placeholder="Choose" />}
          </form.AppField>
        </div>
        <form.AppField name="isVariable">
          {(field) => (
            <field.SwitchField
              label="Amount varies"
              description={isIncome ? 'e.g. freelance income — you confirm the actual amount when received' : 'e.g. electricity — you confirm the actual amount when paid'}
            />
          )}
        </form.AppField>

        <div className="grid grid-cols-2 gap-3">
          <form.AppField name="frequency">
            {(field) => (
              <field.SelectField label="Repeats" options={FREQUENCIES.map((f) => ({ value: f, label: FREQUENCY_LABELS[f] }))} />
            )}
          </form.AppField>
          <form.AppField name="anchorDate">
            {(field) => <field.DateField label={isIncome ? 'Next expected on' : 'Next due date'} />}
          </form.AppField>
        </div>
        {frequency === 'custom' && (
          <div className="grid grid-cols-2 gap-3">
            <form.AppField name="customEvery">{(field) => <field.IntegerField label="Every" placeholder="2" />}</form.AppField>
            <form.AppField name="customUnit">
              {(field) => (
                <field.SelectField
                  label="Unit"
                  options={[
                    { value: 'day', label: 'Days' },
                    { value: 'week', label: 'Weeks' },
                    { value: 'month', label: 'Months' },
                  ]}
                />
              )}
            </form.AppField>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <form.AppField name="startDate">
            {(field) => <field.DateField label="Started on" />}
          </form.AppField>
          {(isIncome || !autoRenew) && (
            <form.AppField name="endDate">
              {(field) => <field.DateField label={isIncome ? 'Ends on (optional)' : 'Ends on'} />}
            </form.AppField>
          )}
        </div>

        {!isIncome && (
          <form.AppField name="autoRenew">
            {(field) => (
              <field.SwitchField
                label="Auto-renew"
                description={autoRenew ? 'Repeats until you pause or cancel it' : 'Fixed term — expires after the end date'}
              />
            )}
          </form.AppField>
        )}

        <div className="grid grid-cols-2 gap-3">
          <form.AppField name="accountId">
            {(field) => <field.SelectField label={isIncome ? 'Received in' : 'Paid from'} options={accountOptions} noneLabel="Not set" />}
          </form.AppField>
          <form.AppField name="paymentMethodId">
            {(field) => <field.SelectField label="Method" options={methodOptions} noneLabel="Not set" />}
          </form.AppField>
        </div>

        <form.AppField name="reminderDays">
          {(field) => <field.SelectField label="Reminder" options={REMINDER_OPTIONS} />}
        </form.AppField>

        <form.AppField name="notes">{(field) => <field.TextareaField label="Notes" placeholder="Optional" rows={2} />}</form.AppField>
        {item && (
          <p className="text-[12.5px] text-muted-foreground">
            Changing the schedule or next due date starts tracking from the new date. Past payments stay in your history.
          </p>
        )}
      </SheetBody>
      <SheetFooter>
        <form.AppForm>
          <form.SubmitButton size="lg">{item ? 'Save changes' : 'Add'}</form.SubmitButton>
        </form.AppForm>
      </SheetFooter>
    </form>
  )
}
